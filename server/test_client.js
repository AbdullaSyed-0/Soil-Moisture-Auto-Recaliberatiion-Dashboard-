/**
 * SoilSync Backend Verification Test Suite
 * Stage 1 Telemetry & Stage 2 Calibration Ingestion Tests
 */

const BASE_URL = 'http://localhost:5000/api';

async function runTests() {
  console.log('🧪 Starting SoilSync Comprehensive Test Suite (Telemetry + Calibration Readiness)...\n');
  let passed = 0;
  let failed = 0;

  async function assert(desc, fn) {
    try {
      await fn();
      console.log(`  ✅ PASS: ${desc}`);
      passed++;
    } catch (err) {
      console.error(`  ❌ FAIL: ${desc}`);
      console.error(`     Error: ${err.message}`);
      failed++;
    }
  }

  // Test 1: GET /api/health
  await assert('Health check endpoint returns status ok and stats', async () => {
    const res = await fetch(`${BASE_URL}/health`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (json.status !== 'ok' || !json.service) throw new Error(`Unexpected payload: ${JSON.stringify(json)}`);
  });

  // Test 2: Standard Telemetry POST /api/telemetry
  await assert('POST /api/telemetry accepts standard live telemetry', async () => {
    const payload = {
      timestamp_ms: 10500,
      node_id: 'NODE_01',
      raw_adc: 2750,
      filtered_adc: 2745.5,
      sensor_voltage_v: 2.212,
    };
    const res = await fetch(`${BASE_URL}/telemetry`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.status !== 201) throw new Error(`Expected HTTP 201, got ${res.status}`);
    const json = await res.json();
    if (!json.success || json.data.node_id !== 'NODE_01' || json.data.raw_adc !== 2750) {
      throw new Error(`Data mismatch: ${JSON.stringify(json)}`);
    }
  });

  // Test 3: Standard Telemetry with Optional Calibration Metadata
  await assert('POST /api/telemetry accepts optional calibration metadata without error', async () => {
    const payload = {
      timestamp_ms: 12000,
      node_id: 'NODE_02',
      raw_adc: 2100,
      filtered_adc: 2095.0,
      sensor_voltage_v: 1.688,
      sample_id: 'TEST_OPTIONAL_META_01',
      calibration_phase: 'soil_moisture',
      reference_vwc_m3_m3: 0.185,
    };
    const res = await fetch(`${BASE_URL}/telemetry`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.status !== 201) throw new Error(`Expected HTTP 201, got ${res.status}`);
    const json = await res.json();
    if (!json.success || json.data.reference_vwc_m3_m3 !== 0.185) {
      throw new Error(`Metadata not preserved: ${JSON.stringify(json)}`);
    }
  });

  // Test 4: Stage 2 Calibration Record POST /api/calibration/record (Valid Synthetic Record)
  await assert('POST /api/calibration/record accepts valid Stage 2 calibration entry', async () => {
    const calibPayload = {
      timestamp_ms: 35000,
      node_id: 'NODE_01',
      raw_adc: 2450,
      filtered_adc: 2448.2,
      sensor_voltage_v: 1.972,
      sample_id: 'TEST_CALIB_SOIL_S02_R1',
      soil_batch_id: 'BATCH_SANDY_LOAM_A',
      calibration_phase: 'soil_moisture',
      seq_in_sample: 1,
      packet_index: 5,
      container_tare_g: 142.50,
      container_plus_dry_soil_g: 662.50,
      dry_soil_mass_g: 520.00,
      container_plus_wet_soil_g: 724.90,
      wet_soil_mass_g: 582.40,
      water_added_ml: 62.40,
      soil_volume_cm3: 400.0,
      soil_temperature_c: 23.4,
      bulk_density_g_cm3: 1.3000,
      gravimetric_moisture_g_g: 0.1200,
      reference_vwc_m3_m3: 0.1560,
      is_synthetic_test: true,
    };

    const res = await fetch(`${BASE_URL}/calibration/record`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(calibPayload),
    });
    if (res.status !== 201) throw new Error(`Expected HTTP 201, got ${res.status}`);
    const json = await res.json();
    if (!json.success || !json.data.id || json.data.reference_vwc_m3_m3 !== 0.156) {
      throw new Error(`Calibration record mismatch: ${JSON.stringify(json)}`);
    }
    if (json.data.raw_adc !== 2450 || json.data.sensor_voltage_v !== 1.972) {
      throw new Error('Raw immutable fields altered during storage');
    }
  });

  // Test 5: Rejection of Calibration Record missing sample_id
  await assert('POST /api/calibration/record rejects missing sample_id with HTTP 400', async () => {
    const invalidPayload = {
      timestamp_ms: 36000,
      node_id: 'NODE_01',
      raw_adc: 2450,
      filtered_adc: 2448.2,
      sensor_voltage_v: 1.972,
      calibration_phase: 'soil_moisture',
      // missing sample_id
    };

    const res = await fetch(`${BASE_URL}/calibration/record`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(invalidPayload),
    });
    if (res.status !== 400) throw new Error(`Expected HTTP 400, got ${res.status}`);
    const json = await res.json();
    if (json.success !== false || !json.details.some(d => d.includes('sample_id'))) {
      throw new Error(`Expected specific error details for sample_id: ${JSON.stringify(json)}`);
    }
  });

  // Test 6: Rejection of Invalid calibration_phase
  await assert('POST /api/calibration/record rejects unknown calibration_phase with HTTP 400', async () => {
    const invalidPayload = {
      timestamp_ms: 37000,
      node_id: 'NODE_02',
      raw_adc: 2450,
      filtered_adc: 2448.2,
      sensor_voltage_v: 1.972,
      sample_id: 'TEST_CALIB_02',
      calibration_phase: 'invalid_phase_name',
    };

    const res = await fetch(`${BASE_URL}/calibration/record`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(invalidPayload),
    });
    if (res.status !== 400) throw new Error(`Expected HTTP 400, got ${res.status}`);
    const json = await res.json();
    if (json.success !== false || !json.details.some(d => d.includes('calibration_phase'))) {
      throw new Error(`Expected specific error details for calibration_phase: ${JSON.stringify(json)}`);
    }
  });

  // Test 7: GET /api/calibration/records returns JSON array
  await assert('GET /api/calibration/records returns stored records list', async () => {
    const res = await fetch(`${BASE_URL}/calibration/records`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (!json.success || !Array.isArray(json.records) || json.count < 1) {
      throw new Error(`Expected records array: ${JSON.stringify(json)}`);
    }
  });

  // Test 8: GET /api/calibration/dataset.csv returns valid CSV
  await assert('GET /api/calibration/dataset.csv exports formatted CSV', async () => {
    const res = await fetch(`${BASE_URL}/calibration/dataset.csv`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const contentType = res.headers.get('content-type');
    if (!contentType || !contentType.includes('text/csv')) {
      throw new Error(`Expected Content-Type text/csv, got ${contentType}`);
    }
    const csvText = await res.text();
    const lines = csvText.trim().split('\n');
    if (lines.length < 2) throw new Error('Expected CSV header and at least 1 data row');
    const headerRow = lines[0];
    const expectedHeaders = ['id', 'timestamp_utc', 'node_id', 'raw_adc', 'sample_id', 'reference_vwc_m3_m3'];
    for (const h of expectedHeaders) {
      if (!headerRow.includes(h)) throw new Error(`Missing expected header: ${h}`);
    }
  });

  // Test 9: Existing GET /api/nodes and /api/nodes/NODE_01 still work properly
  await assert('GET /api/nodes and /api/nodes/NODE_01 retain full functionality', async () => {
    const res = await fetch(`${BASE_URL}/nodes`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (!json.success || !Array.isArray(json.nodes)) throw new Error('Invalid nodes array');
    
    const resNode1 = await fetch(`${BASE_URL}/nodes/NODE_01`);
    if (!resNode1.ok) throw new Error(`HTTP ${resNode1.status}`);
    const jsonNode1 = await resNode1.json();
    if (!jsonNode1.success || jsonNode1.node.node_id !== 'NODE_01') {
      throw new Error('Node 1 query failed');
    }
  });

  // Test 10: Clear Synthetic Test Records (Keeps real dataset 100% clean)
  await assert('POST /api/calibration/clear-synthetic removes test markers cleanly', async () => {
    const res = await fetch(`${BASE_URL}/calibration/clear-synthetic`, { method: 'POST' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (!json.success || typeof json.removed_count !== 'number') {
      throw new Error(`Cleanup failed: ${JSON.stringify(json)}`);
    }
  });

  console.log(`\n============================================================`);
  console.log(`Test Results: ${passed} Passed, ${failed} Failed`);
  console.log(`============================================================\n`);

  if (failed > 0) process.exit(1);
}

runTests().catch(err => {
  console.error('Fatal error during test run:', err);
  process.exit(1);
});
