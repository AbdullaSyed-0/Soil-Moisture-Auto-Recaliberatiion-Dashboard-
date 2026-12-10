import type { CanonicalTelemetry } from '../types/telemetry';

export interface BackendTelemetryRecord {
  id?: string;
  received_at?: string;
  timestamp_ms: number;
  node_id: string;
  raw_adc: number;
  filtered_adc: number;
  sensor_voltage_v: number;
  // Priority 4 Drift Detection & Self-Calibration fields
  experiment_case?: string;
  initial_moisture_vwc?: number;
  peer_reference_vwc?: number | null;
  peer_spread_vwc?: number;
  delta_peer?: number;
  smoothed_drift_vwc?: number;
  peer_method?: string;
  active_peer_count?: number;
  is_ambiguous?: boolean;
  drift_score?: number;
  drift_status?: 'normal' | 'suspected_drift' | 'manual_review';
  drift_type?: string;
  drift_magnitude?: number;
  offset_b_hat?: number;
  calibration_action?: string;
  recalibration_confidence?: number;
  smap_correlation?: number | null;
  consecutive_discrepancy_count?: number;
  is_persistent?: boolean;
  is_stuck?: boolean;
  is_noisy?: boolean;
  peers_changing_while_static?: boolean;
  peer_imputed_vwc?: number | null;
  variability_events_1h?: number;
  high_variability_500m_1h?: boolean;
  moist_dry_ratio?: number | null;
  ratio_exception_suppressed?: boolean;
  simultaneous_surge?: boolean;
  weather_gated?: boolean;
  corrected_moisture_vwc?: number;
  confidence_score?: number;
  manual_review_flag?: boolean;
  reason_code?: string;
  latitude?: number;
  longitude?: number;
}

export interface BackendCalibrationRecord {
  id?: string;
  recorded_at?: string;
  timestamp_ms: number;
  node_id: string;
  sample_id: string;
  calibration_phase: string;
  raw_adc: number;
  filtered_adc: number;
  sensor_voltage_v: number;
  soil_temperature_c?: number;
  bulk_density_g_cm3?: number;
  gravimetric_moisture_g_g?: number;
  reference_vwc_m3_m3?: number;
}

export interface BackendNodeStatus {
  node_id: string;
  status: 'online' | 'offline' | 'never_seen';
  is_online: boolean;
  last_seen: string | null;
  seconds_since_last_seen: number | null;
  first_seen?: string | null;
  total_readings: number;
  latest_telemetry: BackendTelemetryRecord | null;
}

export interface ApiConfig {
  baseUrl: string;
  pollingIntervalMs: number;
  useLiveStream: boolean;
}

export function toFrontendNodeId(backendId: string): string {
  const match = /^node[_-]?0*(\d+)$/i.exec((backendId || '').trim());
  if (match) return `node-${parseInt(match[1], 10)}`;
  return (backendId || 'node-1').toLowerCase().replace(/_/g, '-');
}

export function toBackendNodeId(frontendId: string): string {
  const match = /^node[_-]?0*(\d+)$/i.exec((frontendId || '').trim());
  if (match) {
    const num = parseInt(match[1], 10);
    return `NODE_${num < 10 ? `0${num}` : String(num)}`;
  }
  return (frontendId || 'NODE_01').toUpperCase().replace(/-/g, '_');
}

export const DEFAULT_API_CONFIG: ApiConfig = {
  baseUrl: typeof window !== 'undefined' && window.location.hostname
    ? `http://${window.location.hostname === 'localhost' ? '127.0.0.1' : window.location.hostname}:5000/api`
    : 'http://127.0.0.1:5000/api',
  pollingIntervalMs: 2000,
  useLiveStream: true,
};

export class TelemetryApiClient {
  private config: ApiConfig;
  private extCache: { data: any; fetchedAt: number } | null = null;

  constructor(config: Partial<ApiConfig> = {}) {
    this.config = { ...DEFAULT_API_CONFIG, ...config };
  }

