/**
 * SoilSync - External Environmental & Satellite Data Manager
 * 
 * Integrates:
 * 1. NASA POWER API (free public meteorological REST service)
 *    Parameters: T2M (Temperature), PRECTOTCORR (Precipitation), RH2M (Relative Humidity), WS2M (Wind Speed)
 * 2. NASA CMR SMAP L4 (SPL4SMGP) Collection Status
 *    Reports real Earthdata catalog metadata; flags credential requirement for granule HDF5 downloads.
 */

import https from 'https';

export class ExternalDataManager {
  constructor(options = {}) {
    // Default field location: Pune, Maharashtra, India
    this.latitude = options.latitude ?? 18.5204;
    this.longitude = options.longitude ?? 73.8567;
    this.locationLabel = options.locationLabel ?? 'Pune • Central (Shivajinagar)';
    this.cacheTtlMs = options.cacheTtlMs ?? (60 * 60 * 1000); // 1 hour cache
    this.timeoutMs = options.timeoutMs ?? 10000;

    this.weatherCache = null;
    this.weatherCacheTime = null;
    // Outdoor SMAP L4 (SPL4SMGP_008) 3-hourly reference time-series (ingested via GEE / Earthdata script)
    this.smapSeries = [];
    this.smapStatus = {
      product: 'SPL4SMGP_008',
      collection_status: 'unknown',
      granule_direct_download: 'Requires NASA Earthdata Login Token',
      last_checked_utc: null,
      series_points: 0,
      latest_surface_vwc: null,
      error: null
    };
  }

  /**
   * Helper to perform HTTPS GET with timeout
   */
  _fetchJson(url) {
    return new Promise((resolve, reject) => {
      const req = https.get(url, { timeout: this.timeoutMs }, (res) => {
        if (res.statusCode < 200 || res.statusCode >= 300) {
          res.resume();
          return reject(new Error(`HTTP ${res.statusCode} from ${url}`));
        }
        let data = '';
        res.setEncoding('utf8');
        res.on('data', chunk => { data += chunk; });
        res.on('end', () => {
          try {
            resolve(JSON.parse(data));
          } catch (e) {
            reject(new Error(`JSON parse error: ${e.message}`));
          }
        });
      });

      req.on('error', reject);
      req.on('timeout', () => {
        req.destroy();
        reject(new Error(`Timeout after ${this.timeoutMs}ms`));
      });
    });
  }

  /**
   * Format date as YYYYMMDD
   */
  _formatDateYYYYMMDD(d) {
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    return `${y}${m}${day}`;
  }

  /**
   * Update active coordinates (e.g., neighborhood in Pune) and refresh NASA satellite/weather context
   */
  async setLocation(latitude, longitude, label = null) {
    const lat = Number(latitude);
    const lon = Number(longitude);
    if (isNaN(lat) || lat < -90 || lat > 90 || isNaN(lon) || lon < -180 || lon > 180) {
      throw new Error('Invalid latitude or longitude values.');
    }
    this.latitude = Math.round(lat * 1e4) / 1e4;
    this.longitude = Math.round(lon * 1e4) / 1e4;
    this.locationLabel = label || `Pune Area (${this.latitude.toFixed(4)}°N, ${this.longitude.toFixed(4)}°E)`;
    this.weatherCache = null;
    this.weatherCacheTime = null;
    this.smapSeries = [];
    return await this.getCombinedContext(true);
  }

