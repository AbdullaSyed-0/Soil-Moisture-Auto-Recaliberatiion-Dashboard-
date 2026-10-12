import express from 'express';
import { validateTelemetryPayload, validateCalibrationPayload } from '../validator.js';

export function createTelemetryRouter(storage, config) {
  const router = express.Router();
  const timeoutMs = config.nodeOfflineTimeoutMs || 30000;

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

  return router;
}