  public updateConfig(newConfig: Partial<ApiConfig>) {
    this.config = { ...this.config, ...newConfig };
  }

  public getConfig(): ApiConfig {
    return { ...this.config };
  }

  /**
   * Fetch specific node status and latest telemetry (e.g. NODE_01)
   */
  public async fetchNode(nodeId: string): Promise<{ success: boolean; node?: BackendNodeStatus; error?: string }> {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3500);

      const response = await fetch(`${this.config.baseUrl}/nodes/${encodeURIComponent(nodeId)}`, {
        signal: controller.signal,
        headers: { 'Accept': 'application/json' },
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        return { success: false, error: `Gateway returned HTTP ${response.status}: ${response.statusText}` };
      }

      const json = await response.json();
      return { success: true, node: json.node };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Network failure';
      return { success: false, error: `Could not reach REST Gateway at ${this.config.baseUrl} (${msg})` };
    }
  }

  /**
   * Fetch time-series history for a node (e.g. NODE_01)
   */
  public async fetchNodeHistory(
    nodeId: string, 
    limit: number = 50
  ): Promise<{ success: boolean; history?: BackendTelemetryRecord[]; error?: string }> {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3500);

      const response = await fetch(`${this.config.baseUrl}/nodes/${encodeURIComponent(nodeId)}/history?limit=${limit}`, {
        signal: controller.signal,
        headers: { 'Accept': 'application/json' },
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        return { success: false, error: `Gateway returned HTTP ${response.status}: ${response.statusText}` };
      }

      const json = await response.json();
      return { success: true, history: json.history || [] };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Network failure';
      return { success: false, error: `Could not reach REST Gateway at ${this.config.baseUrl} (${msg})` };
    }
  }

  /**
   * Fetch Stage 2 calibration records for a specific node or all nodes
   */
  public async fetchCalibrationRecords(
    nodeId?: string
  ): Promise<{ success: boolean; records?: BackendCalibrationRecord[]; error?: string }> {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3500);

      const queryUrl = nodeId 
        ? `${this.config.baseUrl}/calibration/records?node_id=${encodeURIComponent(nodeId)}`
        : `${this.config.baseUrl}/calibration/records`;

      const response = await fetch(queryUrl, {
        signal: controller.signal,
        headers: { 'Accept': 'application/json' },
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        return { success: false, error: `Gateway returned HTTP ${response.status}: ${response.statusText}` };
      }

      const json = await response.json();
      return { success: true, records: json.records || [] };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Network failure';
      return { success: false, error: `Could not reach Calibration endpoint at ${this.config.baseUrl} (${msg})` };
    }
  }

  /**
   * Fetch all registered nodes
   */
  public async fetchAllNodes(): Promise<{ success: boolean; nodes?: BackendNodeStatus[]; error?: string }> {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);

      const response = await fetch(`${this.config.baseUrl}/nodes`, {
        signal: controller.signal,
        headers: { 'Accept': 'application/json' },
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        return { success: false, error: `Gateway returned HTTP ${response.status}: ${response.statusText}` };
      }

      const json = await response.json();
      return { success: true, nodes: json.nodes || [] };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Network failure';
      return { success: false, error: `Could not reach REST Gateway at ${this.config.baseUrl} (${msg})` };
    }
  }

  /**
   * Map a raw BackendTelemetryRecord (with DriftEngine output) into CanonicalTelemetry
   */
  public static mapBackendRecordToCanonical(
    t: BackendTelemetryRecord,
    isOnline: boolean = true,
    extContext?: { precipitation_mm?: number; temperature_c?: number; smap_surface_vwc?: number | null }
  ): CanonicalTelemetry {
    const frontendId = toFrontendNodeId(t.node_id || 'NODE_01');
    const voltage = t.sensor_voltage_v ?? 1.8;
    const estVwc = t.initial_moisture_vwc ?? Math.max(0.02, Math.min(0.48, +(0.45 - (voltage - 1.1) * 0.25).toFixed(3)));
    const rawConf = t.confidence_score ?? (isOnline ? 94 : 0);
    const normConf = rawConf > 1 ? Math.round(rawConf) / 100 : rawConf;
    const allowedDriftTypes = ['none', 'offset', 'gradual', 'gain', 'noise', 'stuck', 'correlated'];
    const driftType = (t.drift_type && allowedDriftTypes.includes(t.drift_type) ? t.drift_type : t.drift_type ? 'offset' : 'none') as CanonicalTelemetry['drift_type'];

    const peerRef = t.peer_reference_vwc !== undefined && t.peer_reference_vwc !== null ? t.peer_reference_vwc : estVwc;
    const correctedVwc = t.corrected_moisture_vwc ?? estVwc;
    const deltaPeer = t.delta_peer ?? +(estVwc - peerRef).toFixed(3);
    const smapVal = extContext?.smap_surface_vwc ?? null;

    return {
      timestamp_utc: t.received_at || new Date().toISOString(),
      node_id: frontendId,
      zigbee_role: frontendId === 'node-1' ? 'coordinator' : frontendId === 'node-2' || frontendId === 'node-4' || frontendId === 'node-5' ? 'router' : 'end_device',
      latitude: t.latitude ?? (frontendId === 'node-1' ? 46.7815 : frontendId === 'node-2' ? 46.7819 : 46.7812),
      longitude: t.longitude ?? (frontendId === 'node-1' ? -117.0825 : frontendId === 'node-2' ? -117.0820 : -117.0830),
      raw_adc: t.raw_adc,
      sensor_voltage_v: voltage,
      filtered_adc: t.filtered_adc,
      initial_moisture_vwc: estVwc,
      battery_voltage_v: 3.3,
      rssi_dbm: -62,
      lqi: 245,
      packet_sequence: t.timestamp_ms ? Math.floor(t.timestamp_ms / 2000) : 1,
      network_status: isOnline ? 'online' : 'offline',
      soil_batch_id: 'LIVE_ESP32_WIFI_MESH',
      probe_depth_cm: frontendId === 'node-2' ? 20 : 10,
      firmware_version: 'v1.4.2-c6',
      peer_median_vwc: peerRef,
      peer_mean_vwc: peerRef,
      peer_std_vwc: t.peer_spread_vwc ?? 0.008,
      peer_disagreement_score: deltaPeer,
      smap_product_id: 'SPL4SMGP_008',
      smap_timestamp_utc: smapVal !== null ? new Date().toISOString() : null,
      smap_surface_vwc: smapVal,
      smap_rootzone_vwc: smapVal,
      smap_quality_flag: smapVal !== null ? 'nominal' : 'missing',
      precipitation_mm: extContext?.precipitation_mm ?? 0,
      air_temperature_c: extContext?.temperature_c ?? 21.5,
      relative_humidity_pct: 45,
      solar_radiation: 420,
      wind_speed_mps: 2.1,
      sample_id: t.id || `LIVE_${frontendId}`,
      gravimetric_moisture: null,
      drift_type: driftType,
      drift_amount: t.drift_magnitude ?? Math.abs(deltaPeer),
      drift_rate: 0,
      drift_start_timestamp_utc: null,
      drift_label: t.manual_review_flag ? 'Manual Checkup Required' : t.drift_status === 'suspected_drift' ? 'Drift Detected' : 'Normal',
      control_node_flag: frontendId === 'node-1',
      model_version: 'v2.0-step6',
      drift_score: t.drift_score ?? 0.02,
      predicted_drift_class: t.drift_type || 'none',
      predicted_drift_magnitude: t.drift_magnitude ?? 0,
      corrected_moisture_vwc: correctedVwc,
      confidence_score: normConf,
      manual_review_flag: Boolean(t.manual_review_flag),
      reason_code: t.reason_code || 'NOMINAL_OPERATION',
      experiment_case: t.experiment_case,
      smoothed_drift_vwc: t.smoothed_drift_vwc,
      peer_spread_vwc: t.peer_spread_vwc,
      offset_b_hat: t.offset_b_hat,
      calibration_action: t.calibration_action,
      recalibration_confidence: t.recalibration_confidence,
      smap_correlation: t.smap_correlation,
      variability_events_1h: t.variability_events_1h,
      high_variability_500m_1h: t.high_variability_500m_1h,
      moist_dry_ratio: t.moist_dry_ratio,
      ratio_exception_suppressed: t.ratio_exception_suppressed,
      peers_changing_while_static: t.peers_changing_while_static,
      peer_imputed_vwc: t.peer_imputed_vwc,
      weather_gated: t.weather_gated,
    };
  }

  /**
   * Ingest and map active physical node telemetry into the canonical dashboard stream
   */
  public async fetchLatest(): Promise<{ success: boolean; data: CanonicalTelemetry[]; onlineCount: number; error?: string }> {
    try {
      const [res, extRes] = await Promise.all([
        this.fetchAllNodes(),
        this.fetchExternalContext().catch(() => ({ success: false, data: undefined })),
      ]);

      const extContext = extRes.success && extRes.data ? {
        precipitation_mm: extRes.data.weather?.precipitation_mm_day ?? 0,
        temperature_c: extRes.data.weather?.temperature_c ?? 21.5,
        smap_surface_vwc: extRes.data.smap?.latest_surface_vwc ?? null,
      } : undefined;

      if (res.success && res.nodes) {
        const records: CanonicalTelemetry[] = [];
        let onlineCount = 0;
        for (const n of res.nodes) {
          if (n.is_online) onlineCount++;
          if (!n.latest_telemetry) continue;
          records.push(TelemetryApiClient.mapBackendRecordToCanonical(n.latest_telemetry, n.is_online, extContext));
        }
        return { success: true, data: records, onlineCount };
      }
      return { success: false, data: [], onlineCount: 0, error: res.error };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Network failure';
      return { success: false, data: [], onlineCount: 0, error: `Could not reach REST Gateway at ${this.config.baseUrl} (${msg})` };
    }
  }

  /**
   * Build an aligned multi-node CanonicalTelemetry timeline from live backend history for Analysis & Visuals
   */
  public async fetchLiveTimeline(limitPerNode: number = 40): Promise<{ success: boolean; data: CanonicalTelemetry[]; onlineCount: number }> {
    const nodesRes = await this.fetchAllNodes();
    if (!nodesRes.success || !nodesRes.nodes) {
      return { success: false, data: [], onlineCount: 0 };
    }
    const onlineCount = nodesRes.nodes.filter(n => n.is_online).length;
    const extRes = await this.fetchExternalContext().catch(() => ({ success: false, data: undefined }));
    const extContext = extRes.success && extRes.data ? {
      precipitation_mm: extRes.data.weather?.precipitation_mm_day ?? 0,
      temperature_c: extRes.data.weather?.temperature_c ?? 21.5,
      smap_surface_vwc: extRes.data.smap?.latest_surface_vwc ?? null,
    } : undefined;

    const historyResponses = await Promise.all(
      nodesRes.nodes.map(async (n) => {
        const hRes = await this.fetchNodeHistory(n.node_id, limitPerNode);
        return { node: n, history: hRes.success && hRes.history ? hRes.history : [] };
      })
    );

    const combined: CanonicalTelemetry[] = [];
    for (const { node, history } of historyResponses) {
      const chronological = [...history].reverse();
      for (const rec of chronological) {
        combined.push(TelemetryApiClient.mapBackendRecordToCanonical(rec, node.is_online, extContext));
      }
    }
    combined.sort((a, b) => new Date(a.timestamp_utc).getTime() - new Date(b.timestamp_utc).getTime());
    return { success: true, data: combined, onlineCount };
  }

  public async fetchDriftConfig(): Promise<{ success: boolean; config?: any; error?: string }> {
    try {
      const response = await fetch(`${this.config.baseUrl}/drift/config`, {
        headers: { 'Accept': 'application/json' },
      });
      if (!response.ok) return { success: false, error: `HTTP ${response.status}` };
      return await response.json();
    } catch (err: unknown) {
      return { success: false, error: err instanceof Error ? err.message : 'Network error' };
    }
  }

  public async updateDriftConfig(partialConfig: Record<string, unknown>): Promise<{ success: boolean; config?: any; error?: string }> {
    try {
      const response = await fetch(`${this.config.baseUrl}/drift/config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(partialConfig),
      });
      if (!response.ok) return { success: false, error: `HTTP ${response.status}` };
      return await response.json();
    } catch (err: unknown) {
      return { success: false, error: err instanceof Error ? err.message : 'Network error' };
    }
  }

  /**
   * Fetch live drift detection status summary across nodes
   */
  public async fetchDriftStatus(): Promise<{ success: boolean; data?: any; error?: string }> {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3500);

      const response = await fetch(`${this.config.baseUrl}/drift/status`, {
        signal: controller.signal,
        headers: { 'Accept': 'application/json' },
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        return { success: false, error: `Gateway returned HTTP ${response.status}` };
      }

      const json = await response.json();
      return { success: true, data: json };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Network failure';
      return { success: false, error: `Could not reach Drift endpoint (${msg})` };
    }
  }

  /**
   * Fetch external environmental context (NASA POWER weather & SMAP catalog status)
   */
  public async fetchExternalContext(refresh = false): Promise<{ success: boolean; data?: any; error?: string }> {
    if (!refresh && this.extCache && Date.now() - this.extCache.fetchedAt < 60000) {
      return { success: true, data: this.extCache.data };
    }
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);

      const response = await fetch(`${this.config.baseUrl}/external/context?refresh=${refresh ? 'true' : 'false'}`, {
        signal: controller.signal,
        headers: { 'Accept': 'application/json' },
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        return { success: false, error: `Gateway returned HTTP ${response.status}` };
      }

      const json = await response.json();
      if (json?.data) {
        this.extCache = { data: json.data, fetchedAt: Date.now() };
      }
      return { success: true, data: json?.data };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Network failure';
      return { success: false, error: `Could not reach External Context endpoint (${msg})` };
    }
  }

  public async setNasaLocation(
    latitude: number,
    longitude: number,
    label?: string
  ): Promise<{ success: boolean; data?: any; error?: string }> {
    try {
      const response = await fetch(`${this.config.baseUrl}/external/location`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({ latitude, longitude, label }),
      });
      if (!response.ok) return { success: false, error: `HTTP ${response.status}` };
      const json = await response.json();
      return { success: true, data: json?.data };
    } catch (err: unknown) {
      return { success: false, error: err instanceof Error ? err.message : 'Network error' };
    }
  }

  public async recalibrateLiveNodes(nodeId?: string): Promise<{ success: boolean; recalibrated?: any[]; nasa_ref_vwc?: number | null; error?: string }> {
    try {
      const response = await fetch(`${this.config.baseUrl}/drift/recalibrate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(nodeId ? { node_id: nodeId } : {}),
      });
      if (!response.ok) return { success: false, error: `HTTP ${response.status}` };
      return await response.json();
    } catch (err: unknown) {
      return { success: false, error: err instanceof Error ? err.message : 'Network error' };
    }
  }

  public async resetLiveRecalibration(nodeId?: string): Promise<{ success: boolean; error?: string }> {
    try {
      const response = await fetch(`${this.config.baseUrl}/drift/recalibrate/reset`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(nodeId ? { node_id: nodeId } : {}),
      });
      if (!response.ok) return { success: false, error: `HTTP ${response.status}` };
      return await response.json();
    } catch (err: unknown) {
      return { success: false, error: err instanceof Error ? err.message : 'Network error' };
    }
  }
}
