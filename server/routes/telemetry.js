import express from 'express';
import { validateTelemetryPayload, validateCalibrationPayload } from '../validator.js';
import { ExternalDataManager } from '../external_data.js';

export function createTelemetryRouter(storage, config) {
  const router = express.Router();
  const timeoutMs = config.nodeOfflineTimeoutMs || 5000;
  const externalDataManager = storage.externalDataManager || new ExternalDataManager(config.externalDataConfig || {});

  /**
   * POST /api/telemetry
   * Ingestion endpoint for ESP32-C6 sensor nodes (live operational stream)
   */
  router.post('/telemetry', (req, res) => {
    const validation = validateTelemetryPayload(req.body);

    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        error: 'Validation failed on telemetry payload.',
        details: validation.errors,
        received_payload: req.body,
      });
    }

    try {
      const savedRecord = storage.saveTelemetry(validation.data);

      return res.status(201).json({
        success: true,
        message: 'Telemetry accepted and persisted successfully.',
        data: savedRecord,
      });
    } catch (err) {
      console.error(`[API Error] Failed to persist telemetry: ${err.message}`);
      return res.status(500).json({
        success: false,
        error: 'Internal server error while storing telemetry.',
        message: err.message,
      });
    }
  });

  /**
   * POST /api/calibration/record
   * Dedicated Stage 2 physical sensor calibration recording endpoint
   */
  router.post('/calibration/record', (req, res) => {
    const validation = validateCalibrationPayload(req.body);

    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        error: 'Validation failed on calibration record payload.',
        details: validation.errors,
        received_payload: req.body,
      });
    }

    try {
      const savedRecord = storage.saveCalibrationRecord(validation.data);

      return res.status(201).json({
        success: true,
        message: 'Calibration record accepted and persisted successfully.',
        data: savedRecord,
      });
    } catch (err) {
      console.error(`[API Error] Failed to persist calibration record: ${err.message}`);
      return res.status(500).json({
        success: false,
        error: 'Internal server error while storing calibration record.',
        message: err.message,
      });
    }
  });

  /**
   * GET /api/calibration/records
   * Retrieve stored calibration records in JSON format with optional query filters
   */
  router.get('/calibration/records', (req, res) => {
    try {
      const filter = {
        node_id: req.query.node_id,
        sample_id: req.query.sample_id,
        calibration_phase: req.query.calibration_phase,
        exclude_synthetic: req.query.exclude_synthetic === 'true',
      };
      const records = storage.getCalibrationRecords(filter);

      return res.status(200).json({
        success: true,
        timestamp_utc: new Date().toISOString(),
        count: records.length,
        records,
      });
    } catch (err) {
      return res.status(500).json({
        success: false,
        error: 'Failed to retrieve calibration records.',
        message: err.message,
      });
    }
  });

  /**
   * GET /api/calibration/dataset.csv
   * Export physical calibration dataset as standard RFC 4180 CSV
   */
  router.get('/calibration/dataset.csv', (req, res) => {
    try {
      const filter = {
        node_id: req.query.node_id,
        sample_id: req.query.sample_id,
        calibration_phase: req.query.calibration_phase,
        exclude_synthetic: req.query.exclude_synthetic === 'true',
      };
      const csv = storage.exportCalibrationCsv(filter);

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="soilsync_stage2_calibration_dataset.csv"');
      return res.status(200).send(csv);
    } catch (err) {
      return res.status(500).json({
        success: false,
        error: 'Failed to export calibration CSV dataset.',
        message: err.message,
      });
    }
  });

  /**
   * POST /api/calibration/clear-synthetic
   * Helper endpoint to wipe synthetic test calibration markers
   */
  router.post('/calibration/clear-synthetic', (req, res) => {
    try {
      const result = storage.clearSyntheticTestCalibrationRecords();
      return res.status(200).json({
        success: true,
        message: 'Synthetic test calibration records cleared.',
        ...result,
      });
    } catch (err) {
      return res.status(500).json({
        success: false,
        error: 'Failed to clear synthetic test records.',
        message: err.message,
      });
    }
  });

  /**
   * GET /api/nodes
   * List all registered/tracked nodes with online status and latest telemetry
   */
  router.get('/nodes', (req, res) => {
    try {
      const nodes = storage.getAllNodes(timeoutMs);
      return res.status(200).json({
        success: true,
        timestamp_utc: new Date().toISOString(),
        timeout_ms: timeoutMs,
        count: nodes.length,
        nodes,
      });
    } catch (err) {
      return res.status(500).json({
        success: false,
        error: 'Failed to retrieve nodes.',
        message: err.message,
      });
    }
  });

  /**
   * GET /api/nodes/:node_id
   * Get metadata and latest telemetry reading for a specific node
   */
  router.get('/nodes/:node_id', (req, res) => {
    try {
      const { node_id } = req.params;
      const node = storage.getNode(node_id, timeoutMs);

      if (!node) {
        return res.status(404).json({
          success: false,
          error: `Node "${node_id}" was not found in the telemetry registry.`,
        });
      }

      return res.status(200).json({
        success: true,
        timestamp_utc: new Date().toISOString(),
        node,
      });
    } catch (err) {
      return res.status(500).json({
        success: false,
        error: `Failed to retrieve node ${req.params.node_id}.`,
        message: err.message,
      });
    }
  });

  /**
   * GET /api/nodes/:node_id/history
   * Retrieve time-series history of readings for a specific node
   */
  router.get('/nodes/:node_id/history', (req, res) => {
    try {
      const { node_id } = req.params;
      const limit = parseInt(req.query.limit, 10) || 50;

      const node = storage.getNode(node_id, timeoutMs);
      if (!node) {
        return res.status(404).json({
          success: false,
          error: `Node "${node_id}" was not found in the telemetry registry.`,
        });
      }

      const history = storage.getNodeHistory(node_id, limit);

      return res.status(200).json({
        success: true,
        node_id: node.node_id,
        status: node.status,
        is_online: node.is_online,
        count: history.length,
        limit_requested: limit,
        history,
      });
    } catch (err) {
      return res.status(500).json({
        success: false,
        error: `Failed to retrieve history for node ${req.params.node_id}.`,
        message: err.message,
      });
    }
  });

  /**
   * GET /api/health
   * Health-check and gateway status endpoint
   */
  router.get('/health', (req, res) => {
    const stats = storage.getStats(timeoutMs);

    return res.status(200).json({
      status: 'ok',
      service: 'SoilSync IoT Telemetry Ingestion Gateway',
      version: '1.0.0',
      uptime_seconds: Math.floor(process.uptime()),
      timestamp_utc: new Date().toISOString(),
      node_timeout_ms: timeoutMs,
      stats,
    });
  });

  /**
   * GET /api/drift/status
   * Live drift detection status and peer discrepancy overview
   */
  router.get('/drift/status', (req, res) => {
    try {
      const status = storage.getDriftStatus(timeoutMs);
      return res.status(200).json(status);
    } catch (err) {
      return res.status(500).json({
        success: false,
        error: 'Failed to retrieve drift detection status.',
        message: err.message,
      });
    }
  });

  /**
   * GET /api/drift/config
   * Current drift detection & self-calibration configuration parameters
   */
  router.get('/drift/config', (req, res) => {
    try {
      return res.status(200).json({
        success: true,
        config: storage.driftEngine.getConfig(),
      });
    } catch (err) {
      return res.status(500).json({
        success: false,
        error: 'Failed to retrieve drift configuration.',
        message: err.message,
      });
    }
  });

  /**
   * POST /api/drift/config
   * Update drift detection thresholds at runtime
   */
  router.post('/drift/config', (req, res) => {
    try {
      storage.driftEngine.updateConfig(req.body);
      return res.status(200).json({
        success: true,
        message: 'Drift engine configuration updated successfully.',
        config: storage.driftEngine.getConfig(),
      });
    } catch (err) {
      return res.status(500).json({
        success: false,
        error: 'Failed to update drift configuration.',
        message: err.message,
      });
    }
  });

  /**
   * POST /api/drift/recalibrate
   * Trigger software recalibration on live online nodes (uses peer median or NASA area reference for 2-node ties)
   */
  router.post('/drift/recalibrate', async (req, res) => {
    try {
      // Ensure NASA area context is cached if available so 2-node ties use real regional reference
      if (!externalDataManager.weatherCache) {
        await externalDataManager.fetchNasaPowerWeather(false).catch(() => null);
      }
      const targetNodeId = req.body?.node_id || null;
      const result = storage.recalibrateLiveNodes(targetNodeId, timeoutMs);
      return res.status(200).json({
        success: true,
        ...result,
      });
    } catch (err) {
      return res.status(500).json({
        success: false,
        error: 'Failed to recalibrate live nodes.',
        message: err.message,
      });
    }
  });

  /**
   * POST /api/drift/recalibrate/reset
   * Clear operator-triggered offsets and return to baseline evaluation
   */
  router.post('/drift/recalibrate/reset', (req, res) => {
    try {
      const targetNodeId = req.body?.node_id || null;
      const result = storage.resetManualRecalibration(targetNodeId, timeoutMs);
      return res.status(200).json({
        success: true,
        ...result,
      });
    } catch (err) {
      return res.status(500).json({
        success: false,
        error: 'Failed to reset recalibration.',
        message: err.message,
      });
    }
  });

  /**
   * POST /api/external/location
   * Set active coordinates (e.g., neighborhood in Pune) and fetch live NASA POWER & Satellite Soil Wetness
   */
  router.post('/external/location', async (req, res) => {
    try {
      const { latitude, longitude, label } = req.body || {};
      const context = await externalDataManager.setLocation(latitude, longitude, label);
      return res.status(200).json({
        success: true,
        timestamp_utc: new Date().toISOString(),
        data: context,
      });
    } catch (err) {
      return res.status(400).json({
        success: false,
        error: 'Failed to update NASA location.',
        message: err.message,
      });
    }
  });

  /**
   * GET /api/external/context
   * Real-time external environmental context (NASA POWER Weather + Soil Wetness + SMAP status)
   */
  router.get('/external/context', async (req, res) => {
    try {
      const { lat, lon, label } = req.query;
      if (lat !== undefined && lon !== undefined) {
        const context = await externalDataManager.setLocation(Number(lat), Number(lon), typeof label === 'string' ? label : null);
        return res.status(200).json({
          success: true,
          timestamp_utc: new Date().toISOString(),
          data: context,
        });
      }
      const forceRefresh = req.query.refresh === 'true';
      if (forceRefresh) {
        await externalDataManager.fetchNasaPowerWeather(true);
        await externalDataManager.checkSmapAvailability();
      }
      const context = await externalDataManager.getCombinedContext();
      return res.status(200).json({
        success: true,
        timestamp_utc: new Date().toISOString(),
        data: context,
      });
    } catch (err) {
      return res.status(500).json({
        success: false,
        error: 'Failed to retrieve external environmental context.',
        message: err.message,
      });
    }
  });

  /**
   * GET /api/external/weather
   * Direct access to live NASA POWER weather data
   */
  router.get('/external/weather', async (req, res) => {
    try {
      const forceRefresh = req.query.refresh === 'true';
      const weather = await externalDataManager.fetchNasaPowerWeather(forceRefresh);
      return res.status(200).json({
        success: true,
        timestamp_utc: new Date().toISOString(),
        weather,
      });
    } catch (err) {
      return res.status(500).json({
        success: false,
        error: 'Failed to retrieve NASA POWER weather data.',
        message: err.message,
      });
    }
  });

  /**
   * GET /api/drift/history
   * Retrieve calibration offset history (Step 6 audit trail)
   */
  router.get('/drift/history', (req, res) => {
    try {
      const limit = parseInt(req.query.limit, 10) || 50;
      return res.status(200).json({
        success: true,
        offset_history: storage.driftEngine.getOffsetHistory(limit),
      });
    } catch (err) {
      return res.status(500).json({
        success: false,
        error: 'Failed to retrieve calibration history.',
        message: err.message,
      });
    }
  });

  /**
   * POST /api/external/smap
   * Ingest NASA SMAP L4 (SPL4SMGP_008) soil moisture points for outdoor correlation check
   */
  router.post('/external/smap', (req, res) => {
    try {
      const points = Array.isArray(req.body) ? req.body : req.body?.series;
      const result = externalDataManager.ingestSmapSeries(points || []);
      return res.status(201).json({
        success: true,
        message: 'NASA SMAP L4 reference series stored separately from sensor telemetry.',
        ...result,
      });
    } catch (err) {
      return res.status(400).json({
        success: false,
        error: 'Failed to ingest SMAP reference series.',
        message: err.message,
      });
    }
  });

  /**
   * GET /api/external/smap
   * NASA SMAP L4 collection status and data access verification
   */
  router.get('/external/smap', async (req, res) => {
    try {
      const smap = await externalDataManager.checkSmapAvailability();
      return res.status(200).json({
        success: true,
        timestamp_utc: new Date().toISOString(),
        smap,
      });
    } catch (err) {
      return res.status(500).json({
        success: false,
        error: 'Failed to retrieve NASA SMAP metadata.',
        message: err.message,
      });
    }
  });

  return router;
}
