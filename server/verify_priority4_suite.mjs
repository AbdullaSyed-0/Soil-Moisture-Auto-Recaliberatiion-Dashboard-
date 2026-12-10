/**
 * SoilSync Priority 4 Targeted Verification Suite
 * Tests the 8 critical behavior conditions:
 * 1. Physical telemetry schema and ingestion compatibility
 * 2. External NASA POWER data parsing & unit handling
 * 3. Safe fallback when external data is unavailable
 * 4. Normal readings (delta < 0.05) trigger NO unjustified corrections
 * 5. Large persistent discrepancies trigger appropriate warnings
 * 6. Two-node disagreements do NOT arbitrarily identify a faulty sensor (marked ambiguous)
 * 7. Repeated processing does NOT apply double correction
 * 8. End-to-end drift engine consistency
 */

import assert from 'assert';
import { DriftEngine } from './drift_engine.js';
import { ExternalDataManager } from './external_data.js';

let passed = 0;
let failed = 0;

function runTest(name, fn) {
  try {
    fn();
    console.log(`  ✓ PASS: ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ✗ FAIL: ${name} -> ${err.message}`);
    failed++;
  }
}

async function runAsyncTest(name, fn) {
  try {
    await fn();
    console.log(`  ✓ PASS: ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ✗ FAIL: ${name} -> ${err.message}`);
    failed++;
  }
}

console.log('====================================================');
console.log('🧪 SoilSync Priority 4 Fast Verification Suite');
console.log('====================================================\n');

// 1. Physical telemetry schema compatibility
runTest('1. Physical ESP32 telemetry parsing & voltage-to-VWC conversion', () => {
  const engine = new DriftEngine();
  const vwcAir = engine.voltageToVwc(2.80, 3500);
  const vwcWet = engine.voltageToVwc(1.10, 1400);
  assert(vwcAir <= 0.05, `Air VWC should be dry (<0.05), got ${vwcAir}`);
  assert(vwcWet >= 0.40, `Wet VWC should be saturated (>=0.40), got ${vwcWet}`);
});

// 2. External NASA POWER data parsing and unit handling
await runAsyncTest('2. NASA POWER weather data retrieval & unit handling', async () => {
  const mgr = new ExternalDataManager({ timeoutMs: 10000 });
  const weather = await mgr.fetchNasaPowerWeather(false);
  assert(weather.source.includes('NASA POWER'), 'Source must indicate NASA POWER');
  assert(weather.temperature_c !== null && !isNaN(weather.temperature_c), 'Temperature must be valid');
  assert(weather.precipitation_mm_day !== null && !isNaN(weather.precipitation_mm_day), 'Precipitation must be valid');
  assert.strictEqual(weather.units.temperature, '°C');
  assert.strictEqual(weather.units.precipitation, 'mm/day');
});

// 3. Missing/unavailable external data handled safely
runTest('3. Missing or unavailable external data handled without crash or corrupted telemetry', () => {
  const engine = new DriftEngine();
  const res = engine.evaluateNode('NODE_01', {
    raw_adc: 2100,
    sensor_voltage_v: 1.70,
    timestamp_ms: 10000
  }, {}, {}, null); // envContext = null
  assert(res.initial_moisture_vwc > 0, 'Must produce initial VWC');
  assert.strictEqual(res.environmental_context_available, false);
  assert.strictEqual(res.drift_status, 'normal');
});

// 4. Normal readings do not automatically trigger unjustified corrections
runTest('4. Normal readings (discrepancy < 0.05) do not trigger corrections', () => {
  const engine = new DriftEngine({ discrepancyThreshold: 0.05 });
  const allNodes = {
    'NODE_02': {
      last_seen_utc: new Date().toISOString(),
      latest_telemetry: { sensor_voltage_v: 1.71, raw_adc: 2110 }
    },
    'NODE_03': {
      last_seen_utc: new Date().toISOString(),
      latest_telemetry: { sensor_voltage_v: 1.69, raw_adc: 2090 }
    }
  };
  const res = engine.evaluateNode('NODE_01', {
    sensor_voltage_v: 1.70,
    raw_adc: 2100,
    timestamp_ms: 20000
  }, allNodes, {}, null);

  assert(Math.abs(res.delta_peer) < 0.02, `Discrepancy should be small, got ${res.delta_peer}`);
  assert.strictEqual(res.drift_status, 'normal');
  assert.strictEqual(res.manual_review_flag, false);
  assert.strictEqual(res.corrected_moisture_vwc, res.initial_moisture_vwc, 'Corrected should match initial for normal readings');
});

