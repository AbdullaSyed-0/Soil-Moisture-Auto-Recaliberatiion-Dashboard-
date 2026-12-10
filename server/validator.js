/**
 * Telemetry & Calibration Payload Validator for SoilSync ESP32 Ingestion
 * 
 * Enforces strict validation of measured physical layer telemetry:
 * - node_id: Non-empty string (e.g. "NODE_01", "NODE_02", "NODE_03")
 * - timestamp_ms: Non-negative integer/number
 * - raw_adc: 12-bit integer range [0, 4095]
 * - filtered_adc: 12-bit number range [0, 4095]
 * - sensor_voltage_v: Voltage reading in range [0.0, 5.0]
 * 
 * Optional Stage 2 Calibration Metadata:
 * - sample_id, soil_batch_id, calibration_phase, seq_in_sample, packet_index,
 *   container_tare_g, container_plus_dry_soil_g, dry_soil_mass_g,
 *   container_plus_wet_soil_g, wet_soil_mass_g, water_added_ml,
 *   soil_volume_cm3, soil_temperature_c, bulk_density_g_cm3,
 *   gravimetric_moisture_g_g, reference_vwc_m3_m3
 */

export const ALLOWED_CALIBRATION_PHASES = ['air_endpoint', 'soil_moisture', 'water_endpoint'];

/**
 * Validate standard live telemetry payload with optional calibration metadata
 */
export function validateTelemetryPayload(payload) {
  const errors = [];

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return {
      valid: false,
      errors: ['Payload must be a valid JSON object.'],
    };
  }

  // 1. Validate node_id
  if (typeof payload.node_id !== 'string' || payload.node_id.trim().length === 0) {
    errors.push('Field "node_id" is required and must be a non-empty string (e.g., "NODE_01").');
  }

  // 2. Validate timestamp_ms
  const ts = Number(payload.timestamp_ms);
  if (payload.timestamp_ms === undefined || payload.timestamp_ms === null || isNaN(ts) || ts < 0 || !Number.isFinite(ts)) {
    errors.push('Field "timestamp_ms" is required and must be a non-negative number (e.g., millis() from ESP32).');
  }

  // 3. Validate raw_adc (12-bit: 0 - 4095)
  const rawAdc = Number(payload.raw_adc);
  if (payload.raw_adc === undefined || payload.raw_adc === null || isNaN(rawAdc) || !Number.isFinite(rawAdc)) {
    errors.push('Field "raw_adc" is required and must be a number.');
  } else if (rawAdc < 0 || rawAdc > 4095) {
    errors.push(`Field "raw_adc" value (${rawAdc}) is out of 12-bit ADC range [0, 4095].`);
  }

  // 4. Validate filtered_adc (12-bit: 0 - 4095)
  const filteredAdc = Number(payload.filtered_adc);
  if (payload.filtered_adc === undefined || payload.filtered_adc === null || isNaN(filteredAdc) || !Number.isFinite(filteredAdc)) {
    errors.push('Field "filtered_adc" is required and must be a number.');
  } else if (filteredAdc < 0 || filteredAdc > 4095) {
    errors.push(`Field "filtered_adc" value (${filteredAdc}) is out of 12-bit ADC range [0, 4095].`);
  }

  // 5. Validate sensor_voltage_v
  const voltage = Number(payload.sensor_voltage_v);
  if (payload.sensor_voltage_v === undefined || payload.sensor_voltage_v === null || isNaN(voltage) || !Number.isFinite(voltage)) {
    errors.push('Field "sensor_voltage_v" is required and must be a number.');
  } else if (voltage < 0.0 || voltage > 5.0) {
    errors.push(`Field "sensor_voltage_v" value (${voltage}V) is out of expected sensor voltage range [0.0V, 5.0V].`);
  }

  // Extract optional calibration fields if present
  const calibrationMeta = extractOptionalCalibrationFields(payload, errors, false);

  // Optional spatial coordinates (used for 500 m drift variability clustering)
  let latitude;
  let longitude;
  if (payload.latitude !== undefined && payload.latitude !== null) {
    const lat = Number(payload.latitude);
    if (!isNaN(lat) && lat >= -90 && lat <= 90) latitude = Math.round(lat * 1e6) / 1e6;
  }
  if (payload.longitude !== undefined && payload.longitude !== null) {
    const lon = Number(payload.longitude);
    if (!isNaN(lon) && lon >= -180 && lon <= 180) longitude = Math.round(lon * 1e6) / 1e6;
  }

  if (errors.length > 0) {
    return {
      valid: false,
      errors,
    };
  }

  return {
    valid: true,
    data: {
      node_id: payload.node_id.trim().toUpperCase(),
      timestamp_ms: Math.round(ts),
      raw_adc: Math.round(rawAdc),
      filtered_adc: Math.round(filteredAdc * 1000) / 1000,
      sensor_voltage_v: Math.round(voltage * 1000) / 1000,
      ...(latitude !== undefined ? { latitude } : {}),
      ...(longitude !== undefined ? { longitude } : {}),
      ...(payload.env_context && typeof payload.env_context === 'object' ? { env_context: payload.env_context } : {}),
      ...calibrationMeta,
    },
  };
}

