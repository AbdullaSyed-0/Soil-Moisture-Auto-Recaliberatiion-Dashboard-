/**
 * Canonical Data Schema for SoilSync: Soil-to-Sensor Drift Self-Calibrating Network
 * Precision Agriculture In-Situ Sensor Mesh Platform
 */

export type ZigbeeRole = 'coordinator' | 'router' | 'end_device';
export type NetworkStatus = 'online' | 'degraded' | 'offline';
export type SmapQualityFlag = 'nominal' | 'degraded' | 'missing';
export type DriftType = 'none' | 'offset' | 'gradual' | 'gain' | 'noise' | 'stuck' | 'correlated';

export interface CanonicalTelemetry {
  // Telemetry identifiers & physical layer
  timestamp_utc: string; // ISO 8601 UTC e.g. "2026-09-30T15:30:00Z"
  node_id: string; // "node-1" | "node-2" | "node-3"
  zigbee_role: ZigbeeRole;
  latitude: number;
  longitude: number;
  raw_adc: number;
  sensor_voltage_v: number;
  filtered_adc: number;
  initial_moisture_vwc: number; // m³/m³
  battery_voltage_v: number;
  rssi_dbm: number;
  lqi: number;
  packet_sequence: number;
  network_status: NetworkStatus;
  soil_batch_id: string;
  probe_depth_cm: number;
  firmware_version: string;

  // Peer and external features
  peer_median_vwc: number;
  peer_mean_vwc: number;
  peer_std_vwc: number;
  peer_disagreement_score: number;
  smap_product_id: string;
  smap_timestamp_utc: string | null;
  smap_surface_vwc: number | null; // Nullable if missing
  smap_rootzone_vwc: number | null;
  smap_quality_flag: SmapQualityFlag;
  precipitation_mm: number;
  air_temperature_c: number;
  relative_humidity_pct: number;
  solar_radiation: number; // W/m²
  wind_speed_mps: number;

  // Ground truth and drift labels
  sample_id: string;
  gravimetric_moisture: number | null; // Nullable if not sampled
  drift_type: DriftType;
  drift_amount: number;
  drift_rate: number;
  drift_start_timestamp_utc: string | null;
  drift_label: string;
  control_node_flag: boolean;

  // Model outputs
  model_version: string;
  drift_score: number; // 0.0 to 1.0
  predicted_drift_class: string;
  predicted_drift_magnitude: number;
  corrected_moisture_vwc: number; // m³/m³
  confidence_score: number; // 0.0 to 1.0 (or %)
  manual_review_flag: boolean;
  reason_code: string;

  // Extended DriftEngine Step 0-6 & Exception Handling fields
  experiment_case?: string;
  smoothed_drift_vwc?: number;
  peer_spread_vwc?: number;
  offset_b_hat?: number;
  calibration_action?: string;
  recalibration_confidence?: number;
  smap_correlation?: number | null;
  variability_events_1h?: number;
  high_variability_500m_1h?: boolean;
  moist_dry_ratio?: number | null;
  ratio_exception_suppressed?: boolean;
  peers_changing_while_static?: boolean;
  peer_imputed_vwc?: number | null;
  weather_gated?: boolean;
}

export interface NodeMetadata {
  id: string;
  name: string;
  role: ZigbeeRole;
  depthCm: number;
  soilLayer: 'topsoil' | 'rootzone' | 'deep';
  lat: number;
  lon: number;
  isDriftTarget?: boolean;
}

export interface SystemStats {
  totalNodes: number;
  onlineNodes: number;
  activeDriftAlerts: number;
  manualReviewRequiredCount: number;
  smapStatus: SmapQualityFlag;
  avgConfidence: number;
  lastSyncTimestamp: string;
}