  /**
   * Fetch real weather & satellite soil wetness data from NASA POWER API for active lat/lon
   */
  async fetchNasaPowerWeather(forceRefresh = false) {
    const now = Date.now();
    if (!forceRefresh && this.weatherCache && this.weatherCacheTime && (now - this.weatherCacheTime < this.cacheTtlMs)) {
      return {
        ...this.weatherCache,
        cache_status: 'cached',
        cache_age_seconds: Math.floor((now - this.weatherCacheTime) / 1000)
      };
    }

    // NASA POWER updates daily data with a latency; request recent window
    const endDate = new Date(Date.now() - 1 * 24 * 3600 * 1000);
    const startDate = new Date(Date.now() - 21 * 24 * 3600 * 1000);
    const startStr = this._formatDateYYYYMMDD(startDate);
    const endStr = this._formatDateYYYYMMDD(endDate);

    const url = `https://power.larc.nasa.gov/api/temporal/daily/point?parameters=T2M,PRECTOTCORR,RH2M,WS2M,GWETTOP,GWETROOT&community=AG&longitude=${this.longitude}&latitude=${this.latitude}&start=${startStr}&end=${endStr}&format=JSON`;

    try {
      const json = await this._fetchJson(url);
      const params = json?.properties?.parameter || {};
      const t2mMap = params.T2M || {};
      const precMap = params.PRECTOTCORR || {};
      const rhMap = params.RH2M || {};
      const wsMap = params.WS2M || {};
      const gwetTopMap = params.GWETTOP || {};
      const gwetRootMap = params.GWETROOT || {};

      // Find newest key that does not contain fill values (-999)
      const dateKeys = Object.keys(t2mMap).sort();
      let validKey = null;
      for (let i = dateKeys.length - 1; i >= 0; i--) {
        const k = dateKeys[i];
        if (t2mMap[k] !== undefined && t2mMap[k] !== -999 && t2mMap[k] !== null) {
          validKey = k;
          break;
        }
      }

      const latestKey = validKey || dateKeys[dateKeys.length - 1];

      if (!latestKey) {
        throw new Error('No parameter data returned by NASA POWER API');
      }

      // Parse observation date (YYYYMMDD) to determine actual observation lag
      let observationAgeDays = null;
      let formattedObsDate = latestKey;
      if (latestKey && latestKey.length === 8) {
        const y = parseInt(latestKey.substring(0, 4), 10);
        const m = parseInt(latestKey.substring(4, 6), 10);
        const d = parseInt(latestKey.substring(6, 8), 10);
        formattedObsDate = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const obsUtc = Date.UTC(y, m - 1, d);
        observationAgeDays = Math.max(0, Math.floor((now - obsUtc) / (24 * 3600 * 1000)));
      }

      // Extract NASA GEOS/MERRA-2 Satellite Soil Wetness series (0..1 fraction -> VWC m3/m3 via 0.45 saturation porosity)
      const POROSITY = 0.45;
      const derivedSeries = [];
      for (const k of dateKeys) {
        const topW = gwetTopMap[k];
        const rootW = gwetRootMap[k];
        if (topW !== undefined && topW !== -999 && topW !== null) {
          const y = k.substring(0, 4);
          const m = k.substring(4, 6);
          const d = k.substring(6, 8);
          derivedSeries.push({
            timestamp_utc: `${y}-${m}-${d}T12:00:00Z`,
            vwc: Math.round(topW * POROSITY * 1000) / 1000,
            rootzone_vwc: (rootW !== undefined && rootW !== -999 && rootW !== null)
              ? Math.round(rootW * POROSITY * 1000) / 1000
              : null,
            surface_wetness_index: topW,
            precipitation_mm_day: precMap[k] !== -999 ? precMap[k] : 0,
            temperature_c: t2mMap[k] !== -999 ? t2mMap[k] : null,
            quality_flag: 'nominal',
          });
        }
      }

      if (derivedSeries.length > 0) {
        this.smapSeries = derivedSeries;
        const latestSat = derivedSeries[derivedSeries.length - 1];
        this.smapStatus = {
          ...this.smapStatus,
          collection_status: 'nasa_power_sat_synced',
          series_points: derivedSeries.length,
          latest_surface_vwc: latestSat.vwc,
          latest_rootzone_vwc: latestSat.rootzone_vwc,
          last_checked_utc: new Date(now).toISOString(),
        };
      }

      const rawGwetTop = gwetTopMap[latestKey];
      const rawGwetRoot = gwetRootMap[latestKey];
      const surfaceVwc = (rawGwetTop !== undefined && rawGwetTop !== -999 && rawGwetTop !== null)
        ? Math.round(rawGwetTop * POROSITY * 1000) / 1000
        : null;
      const rootzoneVwc = (rawGwetRoot !== undefined && rawGwetRoot !== -999 && rawGwetRoot !== null)
        ? Math.round(rawGwetRoot * POROSITY * 1000) / 1000
        : null;

      // If observation date is > 2 days old, mark as 'stale' (MERRA-2 assimilation lag)
      const isObservationStale = observationAgeDays !== null && observationAgeDays > 2;
      const observationStatus = isObservationStale ? 'STALE OBSERVATION' : 'FRESH OBSERVATION';

      const weatherData = {
        source: 'NASA POWER (GEOS-IT / MERRA-2 Soil & Met)',
        location_label: this.locationLabel,
        observation_date: formattedObsDate,
        raw_observation_key: latestKey,
        observation_age_days: observationAgeDays,
        observation_status: observationStatus,
        is_observation_stale: isObservationStale,
        latitude: this.latitude,
        longitude: this.longitude,
        elevation_m: json?.geometry?.coordinates?.[2] ?? null,
        temperature_c: t2mMap[latestKey] ?? null,
        precipitation_mm_day: precMap[latestKey] ?? null,
        relative_humidity_pct: rhMap[latestKey] ?? null,
        wind_speed_mps: wsMap[latestKey] ?? null,
        surface_soil_wetness: (rawGwetTop !== undefined && rawGwetTop !== -999) ? rawGwetTop : null,
        rootzone_soil_wetness: (rawGwetRoot !== undefined && rawGwetRoot !== -999) ? rawGwetRoot : null,
        nasa_surface_vwc: surfaceVwc,
        nasa_rootzone_vwc: rootzoneVwc,
        units: {
          temperature: '°C',
          precipitation: 'mm/day',
          relative_humidity: '%',
          wind_speed: 'm/s',
          soil_moisture: 'm³/m³',
        },
        freshness: isObservationStale ? 'stale' : 'fresh',
        retrieved_at_utc: new Date(now).toISOString(),
      };

      this.weatherCache = weatherData;
      this.weatherCacheTime = now;
      return weatherData;
    } catch (err) {
      console.warn(`[NASA POWER Warning] ${err.message}`);
      if (this.weatherCache) {
        return {
          ...this.weatherCache,
          freshness: 'stale',
          last_error: err.message,
          retrieved_at_utc: new Date(this.weatherCacheTime).toISOString()
        };
      }
      return {
        source: 'NASA POWER',
        freshness: 'unavailable',
        error: err.message,
        retrieved_at_utc: null,
        latitude: this.latitude,
        longitude: this.longitude
      };
    }
  }

