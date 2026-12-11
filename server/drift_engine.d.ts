/** Types for the parts of drift_engine.js that the website's simulator uses. */
export interface EngineReading {
  node_id: string;
  sensor_voltage_v: number;
  raw_adc: number;
}

export interface EngineResult {
  initial_moisture_vwc: number;
  corrected_moisture_vwc: number;
  peer_reference_vwc: number | null;
  offset_b_hat: number;
  recalibration_confidence: number;
  confidence_score: number;
  consecutive_discrepancy_count: number;
  drift_status: 'normal' | 'suspected_drift' | 'manual_review';
  drift_type: string;
  calibration_action: string;
  weather_gated: boolean;
  reason_code: string;
}

export class DriftEngine {
  constructor(config?: Record<string, unknown>);
  evaluateNode(
    nodeId: string,
    telemetry: EngineReading,
    allNodes: Record<string, { latest_telemetry: EngineReading; last_seen_utc: string }>,
    nodeHistory: Record<string, EngineReading[]>,
    envContext?: { precipitation_mm?: number } | null,
  ): EngineResult;
}
