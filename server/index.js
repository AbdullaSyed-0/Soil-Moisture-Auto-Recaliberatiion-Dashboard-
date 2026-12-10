import express from 'express';
import cors from 'cors';
import os from 'os';
import { TelemetryStorage } from './storage.js';
import { createTelemetryRouter } from './routes/telemetry.js';
import { ExternalDataManager } from './external_data.js';

// Configuration
const PORT = parseInt(process.env.PORT || '5000', 10);
const HOST = '0.0.0.0';
const NODE_TIMEOUT_MS = parseInt(process.env.NODE_TIMEOUT_MS || '5000', 10);

const app = express();

// Initialize External Environmental Data Manager (NASA POWER & SMAP)
const externalDataManager = new ExternalDataManager();

// Initialize Local Storage with External Data Manager
const storage = new TelemetryStorage({
  externalDataManager,
  driftConfig: { maxFreshnessMs: NODE_TIMEOUT_MS },
});

// Middleware
app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'Accept'],
}));

app.use(express.json({ limit: '1mb' }));

// Logging Middleware
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    if (req.path.startsWith('/api')) {
      console.log(`[HTTP] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${duration}ms)`);
    }
  });
  next();
});

// Mount Routes
const telemetryRouter = createTelemetryRouter(storage, {
  nodeOfflineTimeoutMs: NODE_TIMEOUT_MS,
});

app.use('/api', telemetryRouter);

// Fallback Root Route
app.get('/', (req, res) => {
  res.json({
    service: 'SoilSync IoT Ingestion Server',
    status: 'online',
    documentation: {
      post_telemetry: 'POST /api/telemetry',
      get_all_nodes: 'GET /api/nodes',
      get_node: 'GET /api/nodes/:node_id',
      get_history: 'GET /api/nodes/:node_id/history',
      get_health: 'GET /api/health',
    },
  });
});

// Helper to get local network IP addresses
function getNetworkIps() {
  const interfaces = os.networkInterfaces();
  const addresses = [];
  for (const name of Object.keys(interfaces)) {
    for (const net of interfaces[name] || []) {
      // Skip internal (127.0.0.1) and non-IPv4 addresses
      if (net.family === 'IPv4' && !net.internal) {
        addresses.push({ interface: name, address: net.address });
      }
    }
  }
  return addresses;
}

// Start Server
app.listen(PORT, HOST, () => {
  const ips = getNetworkIps();

  console.log('\n============================================================');
  console.log('🌱 SoilSync ESP32 Telemetry Ingestion Gateway');
  console.log('   Soil-to-Sensor Drift Self-Calibrating Mesh Network');
  console.log('============================================================');
  console.log(`Server bound to host: ${HOST}:${PORT}`);
  console.log(`Node offline timeout: ${NODE_TIMEOUT_MS / 1000}s\n`);

  console.log('📍 Access URLs:');
  console.log(`   Localhost:  http://localhost:${PORT}`);
  console.log(`   Health API: http://localhost:${PORT}/api/health\n`);

  console.log('📡 Network IP Addresses (for ESP32 on Mobile Hotspot / Wi-Fi):');
  if (ips.length > 0) {
    ips.forEach(net => {
      console.log(`   [${net.interface}] -> http://${net.address}:${PORT}/api/telemetry`);
    });
  } else {
    console.log('   (No external network interfaces detected. Check Wi-Fi connection.)');
  }

  console.log('\n📋 Telemetry Endpoints:');
  console.log(`   POST http://<LAPTOP_IP>:${PORT}/api/telemetry`);
  console.log(`   GET  http://<LAPTOP_IP>:${PORT}/api/nodes`);
  console.log(`   GET  http://<LAPTOP_IP>:${PORT}/api/nodes/NODE_01`);
  console.log(`   GET  http://<LAPTOP_IP>:${PORT}/api/nodes/NODE_01/history`);
  console.log('============================================================\n');
});