/**
 * Validate dedicated Stage 2 calibration record payload
 * Requires raw telemetry PLUS sample_id & calibration_phase
 */
export function validateCalibrationPayload(payload) {
  const errors = [];

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return {
      valid: false,
      errors: ['Payload must be a valid JSON object.'],
    };
  }

  // 1. Validate required raw fields
  if (typeof payload.node_id !== 'string' || payload.node_id.trim().length === 0) {
    errors.push('Field "node_id" is required and must be a non-empty string (e.g., "NODE_01").');
  }

  const ts = Number(payload.timestamp_ms);
  if (payload.timestamp_ms === undefined || payload.timestamp_ms === null || isNaN(ts) || ts < 0 || !Number.isFinite(ts)) {
    errors.push('Field "timestamp_ms" is required and must be a non-negative number.');
  }

  const rawAdc = Number(payload.raw_adc);
  if (payload.raw_adc === undefined || payload.raw_adc === null || isNaN(rawAdc) || !Number.isFinite(rawAdc)) {
    errors.push('Field "raw_adc" is required and must be a number.');
  } else if (rawAdc < 0 || rawAdc > 4095) {
    errors.push(`Field "raw_adc" value (${rawAdc}) is out of 12-bit ADC range [0, 4095].`);
  }

  const filteredAdc = Number(payload.filtered_adc);
  if (payload.filtered_adc === undefined || payload.filtered_adc === null || isNaN(filteredAdc) || !Number.isFinite(filteredAdc)) {
    errors.push('Field "filtered_adc" is required and must be a number.');
  } else if (filteredAdc < 0 || filteredAdc > 4095) {
    errors.push(`Field "filtered_adc" value (${filteredAdc}) is out of 12-bit ADC range [0, 4095].`);
  }

  const voltage = Number(payload.sensor_voltage_v);
  if (payload.sensor_voltage_v === undefined || payload.sensor_voltage_v === null || isNaN(voltage) || !Number.isFinite(voltage)) {
    errors.push('Field "sensor_voltage_v" is required and must be a number.');
  } else if (voltage < 0.0 || voltage > 5.0) {
    errors.push(`Field "sensor_voltage_v" value (${voltage}V) is out of expected sensor voltage range [0.0V, 5.0V].`);
  }

  // 2. Validate calibration mandatory fields
  if (typeof payload.sample_id !== 'string' || payload.sample_id.trim().length === 0) {
    errors.push('Field "sample_id" is required for calibration records (e.g., "CALIB_SOIL_S01_R1").');
  }

  if (typeof payload.calibration_phase !== 'string' || !ALLOWED_CALIBRATION_PHASES.includes(payload.calibration_phase.trim().toLowerCase())) {
    errors.push(`Field "calibration_phase" must be one of: ${ALLOWED_CALIBRATION_PHASES.join(', ')}.`);
  }

  // 3. Extract and validate optional calibration metadata
  const calibrationMeta = extractOptionalCalibrationFields(payload, errors, true);

  if (errors.length > 0) {
    return {
      valid: false,
      errors,
    };
  }

  return {
    valid: true,
    data: {
      node_id: payload.node_id.trim().toUpperCase(),
      timestamp_ms: Math.round(ts),
      raw_adc: Math.round(rawAdc),
      filtered_adc: Math.round(filteredAdc * 1000) / 1000,
      sensor_voltage_v: Math.round(voltage * 1000) / 1000,
      sample_id: payload.sample_id.trim(),
      calibration_phase: payload.calibration_phase.trim().toLowerCase(),
      ...calibrationMeta,
    },
  };
}

