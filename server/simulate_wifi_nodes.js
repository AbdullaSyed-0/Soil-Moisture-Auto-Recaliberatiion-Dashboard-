/**
 * SoilSync Live Sensor Telemetry Stream Simulator
 * ===============================================
 * Continuously posts realistic physical telemetry packets to:
 *   POST http://localhost:5000/api/telemetry
 * for NODE_01, NODE_02, and NODE_03.
 * 
 * Usage:
 *   node server/simulate_wifi_nodes.js
 */

const GATEWAY_URL = 'http://localhost:5000/api/telemetry';

const NODES = [
  { id: 'NODE_01', baseAdc: 2650, baseV: 2.13, noise: 25 },
  { id: 'NODE_02', baseAdc: 2480, baseV: 1.99, noise: 30 },
  { id: 'NODE_03', baseAdc: 2820, baseV: 2.27, noise: 40 },
];

let tick = 0;

async function sendNodeTelemetry(node) {
  tick++;
  // Add realistic diurnal drift & sensor noise
  const drift = Math.sin(tick / 20) * 80;
  const randNoise = (Math.random() - 0.5) * node.noise;
  const rawAdc = Math.min(4095, Math.max(0, Math.round(node.baseAdc + drift + randNoise)));
  const filteredAdc = Math.round((rawAdc * 0.2 + (node.baseAdc + drift) * 0.8) * 10) / 10;
  const sensorVoltage = Math.round(((filteredAdc / 4095) * 3.3) * 1000) / 1000;

  const payload = {
    node_id: node.id,
    timestamp_ms: Date.now(),
    raw_adc: rawAdc,
    filtered_adc: filteredAdc,
    sensor_voltage_v: sensorVoltage,
  };

  try {
    const res = await fetch(GATEWAY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      console.log(`[${new Date().toLocaleTimeString()}] ✅ ${node.id} -> Raw ADC: ${rawAdc} | Voltage: ${sensorVoltage}V`);
    } else {
      console.error(`[${new Date().toLocaleTimeString()}] ❌ ${node.id} -> HTTP ${res.status}`);
    }
  } catch (err) {
    console.error(`[${new Date().toLocaleTimeString()}] ⚠️ Could not reach gateway: ${err.message}`);
  }
}

console.log('====================================================');
console.log('🌱 SoilSync Sensor Stream Simulation Started');
console.log(`   Posting every 2s to ${GATEWAY_URL}`);
console.log('   Simulating: NODE_01, NODE_02, NODE_03');
console.log('   Press Ctrl+C to stop.');
console.log('====================================================\n');

// Loop every 2 seconds
setInterval(() => {
  for (const node of NODES) {
    sendNodeTelemetry(node);
  }
}, 2000);