  /**
   * Check NASA SMAP L4 collection metadata from NASA CMR API
   */
  async checkSmapAvailability() {
    const url = 'https://cmr.earthdata.nasa.gov/search/collections.json?short_name=SPL4SMGP';
    try {
      const json = await this._fetchJson(url);
      const entry = json?.feed?.entry?.[0];
      if (entry) {
        this.smapStatus = {
          product: 'SPL4SMGP_008',
          collection_title: entry.title,
          data_center: entry.data_center,
          collection_status: 'online_catalog_active',
          granule_direct_download: 'Requires NASA Earthdata Login Token',
          last_checked_utc: new Date().toISOString(),
          error: null
        };
      } else {
        this.smapStatus.collection_status = 'not_found';
        this.smapStatus.last_checked_utc = new Date().toISOString();
      }
    } catch (err) {
      this.smapStatus = {
        product: 'SPL4SMGP_008',
        collection_status: 'unreachable',
        granule_direct_download: 'Requires NASA Earthdata Login Token',
        last_checked_utc: new Date().toISOString(),
        error: err.message
      };
    }
    return this.smapStatus;
  }

  /**
   * Ingest NASA SMAP L4 (SPL4SMGP_008) soil moisture points (e.g., from GEE / Earthdata Python exporter)
   * Keeps SMAP reference data separate from raw sensor readings.
   */
  ingestSmapSeries(points = []) {
    if (!Array.isArray(points)) {
      throw new Error('SMAP series payload must be an array of { timestamp_utc, vwc } points.');
    }
    const cleaned = points
      .filter(p => p && typeof p.vwc === 'number' && !isNaN(p.vwc) && p.vwc >= 0 && p.vwc <= 1)
      .map(p => ({
        timestamp_utc: p.timestamp_utc || new Date().toISOString(),
        vwc: Math.round(p.vwc * 1000) / 1000,
        rootzone_vwc: typeof p.rootzone_vwc === 'number' ? Math.round(p.rootzone_vwc * 1000) / 1000 : null,
        quality_flag: p.quality_flag || 'nominal',
      }));
    this.smapSeries = [...this.smapSeries, ...cleaned].slice(-200);
    const latest = this.smapSeries[this.smapSeries.length - 1] || null;
    this.smapStatus = {
      ...this.smapStatus,
      collection_status: this.smapSeries.length > 0 ? 'smap_series_synced' : this.smapStatus.collection_status,
      series_points: this.smapSeries.length,
      latest_surface_vwc: latest ? latest.vwc : null,
      last_checked_utc: new Date().toISOString(),
    };
    return { ingested: cleaned.length, total_points: this.smapSeries.length, latest };
  }

  getSmapSeries() {
    return [...this.smapSeries];
  }

  /**
   * Combined external context summary for the dashboard & drift engine
   */
  async getCombinedContext(forceRefresh = false) {
    const weather = await this.fetchNasaPowerWeather(forceRefresh);
    if (this.smapStatus.collection_status === 'unknown') {
      await this.checkSmapAvailability();
    }
    return {
      weather,
      smap: {
        ...this.smapStatus,
        series_points: this.smapSeries.length,
        latest_surface_vwc: this.smapSeries.length > 0 ? this.smapSeries[this.smapSeries.length - 1].vwc : null,
      },
      smap_series: this.getSmapSeries(),
      coordinates: {
        latitude: this.latitude,
        longitude: this.longitude,
        description: this.locationLabel
      }
    };
  }
}