/**
 * Helper to validate optional Stage 2 calibration metadata fields
 */
function extractOptionalCalibrationFields(payload, errors, _isStrictCalibration = false) {
  const result = {};

  if (payload.soil_batch_id !== undefined && payload.soil_batch_id !== null) {
    if (typeof payload.soil_batch_id !== 'string' || payload.soil_batch_id.trim().length === 0) {
      errors.push('Optional field "soil_batch_id" must be a non-empty string.');
    } else {
      result.soil_batch_id = payload.soil_batch_id.trim();
    }
  }

  if (payload.seq_in_sample !== undefined && payload.seq_in_sample !== null) {
    const seq = Number(payload.seq_in_sample);
    if (!Number.isInteger(seq) || seq < 1) {
      errors.push('Optional field "seq_in_sample" must be a positive integer (e.g. 1, 2, 3).');
    } else {
      result.seq_in_sample = seq;
    }
  }

  if (payload.packet_index !== undefined && payload.packet_index !== null) {
    const idx = Number(payload.packet_index);
    if (!Number.isInteger(idx) || idx < 1) {
      errors.push('Optional field "packet_index" must be a positive integer (e.g. 1..40).');
    } else {
      result.packet_index = idx;
    }
  }

  const numericFields = [
    { name: 'container_tare_g', min: 0, max: 5000 },
    { name: 'container_plus_dry_soil_g', min: 0, max: 5000 },
    { name: 'dry_soil_mass_g', min: 0, max: 5000 },
    { name: 'container_plus_wet_soil_g', min: 0, max: 5000 },
    { name: 'wet_soil_mass_g', min: 0, max: 5000 },
    { name: 'water_added_ml', min: 0, max: 5000 },
    { name: 'soil_volume_cm3', min: 0.1, max: 5000 },
    { name: 'soil_temperature_c', min: -20, max: 80 },
    { name: 'bulk_density_g_cm3', min: 0.1, max: 3.5 },
    { name: 'gravimetric_moisture_g_g', min: 0, max: 2.0 },
    { name: 'reference_vwc_m3_m3', min: 0, max: 1.0 },
  ];

  for (const field of numericFields) {
    if (payload[field.name] !== undefined && payload[field.name] !== null) {
      const val = Number(payload[field.name]);
      if (isNaN(val) || !Number.isFinite(val)) {
        errors.push(`Optional field "${field.name}" must be a finite number.`);
      } else if (val < field.min || val > field.max) {
        errors.push(`Field "${field.name}" value (${val}) is out of expected range [${field.min}, ${field.max}].`);
      } else {
        result[field.name] = Math.round(val * 10000) / 10000;
      }
    }
  }

  if (payload.is_synthetic_test !== undefined && payload.is_synthetic_test !== null) {
    result.is_synthetic_test = Boolean(payload.is_synthetic_test);
  }

  return result;
}
