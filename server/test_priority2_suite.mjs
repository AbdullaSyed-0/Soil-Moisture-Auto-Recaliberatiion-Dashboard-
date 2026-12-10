async function runSuite() {
  console.log('====================================================');
  console.log('🧪 Priority 2: Backend Multi-Node Verification Suite');
  console.log('====================================================\n');

  let passCount = 0;
  let failCount = 0;

  async function test(name, fn) {
    try {
      await fn();
      console.log(`[PASS] ${name}`);
      passCount++;
    } catch (err) {
      console.error(`[FAIL] ${name} -> Error: ${err.message}`);
      failCount++;
    }
  }

  const BASE_URL = 'http://localhost:5000/api';

  // 1. Health Endpoint
  await test('1. GET /api/health returns HTTP 200 and stats', async () => {
    const res = await fetch(`${BASE_URL}/health`);
    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    const json = await res.json();
    if (json.status !== 'ok' || !json.stats) throw new Error('Invalid health payload structure');
  });

  // 2. GET /api/nodes
  await test('2. GET /api/nodes returns array containing active nodes', async () => {
    const res = await fetch(`${BASE_URL}/nodes`);
    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    const json = await res.json();
    if (!json.success || !Array.isArray(json.nodes)) throw new Error('Invalid nodes payload');
    const node1 = json.nodes.find(n => n.node_id === 'NODE_01');
    const node2 = json.nodes.find(n => n.node_id === 'NODE_02');
    if (!node1 || !node2) throw new Error('Both NODE_01 and NODE_02 must exist in /api/nodes');
    if (!node1.is_online || !node2.is_online) {
      console.warn(`      Note: node1.is_online=${node1.is_online}, node2.is_online=${node2.is_online}`);
    }
  });

  // 3. GET /api/nodes/:node_id for NODE_01
  await test('3. GET /api/nodes/NODE_01 returns individual node status & telemetry', async () => {
    const res = await fetch(`${BASE_URL}/nodes/NODE_01`);
    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    const json = await res.json();
    if (!json.success || json.node.node_id !== 'NODE_01' || !json.node.latest_telemetry) {
      throw new Error('NODE_01 missing or has no telemetry');
    }
  });

  // 4. GET /api/nodes/:node_id for NODE_02
  await test('4. GET /api/nodes/NODE_02 returns individual node status & telemetry', async () => {
    const res = await fetch(`${BASE_URL}/nodes/NODE_02`);
    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    const json = await res.json();
    if (!json.success || json.node.node_id !== 'NODE_02' || !json.node.latest_telemetry) {
      throw new Error('NODE_02 missing or has no telemetry');
    }
  });

  // 5. Case insensitivity for GET /api/nodes/:node_id
  await test('5. GET /api/nodes/node_01 (lowercase) successfully returns NODE_01', async () => {
    const res = await fetch(`${BASE_URL}/nodes/node_01`);
    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    const json = await res.json();
    if (json.node.node_id !== 'NODE_01') throw new Error(`Expected NODE_01, got ${json.node.node_id}`);
  });

  // 6. Non-existent node 404
  await test('6. GET /api/nodes/NON_EXISTENT_NODE returns 404', async () => {
    const res = await fetch(`${BASE_URL}/nodes/NON_EXISTENT_NODE`);
    if (res.status !== 404) throw new Error(`Expected 404, got ${res.status}`);
  });

  // 7. GET /api/nodes/:node_id/history
  await test('7. GET /api/nodes/NODE_01/history returns time-series array', async () => {
    const res = await fetch(`${BASE_URL}/nodes/NODE_01/history?limit=10`);
    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    const json = await res.json();
    if (!json.success || !Array.isArray(json.history) || json.history.length === 0) {
      throw new Error('History should be a non-empty array');
    }
  });

  // 8. POST /api/telemetry with valid payload
  await test('8. POST /api/telemetry handles single node ingestion', async () => {
    const payload = {
      node_id: 'NODE_01',
      timestamp_ms: Date.now(),
      raw_adc: 2200,
      filtered_adc: 2195.0,
      sensor_voltage_v: 1.768,
    };
    const res = await fetch(`${BASE_URL}/telemetry`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}`);
    const json = await res.json();
    if (!json.success || json.data.node_id !== 'NODE_01') throw new Error('Data validation failed');
  });

  // 9. Error handling: missing required field
  await test('9. POST /api/telemetry rejects payload missing raw_adc with 400', async () => {
    const payload = {
      node_id: 'NODE_01',
      timestamp_ms: Date.now(),
      filtered_adc: 2195.0,
      sensor_voltage_v: 1.768,
    };
    const res = await fetch(`${BASE_URL}/telemetry`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
    const json = await res.json();
    if (json.success !== false || !json.details) throw new Error('Expected validation errors in response');
  });

  // 10. Error handling: out of bounds ADC
  await test('10. POST /api/telemetry rejects out-of-range ADC (>4095) with 400', async () => {
    const payload = {
      node_id: 'NODE_01',
      timestamp_ms: Date.now(),
      raw_adc: 9999,
      filtered_adc: 2195.0,
      sensor_voltage_v: 1.768,
    };
    const res = await fetch(`${BASE_URL}/telemetry`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
  });

  // 11. CORS headers check
  await test('11. OPTIONS /api/telemetry returns permissive CORS headers', async () => {
    const res = await fetch(`${BASE_URL}/telemetry`, {
      method: 'OPTIONS',
      headers: { 'Origin': 'http://localhost:5173', 'Access-Control-Request-Method': 'POST' },
    });
    const allowOrigin = res.headers.get('access-control-allow-origin');
    if (allowOrigin !== '*' && allowOrigin !== 'http://localhost:5173') {
      throw new Error(`Unexpected Access-Control-Allow-Origin: ${allowOrigin}`);
    }
  });

  // 12. Simultaneous multi-node telemetry ingestion (Node 1 and Node 2 at same instant)
  await test('12. Simultaneous POST /api/telemetry for NODE_01 and NODE_02', async () => {
    const p1 = {
      node_id: 'NODE_01',
      timestamp_ms: Date.now(),
      raw_adc: 2210,
      filtered_adc: 2205.0,
      sensor_voltage_v: 1.776,
    };
    const p2 = {
      node_id: 'NODE_02',
      timestamp_ms: Date.now(),
      raw_adc: 1150,
      filtered_adc: 960.0,
      sensor_voltage_v: 0.773,
    };

    const [r1, r2] = await Promise.all([
      fetch(`${BASE_URL}/telemetry`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(p1),
      }),
      fetch(`${BASE_URL}/telemetry`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(p2),
      }),
    ]);

    if (r1.status !== 201 || r2.status !== 201) {
      throw new Error(`Simultaneous POST failed: r1=${r1.status}, r2=${r2.status}`);
    }

    const j1 = await r1.json();
    const j2 = await r2.json();

    if (j1.data.node_id !== 'NODE_01' || j2.data.node_id !== 'NODE_02') {
      throw new Error('Node IDs corrupted during simultaneous post');
    }
  });

  console.log('\n====================================================');
  console.log(`Results: ${passCount} Passed, ${failCount} Failed`);
  console.log('====================================================');
}

runSuite().catch(console.error);