// 5. Large persistent discrepancies trigger appropriate warnings
runTest('5. Large persistent discrepancies trigger suspected_drift / warning', () => {
  const engine = new DriftEngine({ discrepancyThreshold: 0.05, persistenceSamples: 3 });
  const allNodes = {
    'NODE_02': {
      last_seen_utc: new Date().toISOString(),
      latest_telemetry: { sensor_voltage_v: 1.20, raw_adc: 1500 } // wetter
    },
    'NODE_03': {
      last_seen_utc: new Date().toISOString(),
      latest_telemetry: { sensor_voltage_v: 1.22, raw_adc: 1520 } // wetter
    }
  };

  // Feed 3 consecutive discordant readings for NODE_01 (dry ~2.4V)
  let lastRes = null;
  for (let i = 0; i < 3; i++) {
    lastRes = engine.evaluateNode('NODE_01', {
      sensor_voltage_v: 2.40,
      raw_adc: 3000,
      timestamp_ms: 30000 + (i * 2000)
    }, allNodes, {}, null);
  }

  assert(Math.abs(lastRes.delta_peer) >= 0.05, `Discrepancy should exceed 0.05, got ${lastRes.delta_peer}`);
  assert.strictEqual(lastRes.is_persistent, true, 'Discrepancy must be flagged persistent after 3 samples');
  assert(lastRes.drift_status === 'suspected_drift' || lastRes.drift_status === 'manual_review', 'Must flag drift warning');
});

// 6. Two-node disagreements do not automatically identify a faulty sensor
runTest('6. Two-node disagreements marked ambiguous without arbitrary correction', () => {
  const engine = new DriftEngine({ discrepancyThreshold: 0.05, persistenceSamples: 2 });
  // Exactly 2 nodes in network
  const allNodes = {
    'NODE_02': {
      last_seen_utc: new Date().toISOString(),
      latest_telemetry: { sensor_voltage_v: 0.77, raw_adc: 690 } // ~0.45 VWC
    }
  };

  // Node 1 reads ~1.72V (~0.295 VWC) -> discrepancy ~0.155 m³/m³
  let res = null;
  for (let i = 0; i < 4; i++) {
    res = engine.evaluateNode('NODE_01', {
      sensor_voltage_v: 1.72,
      raw_adc: 2100,
      timestamp_ms: 40000 + (i * 2000)
    }, allNodes, {}, null);
  }

  assert.strictEqual(res.is_ambiguous, true, '2-node setup must be flagged ambiguous');
  assert.strictEqual(res.peer_method, 'ambiguous_pair');
  assert.strictEqual(res.manual_review_flag, true, 'Persistent 2-node disagreement must require manual review');
  assert.strictEqual(res.corrected_moisture_vwc, res.initial_moisture_vwc, 'Must NOT arbitrarily correct when ambiguous');
});

// 7. Repeated processing does not apply the same correction twice
runTest('7. Repeated processing does not apply double correction (drift correction idempotent)', () => {
  const engine = new DriftEngine({ discrepancyThreshold: 0.05, persistenceSamples: 2, correctionGain: 0.85 });
  const allNodes = {
    'NODE_02': {
      last_seen_utc: new Date().toISOString(),
      latest_telemetry: { sensor_voltage_v: 1.70, raw_adc: 2100 } // VWC ~0.30
    },
    'NODE_03': {
      last_seen_utc: new Date().toISOString(),
      latest_telemetry: { sensor_voltage_v: 1.72, raw_adc: 2120 } // VWC ~0.30
    }
  };

  const payload = { sensor_voltage_v: 1.30, raw_adc: 1600, timestamp_ms: 50000 };
  
  // First evaluation
  const res1 = engine.evaluateNode('NODE_01', payload, allNodes, {}, null);
  // Second evaluation with identical reading
  const res2 = engine.evaluateNode('NODE_01', payload, allNodes, {}, null);

  assert.strictEqual(res1.initial_moisture_vwc, res2.initial_moisture_vwc, 'Initial VWC must remain strictly invariant');
  assert.strictEqual(res1.corrected_moisture_vwc, res2.corrected_moisture_vwc, 'Corrected VWC must remain stable, not compounded');
});

// 8. NASA SMAP catalog query & credential honesty check
await runAsyncTest('8. NASA SMAP metadata checked without faking credentials', async () => {
  const mgr = new ExternalDataManager({ timeoutMs: 10000 });
  const smap = await mgr.checkSmapAvailability();
  assert.strictEqual(smap.product, 'SPL4SMGP_008');
  assert(smap.collection_status === 'online_catalog_active' || smap.collection_status === 'unreachable');
  assert(smap.granule_direct_download.includes('Earthdata'), 'Must honestly report authentication requirement');
});

console.log('\n====================================================');
console.log(`Results: ${passed} PASSED, ${failed} FAILED`);
console.log('====================================================');

if (failed > 0) {
  process.exit(1);
}

