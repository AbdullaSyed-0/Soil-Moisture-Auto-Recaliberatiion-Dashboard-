import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { DriftEngine } from './drift_engine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'telemetry_db.json');
const CALIBRATION_DB_FILE = path.join(DATA_DIR, 'calibration_db.json');

// Default known node identifiers in the 3-node physical mesh
const DEFAULT_KNOWN_NODES = ['NODE_01', 'NODE_02', 'NODE_03'];

export class TelemetryStorage {
  constructor(options = {}) {
    this.dataDir = options.dataDir || DATA_DIR;
    this.dbFile = options.dbFile || DB_FILE;
    this.calibrationDbFile = options.calibrationDbFile || CALIBRATION_DB_FILE;
    this.maxHistoryPerNode = options.maxHistoryPerNode || 1000;
    this._isWritingDb = false;
    
    // Evidence-based drift detection & self-calibration engine
    this.driftEngine = new DriftEngine(options.driftConfig || {});
    this.externalDataManager = options.externalDataManager || null;

    // In-memory data store for live telemetry
    this.nodes = {}; // { [node_id]: { node_id, first_seen_utc, last_seen_utc, total_readings, latest_telemetry } }
    this.history = {}; // { [node_id]: Array<TelemetryRecord> }

    // In-memory data store for Stage 2 physical calibration records
    this.calibrationRecords = [];

    this._initStore();
  }

  _initStore() {
    // 1. Ensure data directory exists
    if (!fs.existsSync(this.dataDir)) {
      fs.mkdirSync(this.dataDir, { recursive: true });
    }

    // 2. Pre-seed known nodes structure for live telemetry
    DEFAULT_KNOWN_NODES.forEach((nodeId) => {
      this.nodes[nodeId] = {
        node_id: nodeId,
        first_seen_utc: null,
        last_seen_utc: null,
        total_readings: 0,
        latest_telemetry: null,
      };
      this.history[nodeId] = [];
    });

    // 3. Load live telemetry from disk if database file exists
    if (fs.existsSync(this.dbFile)) {
      try {
        const raw = fs.readFileSync(this.dbFile, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          if (parsed.nodes) {
            this.nodes = { ...this.nodes, ...parsed.nodes };
          }
          if (parsed.history) {
            for (const [nid, list] of Object.entries(parsed.history)) {
              this.history[nid] = Array.isArray(list) ? list.slice(-this.maxHistoryPerNode) : [];
            }
          }
          console.log(`[Storage] Loaded persistent live telemetry database from ${this.dbFile}`);
        }
      } catch (err) {
        console.warn(`[Storage] Could not parse existing telemetry DB (${err.message}). Starting with fresh store.`);
      }
    } else {
      this._persistToDisk();
      console.log(`[Storage] Initialized new persistent store at ${this.dbFile}`);
    }

    // 4. Load calibration records from disk if calibration database exists
    if (fs.existsSync(this.calibrationDbFile)) {
      try {
        const rawCalib = fs.readFileSync(this.calibrationDbFile, 'utf8');
        const parsedCalib = JSON.parse(rawCalib);
        if (Array.isArray(parsedCalib)) {
          this.calibrationRecords = parsedCalib;
        } else if (parsedCalib && Array.isArray(parsedCalib.records)) {
          this.calibrationRecords = parsedCalib.records;
        }
        console.log(`[Storage] Loaded ${this.calibrationRecords.length} calibration records from ${this.calibrationDbFile}`);
      } catch (err) {
        console.warn(`[Storage] Could not parse calibration DB (${err.message}). Starting with empty calibration store.`);
      }
    } else {
      this._persistCalibrationToDisk();
      console.log(`[Storage] Initialized new calibration store at ${this.calibrationDbFile}`);
    }
  }

