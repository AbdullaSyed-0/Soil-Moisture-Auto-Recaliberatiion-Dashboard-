import type { CanonicalTelemetry, DriftType, NodeMetadata, SystemStats } from '../types/telemetry';

export const NODES_METADATA: NodeMetadata[] = [
  {
    id: 'node-1',
    name: 'Node 1 (Gateway / Coordinator)',
    role: 'coordinator',
    depthCm: 10,
    soilLayer: 'topsoil',
    lat: 18.5204,
    lon: 73.8567,
    isDriftTarget: false,
  },
  {
    id: 'node-2',
    name: 'Node 2 (Relay / Router)',
    role: 'router',
    depthCm: 20,
    soilLayer: 'rootzone',
    lat: 18.5206,
    lon: 73.8569,
    isDriftTarget: false,
  },
  {
    id: 'node-3',
    name: 'Node 3 (Controlled Drift Target)',
    role: 'end_device',
    depthCm: 10,
    soilLayer: 'topsoil',
    lat: 18.5208,
    lon: 73.8572,
    isDriftTarget: true,
  },
];

/**
 * Generates realistic 48-hour time-series data at 30-min intervals (96 timestamps x 3 nodes = 288 records)
 */
export function generateMockTelemetryDataset(driftScenario: DriftType = 'gradual'): CanonicalTelemetry[] {
  const records: CanonicalTelemetry[] = [];
  const startTime = new Date('2026-09-28T00:00:00Z').getTime();
  const stepMs = 30 * 60 * 1000; // 30 minutes
  const totalSteps = 96; // 48 hours

  for (let step = 0; step < totalSteps; step++) {
    const timestampMs = startTime + step * stepMs;
    const dateObj = new Date(timestampMs);
    const timestamp_utc = dateObj.toISOString();
    const hour = dateObj.getUTCHours() + dateObj.getUTCMinutes() / 60;

    // Environmental / Meteorological simulation (Diurnal cycle)
    const air_temperature_c = parseFloat((22 + 8 * Math.sin((hour - 8) * (Math.PI / 12)) + (Math.random() * 0.4 - 0.2)).toFixed(1));
    const solar_radiation = Math.max(0, parseFloat((750 * Math.sin((hour - 6) * (Math.PI / 12)) + (Math.random() * 20 - 10)).toFixed(0)));
    const relative_humidity_pct = parseFloat((75 - 25 * Math.sin((hour - 8) * (Math.PI / 12)) + (Math.random() * 2 - 1)).toFixed(1));
    
    // Brief isolated rainfall event at step 60 (hour 30) of 1.8mm
    const precipitation_mm = step >= 60 && step <= 62 ? parseFloat((1.2 + Math.random() * 0.6).toFixed(1)) : 0.0;
    const wind_speed_mps = parseFloat((2.1 + 1.2 * Math.sin(hour * 0.5) + Math.random() * 0.4).toFixed(1));

    // Underlying ground baseline moisture (slight natural drying curve + rain bump)
    let natural_base_vwc = 0.250 - (step * 0.0003);
    if (step > 60) natural_base_vwc += 0.015 * Math.exp(-(step - 60) * 0.1);

    // NASA SMAP 9km Reference (Sampled every 3 hours; some nulls for testing)
    const isSmapSlot = step % 6 === 0;
    const isSmapMissing = step === 36 || step === 72; // Simulated satellite acquisition gap
    const smap_timestamp_utc = isSmapSlot && !isSmapMissing ? timestamp_utc : null;
    const smap_surface_vwc = isSmapSlot && !isSmapMissing 
      ? parseFloat((natural_base_vwc - 0.012 + (Math.random() * 0.006 - 0.003)).toFixed(3)) 
      : null;
    const smap_rootzone_vwc = isSmapSlot && !isSmapMissing 
      ? parseFloat((natural_base_vwc + 0.008 + (Math.random() * 0.004 - 0.002)).toFixed(3)) 
      : null;
    const smap_quality_flag = isSmapMissing ? 'missing' : 'nominal';

    // Gravimetric Ground Truth (Lab sampled every 12 hours: 00:00 and 12:00)
    const isGravSlot = step % 24 === 0;
    const gravimetric_moisture = isGravSlot 
      ? parseFloat((natural_base_vwc + (Math.random() * 0.004 - 0.002)).toFixed(3)) 
      : null;

    // Node 1 (Coordinator - Topsoil 10cm)
    const n1_raw_noise = (Math.random() * 0.004 - 0.002);
    const n1_initial_vwc = parseFloat((natural_base_vwc + n1_raw_noise).toFixed(3));
    const n1_raw_adc = Math.round(2300 + (n1_initial_vwc - 0.24) * 8000 + (Math.random() * 10 - 5));
    const n1_voltage = parseFloat((1.80 + (n1_raw_adc / 4095) * 1.5).toFixed(2));
    const n1_battery = parseFloat((3.30 - (step * 0.0002)).toFixed(2));

    // Node 2 (Router - Rootzone 20cm)
    const n2_raw_noise = (Math.random() * 0.004 - 0.002);
    const n2_initial_vwc = parseFloat((natural_base_vwc + 0.008 + n2_raw_noise).toFixed(3));
    const n2_raw_adc = Math.round(2280 + (n2_initial_vwc - 0.24) * 8000 + (Math.random() * 10 - 5));
    const n2_voltage = parseFloat((1.79 + (n2_raw_adc / 4095) * 1.5).toFixed(2));
    const n2_battery = parseFloat((3.29 - (step * 0.0002)).toFixed(2));

    // Node 3 (End Device - Target of Controlled Drift)
    let n3_drift_offset = 0;
    let n3_drift_score = 0.04;
    let n3_active_type: DriftType = 'none';

    if (driftScenario === 'gradual') {
      if (step >= 48) {
        n3_active_type = 'gradual';
        const driftProgress = (step - 48) / 48;
        n3_drift_offset = 0.130 * Math.pow(driftProgress, 1.2);
        n3_drift_score = parseFloat((0.08 + 0.82 * driftProgress).toFixed(2));
      }
    } else if (driftScenario === 'offset') {
      if (step >= 40) {
        n3_active_type = 'offset';
        n3_drift_offset = 0.095;
        n3_drift_score = 0.86;
      }
    } else if (driftScenario === 'stuck') {
      if (step >= 50) {
        n3_active_type = 'stuck';
        n3_drift_score = 0.92;
      }
    } else if (driftScenario === 'noise') {
      if (step >= 45) {
        n3_active_type = 'noise';
        n3_drift_offset = (Math.random() * 0.08 - 0.04);
        n3_drift_score = 0.74;
      }
    }

    const n3_raw_noise = (Math.random() * 0.004 - 0.002);
    const n3_initial_vwc = driftScenario === 'stuck' && step >= 50
      ? 0.298
      : parseFloat((natural_base_vwc + n3_drift_offset + n3_raw_noise).toFixed(3));
    const n3_raw_adc = Math.round(2305 + (n3_initial_vwc - 0.24) * 8000 + (Math.random() * 10 - 5));
    const n3_voltage = parseFloat((1.81 + (n3_raw_adc / 4095) * 1.5).toFixed(2));
    const n3_battery = parseFloat((3.28 - (step * 0.0003)).toFixed(2));

    // Peer Metrics computation
    const current_vwc_pool = [n1_initial_vwc, n2_initial_vwc, n3_initial_vwc].sort((a, b) => a - b);
    const peer_median_vwc = current_vwc_pool[1];
    const peer_mean_vwc = parseFloat(((n1_initial_vwc + n2_initial_vwc + n3_initial_vwc) / 3).toFixed(3));
    const peer_std_vwc = parseFloat(Math.sqrt(((n1_initial_vwc - peer_mean_vwc)**2 + (n2_initial_vwc - peer_mean_vwc)**2 + (n3_initial_vwc - peer_mean_vwc)**2) / 3).toFixed(4));

    // Target Node 3 Calibration Calculation
    const n3_peer_disagree = parseFloat(Math.abs(n3_initial_vwc - ((n1_initial_vwc + n2_initial_vwc) / 2)).toFixed(3));
    const n3_confidence = parseFloat(Math.max(0.40, 0.98 - (n3_drift_score * 0.45) - (n3_peer_disagree * 1.5)).toFixed(2));
    const n3_manual_review = n3_confidence < 0.72 || n3_drift_score > 0.75;
    const n3_corrected_vwc = parseFloat((n3_initial_vwc - (n3_drift_offset * 0.94)).toFixed(3));

    const n3_reason = n3_manual_review
      ? (n3_active_type === 'stuck' ? 'ERR_SENSOR_INVARIANT_VALUE_STUCK' : 'ERR_PEER_DIVERGENCE_PERSISTENT_NO_PRECIP')
      : (n3_drift_score > 0.4 ? 'WARN_MODERATE_PEER_DEVIATION' : 'NOMINAL_OPERATION');

    // Node 1 Record
    records.push({
      timestamp_utc,
      node_id: 'node-1',
      zigbee_role: 'coordinator',
      latitude: 18.5204,
      longitude: 73.8567,
      raw_adc: n1_raw_adc,
      sensor_voltage_v: n1_voltage,
      filtered_adc: n1_raw_adc - 2,
      initial_moisture_vwc: n1_initial_vwc,
      battery_voltage_v: n1_battery,
      rssi_dbm: -62,
      lqi: 242,
      packet_sequence: step * 3 + 1,
      network_status: 'online',
      soil_batch_id: 'VIT-SOIL-BLK-A',
      probe_depth_cm: 10,
      firmware_version: 'v1.4.2-c6',
      peer_median_vwc,
      peer_mean_vwc,
      peer_std_vwc,
      peer_disagreement_score: parseFloat(Math.abs(n1_initial_vwc - peer_median_vwc).toFixed(3)),
      smap_product_id: 'NASA/SMAP/SPL4SMGP/008',
      smap_timestamp_utc,
      smap_surface_vwc,
      smap_rootzone_vwc,
      smap_quality_flag,
      precipitation_mm,
      air_temperature_c,
      relative_humidity_pct,
      solar_radiation,
      wind_speed_mps,
      sample_id: `SMP-${step}-N1`,
      gravimetric_moisture,
      drift_type: 'none',
      drift_amount: 0,
      drift_rate: 0,
      drift_start_timestamp_utc: null,
      drift_label: 'control_baseline',
      control_node_flag: true,
      model_version: 'v2.1-ensemble',
      drift_score: 0.02,
      predicted_drift_class: 'none',
      predicted_drift_magnitude: 0,
      corrected_moisture_vwc: n1_initial_vwc,
      confidence_score: 0.99,
      manual_review_flag: false,
      reason_code: 'NOMINAL_BASELINE',
    });

    // Node 2 Record
    records.push({
      timestamp_utc,
      node_id: 'node-2',
      zigbee_role: 'router',
      latitude: 18.5206,
      longitude: 73.8569,
      raw_adc: n2_raw_adc,
      sensor_voltage_v: n2_voltage,
      filtered_adc: n2_raw_adc - 1,
      initial_moisture_vwc: n2_initial_vwc,
      battery_voltage_v: n2_battery,
      rssi_dbm: -68,
      lqi: 218,
      packet_sequence: step * 3 + 2,
      network_status: 'online',
      soil_batch_id: 'VIT-SOIL-BLK-A',
      probe_depth_cm: 20,
      firmware_version: 'v1.4.2-c6',
      peer_median_vwc,
      peer_mean_vwc,
      peer_std_vwc,
      peer_disagreement_score: parseFloat(Math.abs(n2_initial_vwc - peer_median_vwc).toFixed(3)),
      smap_product_id: 'NASA/SMAP/SPL4SMGP/008',
      smap_timestamp_utc,
      smap_surface_vwc,
      smap_rootzone_vwc,
      smap_quality_flag,
      precipitation_mm,
      air_temperature_c,
      relative_humidity_pct,
      solar_radiation,
      wind_speed_mps,
      sample_id: `SMP-${step}-N2`,
      gravimetric_moisture: gravimetric_moisture ? parseFloat((gravimetric_moisture + 0.008).toFixed(3)) : null,
      drift_type: 'none',
      drift_amount: 0,
      drift_rate: 0,
      drift_start_timestamp_utc: null,
      drift_label: 'control_baseline',
      control_node_flag: true,
      model_version: 'v2.1-ensemble',
      drift_score: 0.03,
      predicted_drift_class: 'none',
      predicted_drift_magnitude: 0,
      corrected_moisture_vwc: n2_initial_vwc,
      confidence_score: 0.97,
      manual_review_flag: false,
      reason_code: 'NOMINAL_BASELINE',
    });

    // Node 3 Record
    records.push({
      timestamp_utc,
      node_id: 'node-3',
      zigbee_role: 'end_device',
      latitude: 18.5208,
      longitude: 73.8572,
      raw_adc: n3_raw_adc,
      sensor_voltage_v: n3_voltage,
      filtered_adc: n3_raw_adc - 3,
      initial_moisture_vwc: n3_initial_vwc,
      battery_voltage_v: n3_battery,
      rssi_dbm: -78,
      lqi: 184,
      packet_sequence: step * 3 + 3,
      network_status: n3_manual_review ? 'degraded' : 'online',
      soil_batch_id: 'VIT-SOIL-BLK-A',
      probe_depth_cm: 10,
      firmware_version: 'v1.4.2-c6',
      peer_median_vwc,
      peer_mean_vwc,
      peer_std_vwc,
      peer_disagreement_score: n3_peer_disagree,
      smap_product_id: 'NASA/SMAP/SPL4SMGP/008',
      smap_timestamp_utc,
      smap_surface_vwc,
      smap_rootzone_vwc,
      smap_quality_flag,
      precipitation_mm,
      air_temperature_c,
      relative_humidity_pct,
      solar_radiation,
      wind_speed_mps,
      sample_id: `SMP-${step}-N3`,
      gravimetric_moisture,
      drift_type: n3_active_type,
      drift_amount: parseFloat(n3_drift_offset.toFixed(3)),
      drift_rate: n3_active_type === 'gradual' ? 0.003 : 0,
      drift_start_timestamp_utc: n3_active_type !== 'none' ? new Date(startTime + 48 * stepMs).toISOString() : null,
      drift_label: n3_active_type !== 'none' ? `injected_${n3_active_type}_drift` : 'target_baseline',
      control_node_flag: false,
      model_version: 'v2.1-ensemble',
      drift_score: n3_drift_score,
      predicted_drift_class: n3_active_type,
      predicted_drift_magnitude: parseFloat(n3_drift_offset.toFixed(3)),
      corrected_moisture_vwc: n3_corrected_vwc,
      confidence_score: n3_confidence,
      manual_review_flag: n3_manual_review,
      reason_code: n3_reason,
    });
  }

  return records;
}

