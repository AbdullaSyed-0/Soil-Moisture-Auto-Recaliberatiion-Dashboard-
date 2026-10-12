import type { CanonicalTelemetry, DriftType, NetworkStatus, SmapQualityFlag, ZigbeeRole } from '../types/telemetry';

export function parseCanonicalCsv(csvText: string): { success: boolean; data: CanonicalTelemetry[]; error?: string } {
  try {
    const lines = csvText.trim().split(/\r?\n/);
    if (lines.length < 2) {
      return { success: false, data: [], error: 'CSV file must contain a header row and at least one data row.' };
    }

    const headers = lines[0].split(',').map(h => h.trim().replace(/^["']|["']$/g, ''));
    
    // Check key required columns
    const requiredCols = ['timestamp_utc', 'node_id', 'raw_adc', 'initial_moisture_vwc', 'corrected_moisture_vwc'];
    for (const req of requiredCols) {
      if (!headers.includes(req)) {
        return { success: false, data: [], error: `Missing required schema column: "${req}". Please verify CSV conforms to the canonical data contract.` };
      }
    }

    const result: CanonicalTelemetry[] = [];

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;

      const values = parseCsvRow(line);
      if (values.length < headers.length) continue;

      const row: Record<string, string> = {};
      headers.forEach((h, idx) => {
        row[h] = values[idx]?.trim() || '';
      });

      const parseNum = (val: string, fallback: number = 0): number => {
        const n = parseFloat(val);
        return isNaN(n) ? fallback : n;
      };

      const parseNullableNum = (val: string): number | null => {
        if (!val || val.toLowerCase() === 'null' || val.toLowerCase() === 'nan' || val === '') return null;
        const n = parseFloat(val);
        return isNaN(n) ? null : n;
      };

      const parseBool = (val: string): boolean => {
        return val.toLowerCase() === 'true' || val === '1';
      };

      const telemetry: CanonicalTelemetry = {
        timestamp_utc: row.timestamp_utc || new Date().toISOString(),
        node_id: row.node_id || 'node-1',
        zigbee_role: (row.zigbee_role as ZigbeeRole) || 'end_device',
        latitude: parseNum(row.latitude, 18.5204),
        longitude: parseNum(row.longitude, 73.8567),
        raw_adc: parseNum(row.raw_adc, 2400),
        sensor_voltage_v: parseNum(row.sensor_voltage_v, 1.8),
        filtered_adc: parseNum(row.filtered_adc, parseNum(row.raw_adc, 2400)),
        initial_moisture_vwc: parseNum(row.initial_moisture_vwc, 0.25),
        battery_voltage_v: parseNum(row.battery_voltage_v, 3.3),
        rssi_dbm: parseNum(row.rssi_dbm, -70),
        lqi: parseNum(row.lqi, 200),
        packet_sequence: parseNum(row.packet_sequence, i),
        network_status: (row.network_status as NetworkStatus) || 'online',
        soil_batch_id: row.soil_batch_id || 'VIT-SOIL-BLK-A',
        probe_depth_cm: parseNum(row.probe_depth_cm, 10),
        firmware_version: row.firmware_version || 'v1.4.2-c6',
        peer_median_vwc: parseNum(row.peer_median_vwc, parseNum(row.initial_moisture_vwc, 0.25)),
        peer_mean_vwc: parseNum(row.peer_mean_vwc, parseNum(row.initial_moisture_vwc, 0.25)),
        peer_std_vwc: parseNum(row.peer_std_vwc, 0.005),
        peer_disagreement_score: parseNum(row.peer_disagreement_score, 0),
        smap_product_id: row.smap_product_id || 'NASA/SMAP/SPL4SMGP/008',
        smap_timestamp_utc: row.smap_timestamp_utc || null,
        smap_surface_vwc: parseNullableNum(row.smap_surface_vwc),
        smap_rootzone_vwc: parseNullableNum(row.smap_rootzone_vwc),
        smap_quality_flag: (row.smap_quality_flag as SmapQualityFlag) || 'nominal',
        precipitation_mm: parseNum(row.precipitation_mm, 0),
        air_temperature_c: parseNum(row.air_temperature_c, 26.0),
        relative_humidity_pct: parseNum(row.relative_humidity_pct, 60.0),
        solar_radiation: parseNum(row.solar_radiation, 500),
        wind_speed_mps: parseNum(row.wind_speed_mps, 2.0),
        sample_id: row.sample_id || `SMP-CSV-${i}`,
        gravimetric_moisture: parseNullableNum(row.gravimetric_moisture),
        drift_type: (row.drift_type as DriftType) || 'none',
        drift_amount: parseNum(row.drift_amount, 0),
        drift_rate: parseNum(row.drift_rate, 0),
        drift_start_timestamp_utc: row.drift_start_timestamp_utc || null,
        drift_label: row.drift_label || 'csv_sample',
        control_node_flag: parseBool(row.control_node_flag || 'false'),
        model_version: row.model_version || 'v2.1-ensemble',
        drift_score: parseNum(row.drift_score, 0.05),
        predicted_drift_class: row.predicted_drift_class || 'none',
        predicted_drift_magnitude: parseNum(row.predicted_drift_magnitude, 0),
        corrected_moisture_vwc: parseNum(row.corrected_moisture_vwc, parseNum(row.initial_moisture_vwc, 0.25)),
        confidence_score: parseNum(row.confidence_score, 0.95),
        manual_review_flag: parseBool(row.manual_review_flag || 'false'),
        reason_code: row.reason_code || 'NOMINAL_OPERATION',
      };

      result.push(telemetry);
    }

    return { success: true, data: result };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown CSV parse error';
    return { success: false, data: [], error: message };
  }
}

function parseCsvRow(text: string): string[] {
  const result: string[] = [];
  let curr = '';
  let inQuotes = false;
  
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"' || char === "'") {
      inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) {
      result.push(curr);
      curr = '';
    } else {
      curr += char;
    }
  }
  result.push(curr);
  return result;
}

export function exportDatasetToCsv(data: CanonicalTelemetry[]): string {
  if (data.length === 0) return '';
  const headers = Object.keys(data[0]);
  const rows = data.map(row => {
    return headers.map(header => {
      const val = (row as unknown as Record<string, unknown>)[header];
      if (val === null || val === undefined) return '';
      if (typeof val === 'string' && (val.includes(',') || val.includes('"'))) {
        return `"${val.replace(/"/g, '""')}"`;
      }
      return String(val);
    }).join(',');
  });
  return [headers.join(','), ...rows].join('\n');
}