  _persistToDisk() {
    if (this._persistTimer || this._isWritingDb) {
      return; // Throttled async flush every 5s so live telemetry ingestion & reads stay non-blocking
    }
    this._persistTimer = setTimeout(async () => {
      this._persistTimer = null;
      this._isWritingDb = true;
      try {
        const dataToSave = {
          version: '1.0.0',
          last_persisted_utc: new Date().toISOString(),
          nodes: this.nodes,
          history: this.history,
        };
        const tempFile = `${this.dbFile}.${process.pid}.tmp`;
        // Compact JSON (no pretty-print) + async write keeps event loop responsive
        await fs.promises.writeFile(tempFile, JSON.stringify(dataToSave), 'utf8');
        try {
          await fs.promises.rename(tempFile, this.dbFile);
        } catch (renameErr) {
          await fs.promises.copyFile(tempFile, this.dbFile);
          try { await fs.promises.unlink(tempFile); } catch (_) {}
        }
      } catch (err) {
        console.error(`[Storage] Error persisting telemetry to disk: ${err.message}`);
      } finally {
        this._isWritingDb = false;
      }
    }, 5000);
  }

  _persistCalibrationToDisk() {
    if (this._persistCalibTimer) {
      return;
    }
    this._persistCalibTimer = setTimeout(() => {
      this._persistCalibTimer = null;
      try {
        const dataToSave = {
          version: '1.0.0',
          last_persisted_utc: new Date().toISOString(),
          total_records: this.calibrationRecords.length,
          records: this.calibrationRecords,
        };
        const tempFile = `${this.calibrationDbFile}.${process.pid}.tmp`;
        fs.writeFileSync(tempFile, JSON.stringify(dataToSave, null, 2), 'utf8');
        try {
          fs.renameSync(tempFile, this.calibrationDbFile);
        } catch (renameErr) {
          fs.copyFileSync(tempFile, this.calibrationDbFile);
          try { fs.unlinkSync(tempFile); } catch (_) {}
        }
      } catch (err) {
        console.error(`[Storage] Error persisting calibration to disk: ${err.message}`);
      }
    }, 100);
  }

