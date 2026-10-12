import type { CanonicalTelemetry } from '../types/telemetry';

export interface BackendTelemetryRecord {
  id?: string;
  received_at?: string;
  timestamp_ms: number;
  node_id: string;
  raw_adc: number;
  filtered_adc: number;
  sensor_voltage_v: number;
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

export const DEFAULT_API_CONFIG: ApiConfig = {
  baseUrl: 'http://localhost:5000/api',
  pollingIntervalMs: 2000,
  useLiveStream: true,
};

export class TelemetryApiClient {
  private config: ApiConfig;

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
      const timeoutId = setTimeout(() => controller.abort(), 3500);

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
   * Legacy adapter method for compatibility
   */
  public async fetchLatest(): Promise<{ success: boolean; data: CanonicalTelemetry[]; error?: string }> {
    try {
      const res = await this.fetchAllNodes();
      if (res.success && res.nodes) {
        return { success: true, data: [] };
      }
      return { success: false, data: [], error: res.error };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Network failure';
      return { success: false, data: [], error: `Could not reach REST Gateway at ${this.config.baseUrl} (${msg})` };
    }
  }
}