export function computeSystemStats(telemetryList: CanonicalTelemetry[]): SystemStats {
  if (telemetryList.length === 0) {
    return {
      totalNodes: 3,
      onlineNodes: 3,
      activeDriftAlerts: 0,
      manualReviewRequiredCount: 0,
      smapStatus: 'nominal',
      avgConfidence: 1.0,
      lastSyncTimestamp: new Date().toISOString(),
    };
  }

  const latestByNode = new Map<string, CanonicalTelemetry>();
  for (const item of telemetryList) {
    const existing = latestByNode.get(item.node_id);
    if (!existing || new Date(item.timestamp_utc) > new Date(existing.timestamp_utc)) {
      latestByNode.set(item.node_id, item);
    }
  }

  const latestRecords = Array.from(latestByNode.values());
  const onlineNodes = latestRecords.filter(r => r.network_status !== 'offline').length;
  const activeDriftAlerts = latestRecords.filter(r => r.drift_score > 0.5).length;
  const manualReviewRequiredCount = latestRecords.filter(r => r.manual_review_flag).length;
  const avgConfidence = parseFloat((latestRecords.reduce((acc, r) => acc + r.confidence_score, 0) / latestRecords.length).toFixed(2));
  const latestTimestamp = latestRecords.reduce((max, r) => r.timestamp_utc > max ? r.timestamp_utc : max, latestRecords[0].timestamp_utc);

  return {
    totalNodes: 3,
    onlineNodes,
    activeDriftAlerts,
    manualReviewRequiredCount,
    smapStatus: latestRecords[0]?.smap_quality_flag || 'nominal',
    avgConfidence,
    lastSyncTimestamp: latestTimestamp,
  };
}