  /**
   * Save an incoming validated telemetry record
   */
  saveTelemetry(validatedData) {
    const receivedAt = new Date().toISOString();
    const nodeId = validatedData.node_id;

    const record = {
      id: `${nodeId}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      received_at: receivedAt,
      timestamp_ms: validatedData.timestamp_ms,
      node_id: nodeId,
      raw_adc: validatedData.raw_adc,
      filtered_adc: validatedData.filtered_adc,
      sensor_voltage_v: validatedData.sensor_voltage_v,
    };

    // Include optional calibration & spatial metadata if present on standard stream
    if (validatedData.sample_id) record.sample_id = validatedData.sample_id;
    if (validatedData.soil_batch_id) record.soil_batch_id = validatedData.soil_batch_id;
    if (validatedData.calibration_phase) record.calibration_phase = validatedData.calibration_phase;
    if (validatedData.reference_vwc_m3_m3 !== undefined) record.reference_vwc_m3_m3 = validatedData.reference_vwc_m3_m3;
    if (validatedData.latitude !== undefined) record.latitude = validatedData.latitude;
    if (validatedData.longitude !== undefined) record.longitude = validatedData.longitude;

    // Incorporate real external weather & SMAP reference context if available
    const weatherCache = this.externalDataManager?.weatherCache;
    const smapSeries = this.externalDataManager?.getSmapSeries?.() || [];
    const autoCtx = (weatherCache || smapSeries.length > 0) ? {
      precipitation_mm: weatherCache?.precipitation_mm_day ?? null,
      temperature_c: weatherCache?.temperature_c ?? null,
      smap_series: smapSeries,
    } : null;

    const envCtx = validatedData.env_context
      ? { ...(autoCtx || {}), ...validatedData.env_context }
      : autoCtx;

    // Perform Evidence-Based Drift Detection & Self-Calibration Evaluation
    const driftEval = this.driftEngine.evaluateNode(
      nodeId,
      validatedData,
      this.nodes,
      this.history,
      envCtx
    );

    // Merge evaluation output into record
    Object.assign(record, driftEval);

    // Ensure node registry entry exists
    if (!this.nodes[nodeId]) {
      this.nodes[nodeId] = {
        node_id: nodeId,
        first_seen_utc: receivedAt,
        last_seen_utc: receivedAt,
        total_readings: 0,
        latest_telemetry: null,
      };
      this.history[nodeId] = [];
    }

    const nodeEntry = this.nodes[nodeId];
    if (!nodeEntry.first_seen_utc) {
      nodeEntry.first_seen_utc = receivedAt;
    }
    nodeEntry.last_seen_utc = receivedAt;
    nodeEntry.total_readings = (nodeEntry.total_readings || 0) + 1;
    nodeEntry.latest_telemetry = record;

    // Append to node history
    if (!this.history[nodeId]) {
      this.history[nodeId] = [];
    }
    this.history[nodeId].push(record);

    // Keep history within limit
    if (this.history[nodeId].length > this.maxHistoryPerNode) {
      this.history[nodeId] = this.history[nodeId].slice(-this.maxHistoryPerNode);
    }

    // Persist immediately to disk
    this._persistToDisk();

    return record;
  }

  /**
   * Save a dedicated Stage 2 calibration record
   */
  saveCalibrationRecord(validatedData) {
    const receivedAt = new Date().toISOString();
    const nodeId = validatedData.node_id;

    // Build immutable calibration record
    const record = {
      id: `CALIB_${nodeId}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      timestamp_utc: receivedAt,
      timestamp_ms: validatedData.timestamp_ms,
      node_id: nodeId,
      raw_adc: validatedData.raw_adc,
      filtered_adc: validatedData.filtered_adc,
      sensor_voltage_v: validatedData.sensor_voltage_v,
      sample_id: validatedData.sample_id,
      calibration_phase: validatedData.calibration_phase,
      soil_batch_id: validatedData.soil_batch_id || null,
      seq_in_sample: validatedData.seq_in_sample !== undefined ? validatedData.seq_in_sample : null,
      packet_index: validatedData.packet_index !== undefined ? validatedData.packet_index : null,
      container_tare_g: validatedData.container_tare_g !== undefined ? validatedData.container_tare_g : null,
      container_plus_dry_soil_g: validatedData.container_plus_dry_soil_g !== undefined ? validatedData.container_plus_dry_soil_g : null,
      dry_soil_mass_g: validatedData.dry_soil_mass_g !== undefined ? validatedData.dry_soil_mass_g : null,
      container_plus_wet_soil_g: validatedData.container_plus_wet_soil_g !== undefined ? validatedData.container_plus_wet_soil_g : null,
      wet_soil_mass_g: validatedData.wet_soil_mass_g !== undefined ? validatedData.wet_soil_mass_g : null,
      water_added_ml: validatedData.water_added_ml !== undefined ? validatedData.water_added_ml : null,
      soil_volume_cm3: validatedData.soil_volume_cm3 !== undefined ? validatedData.soil_volume_cm3 : null,
      soil_temperature_c: validatedData.soil_temperature_c !== undefined ? validatedData.soil_temperature_c : null,
      bulk_density_g_cm3: validatedData.bulk_density_g_cm3 !== undefined ? validatedData.bulk_density_g_cm3 : null,
      gravimetric_moisture_g_g: validatedData.gravimetric_moisture_g_g !== undefined ? validatedData.gravimetric_moisture_g_g : null,
      reference_vwc_m3_m3: validatedData.reference_vwc_m3_m3 !== undefined ? validatedData.reference_vwc_m3_m3 : null,
      is_synthetic_test: validatedData.is_synthetic_test || false,
    };

    this.calibrationRecords.push(record);
    this._persistCalibrationToDisk();

    return record;
  }

  /**
   * Retrieve stored calibration records with optional filters
   */
  getCalibrationRecords(filter = {}) {
    let list = [...this.calibrationRecords];

    if (filter.node_id) {
      const nid = filter.node_id.trim().toUpperCase();
      list = list.filter(r => r.node_id === nid);
    }
    if (filter.sample_id) {
      list = list.filter(r => r.sample_id === filter.sample_id.trim());
    }
    if (filter.calibration_phase) {
      list = list.filter(r => r.calibration_phase === filter.calibration_phase.trim().toLowerCase());
    }
    if (filter.exclude_synthetic) {
      list = list.filter(r => !r.is_synthetic_test && !r.sample_id.startsWith('TEST_'));
    }

    return list;
  }

  /**
   * Clear synthetic test records to keep real dataset pure
   */
  clearSyntheticTestCalibrationRecords() {
    const beforeCount = this.calibrationRecords.length;
    this.calibrationRecords = this.calibrationRecords.filter(r => !r.is_synthetic_test && !r.sample_id.startsWith('TEST_'));
    const removedCount = beforeCount - this.calibrationRecords.length;
    if (removedCount > 0) {
      this._persistCalibrationToDisk();
    }
    return { removed_count: removedCount, remaining_count: this.calibrationRecords.length };
  }

  /**
   * Export calibration dataset as CSV string
   */
  exportCalibrationCsv(filter = {}) {
    const records = this.getCalibrationRecords(filter);
    const headers = [
      'id',
      'timestamp_utc',
      'timestamp_ms',
      'node_id',
      'raw_adc',
      'filtered_adc',
      'sensor_voltage_v',
      'sample_id',
      'soil_batch_id',
      'calibration_phase',
      'seq_in_sample',
      'packet_index',
      'container_tare_g',
      'container_plus_dry_soil_g',
      'dry_soil_mass_g',
      'container_plus_wet_soil_g',
      'wet_soil_mass_g',
      'water_added_ml',
      'soil_volume_cm3',
      'soil_temperature_c',
      'bulk_density_g_cm3',
      'gravimetric_moisture_g_g',
      'reference_vwc_m3_m3',
      'is_synthetic_test',
    ];

    const escapeCsvValue = (val) => {
      if (val === null || val === undefined) return '';
      const str = String(val);
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const rows = records.map(r => {
      return headers.map(h => escapeCsvValue(r[h])).join(',');
    });

    return [headers.join(','), ...rows].join('\n');
  }

  /**
   * Get all registered nodes with dynamic online/offline status
   */
  getAllNodes(timeoutMs = 5000) {
    const now = Date.now();
    const result = [];

    for (const [nodeId, entry] of Object.entries(this.nodes)) {
      let isOnline = false;
      let status = 'never_seen';
      let secondsSinceLastSeen = null;

      if (entry.last_seen_utc) {
        const lastSeenTime = new Date(entry.last_seen_utc).getTime();
        const diffMs = now - lastSeenTime;
        secondsSinceLastSeen = Math.max(0, Math.floor(diffMs / 1000));

        if (diffMs <= timeoutMs) {
          isOnline = true;
          status = 'online';
        } else {
          isOnline = false;
          status = 'offline';
        }
      }

      result.push({
        node_id: nodeId,
        status,
        is_online: isOnline,
        last_seen: entry.last_seen_utc,
        seconds_since_last_seen: secondsSinceLastSeen,
        first_seen: entry.first_seen_utc,
        total_readings: entry.total_readings || 0,
        latest_telemetry: entry.latest_telemetry || null,
      });
    }

    return result;
  }

  /**
   * Get specific node status and latest telemetry
   */
  getNode(nodeId, timeoutMs = 5000) {
    const normalizedId = (nodeId || '').trim().toUpperCase();
    const entry = this.nodes[normalizedId];

    if (!entry) {
      return null;
    }

    const now = Date.now();
    let isOnline = false;
    let status = 'never_seen';
    let secondsSinceLastSeen = null;

    if (entry.last_seen_utc) {
      const lastSeenTime = new Date(entry.last_seen_utc).getTime();
      const diffMs = now - lastSeenTime;
      secondsSinceLastSeen = Math.max(0, Math.floor(diffMs / 1000));

      if (diffMs <= timeoutMs) {
        isOnline = true;
        status = 'online';
      } else {
        isOnline = false;
        status = 'offline';
      }
    }

    return {
      node_id: normalizedId,
      status,
      is_online: isOnline,
      last_seen: entry.last_seen_utc,
      seconds_since_last_seen: secondsSinceLastSeen,
      first_seen: entry.first_seen_utc,
      total_readings: entry.total_readings || 0,
      latest_telemetry: entry.latest_telemetry || null,
    };
  }

  /**
   * Get historical telemetry array for a node
   */
  getNodeHistory(nodeId, limit = 50) {
    const normalizedId = (nodeId || '').trim().toUpperCase();
    const records = this.history[normalizedId] || [];
    const validLimit = Math.max(1, Math.min(1000, Number(limit) || 50));
    
    // Return the latest records in reverse chronological order (most recent first)
    return records.slice(-validLimit).reverse();
  }

  /**
   * Database statistics
   */
  getStats(timeoutMs = 5000) {
    const all = this.getAllNodes(timeoutMs);
    const onlineNodes = all.filter(n => n.is_online).length;
    let totalReadings = 0;
    for (const entry of Object.values(this.nodes)) {
      totalReadings += entry.total_readings || 0;
    }

    return {
      total_tracked_nodes: all.length,
      online_nodes_count: onlineNodes,
      offline_nodes_count: all.length - onlineNodes,
      total_readings_stored: totalReadings,
      total_calibration_records_stored: this.calibrationRecords.length,
      db_file_path: this.dbFile,
      calibration_db_file_path: this.calibrationDbFile,
      timeout_configured_ms: timeoutMs,
    };
  }

  /**
   * Drift Detection & Calibration status across active nodes
   */
  getDriftStatus(timeoutMs = 5000) {
    const all = this.getAllNodes(timeoutMs);
    const trackedNodes = {};

    for (const n of all) {
      if (n.latest_telemetry) {
        trackedNodes[n.node_id] = {
          is_online: n.is_online,
          seconds_since_last_seen: n.seconds_since_last_seen,
          initial_moisture_vwc: n.latest_telemetry.initial_moisture_vwc,
          peer_reference_vwc: n.latest_telemetry.peer_reference_vwc,
          delta_peer: n.latest_telemetry.delta_peer,
          peer_method: n.latest_telemetry.peer_method,
          is_ambiguous: n.latest_telemetry.is_ambiguous,
          experiment_case: n.latest_telemetry.experiment_case,
          smoothed_drift_vwc: n.latest_telemetry.smoothed_drift_vwc,
          peer_spread_vwc: n.latest_telemetry.peer_spread_vwc,
          offset_b_hat: n.latest_telemetry.offset_b_hat,
          calibration_action: n.latest_telemetry.calibration_action,
          recalibration_confidence: n.latest_telemetry.recalibration_confidence,
          smap_correlation: n.latest_telemetry.smap_correlation,
          variability_events_1h: n.latest_telemetry.variability_events_1h,
          high_variability_500m_1h: n.latest_telemetry.high_variability_500m_1h,
          moist_dry_ratio: n.latest_telemetry.moist_dry_ratio,
          ratio_exception_suppressed: n.latest_telemetry.ratio_exception_suppressed,
          peers_changing_while_static: n.latest_telemetry.peers_changing_while_static,
          peer_imputed_vwc: n.latest_telemetry.peer_imputed_vwc,
          drift_score: n.latest_telemetry.drift_score,
          drift_status: n.latest_telemetry.drift_status,
          drift_type: n.latest_telemetry.drift_type,
          drift_magnitude: n.latest_telemetry.drift_magnitude,
          corrected_moisture_vwc: n.latest_telemetry.corrected_moisture_vwc,
          confidence_score: n.latest_telemetry.confidence_score,
          manual_review_flag: n.latest_telemetry.manual_review_flag,
          reason_code: n.latest_telemetry.reason_code,
        };
      }
    }

    return {
      success: true,
      timestamp_utc: new Date().toISOString(),
      config: this.driftEngine.getConfig(),
      offset_history: this.driftEngine.getOffsetHistory(25),
      tracked_nodes: trackedNodes,
    };
  }

  /**
   * Operator-triggered software recalibration of currently live nodes
   * Uses 3+ peer median when available, or breaks 2-node ties using location-based NASA Surface VWC
   */
  recalibrateLiveNodes(targetNodeId = null, timeoutMs = 5000) {
    const all = this.getAllNodes(timeoutMs).filter(n => n.is_online && n.latest_telemetry);
    const nasaRefVwc =
      this.externalDataManager?.weatherCache?.nasa_surface_vwc ??
      this.externalDataManager?.smapStatus?.latest_surface_vwc ??
      null;

    if (all.length === 0) {
      return { recalibrated: [], nasa_ref_vwc: nasaRefVwc, message: 'No live nodes currently online.' };
    }

    const vwcs = all.map(n => ({
      nodeId: n.node_id,
      vwc: this.driftEngine.voltageToVwc(n.latest_telemetry.sensor_voltage_v, n.latest_telemetry.raw_adc),
    }));

    const sortedVals = vwcs.map(x => x.vwc).sort((a, b) => a - b);
    const mid = Math.floor(sortedVals.length / 2);
    const medianVwc = sortedVals.length % 2 !== 0
      ? sortedVals[mid]
      : (sortedVals[mid - 1] + sortedVals[mid]) / 2;

    const updated = [];

    if (targetNodeId) {
      const norm = targetNodeId.trim().toUpperCase();
      const target = vwcs.find(x => x.nodeId === norm);
      if (target) {
        const peers = vwcs.filter(x => x.nodeId !== norm);
        const refVwc = peers.length > 0
          ? peers.reduce((acc, p) => acc + p.vwc, 0) / peers.length
          : (nasaRefVwc ?? target.vwc);
        const offset = this.driftEngine.setManualOffset(norm, target.vwc - refVwc);
        updated.push({ node_id: norm, old_vwc: target.vwc, target_ref_vwc: Math.round(refVwc * 1000) / 1000, offset_b_hat: offset });
      }
    } else if (vwcs.length === 2) {
      const [a, b] = vwcs;
      if (Math.abs(a.vwc - b.vwc) >= 0.03) {
        // Use NASA area reference to identify which of the 2 live sensors is accurate
        let healthy = a;
        let outlier = b;
        if (nasaRefVwc !== null && Math.abs(b.vwc - nasaRefVwc) < Math.abs(a.vwc - nasaRefVwc)) {
          healthy = b;
          outlier = a;
        }
        const refVwc = nasaRefVwc !== null && Math.abs(healthy.vwc - nasaRefVwc) > 0.12 ? nasaRefVwc : healthy.vwc;
        const offset = this.driftEngine.setManualOffset(outlier.nodeId, outlier.vwc - refVwc);
        updated.push({
          node_id: outlier.nodeId,
          old_vwc: outlier.vwc,
          target_ref_vwc: Math.round(refVwc * 1000) / 1000,
          healthy_peer: healthy.nodeId,
          offset_b_hat: offset,
        });
      }
    } else if (vwcs.length >= 3) {
      for (const item of vwcs) {
        if (Math.abs(item.vwc - medianVwc) >= 0.03) {
          const offset = this.driftEngine.setManualOffset(item.nodeId, item.vwc - medianVwc);
          updated.push({ node_id: item.nodeId, old_vwc: item.vwc, target_ref_vwc: Math.round(medianVwc * 1000) / 1000, offset_b_hat: offset });
        }
      }
    } else if (vwcs.length === 1 && nasaRefVwc !== null) {
      const [only] = vwcs;
      const offset = this.driftEngine.setManualOffset(only.nodeId, only.vwc - nasaRefVwc);
      updated.push({ node_id: only.nodeId, old_vwc: only.vwc, target_ref_vwc: nasaRefVwc, offset_b_hat: offset });
    }

    // Re-evaluate latest_telemetry immediately for immediate UI response
    for (const n of all) {
      const entry = this.nodes[n.node_id];
      if (entry && entry.latest_telemetry) {
        const evalOut = this.driftEngine.evaluateNode(n.node_id, entry.latest_telemetry, this.nodes, this.history, null);
        entry.latest_telemetry = { ...entry.latest_telemetry, ...evalOut };
      }
    }
    this._persistToDisk();

    return { recalibrated: updated, nasa_ref_vwc: nasaRefVwc, online_count: all.length };
  }

  resetManualRecalibration(targetNodeId = null, timeoutMs = 5000) {
    this.driftEngine.clearManualOffsets(targetNodeId);
    const all = this.getAllNodes(timeoutMs).filter(n => n.is_online && n.latest_telemetry);
    for (const n of all) {
      const entry = this.nodes[n.node_id];
      if (entry && entry.latest_telemetry) {
        const evalOut = this.driftEngine.evaluateNode(n.node_id, entry.latest_telemetry, this.nodes, this.history, null);
        entry.latest_telemetry = { ...entry.latest_telemetry, ...evalOut };
      }
    }
    this._persistToDisk();
    return { reset: true, online_count: all.length };
  }
}
