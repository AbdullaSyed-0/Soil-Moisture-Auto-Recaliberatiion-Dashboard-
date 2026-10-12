import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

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
    this.maxHistoryPerNode = options.maxHistoryPerNode || 5000;
    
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
            this.history = { ...this.history, ...parsed.history };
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
    try {
      const dataToSave = {
        version: '1.0.0',
        last_persisted_utc: new Date().toISOString(),
        nodes: this.nodes,
        history: this.history,
      };
      // Atomic write via temp file
      const tempFile = `${this.dbFile}.tmp`;
      fs.writeFileSync(tempFile, JSON.stringify(dataToSave, null, 2), 'utf8');
      fs.renameSync(tempFile, this.dbFile);
    } catch (err) {
      console.error(`[Storage] Error persisting telemetry to disk: ${err.message}`);
    }
  }

  _persistCalibrationToDisk() {
    try {
      const dataToSave = {
        version: '1.0.0',
        last_persisted_utc: new Date().toISOString(),
        total_records: this.calibrationRecords.length,
        records: this.calibrationRecords,
      };
      const tempFile = `${this.calibrationDbFile}.tmp`;
      fs.writeFileSync(tempFile, JSON.stringify(dataToSave, null, 2), 'utf8');
      fs.renameSync(tempFile, this.calibrationDbFile);
    } catch (err) {
      console.error(`[Storage] Error persisting calibration to disk: ${err.message}`);
    }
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

    // Include optional calibration metadata if present on standard stream
    if (validatedData.sample_id) record.sample_id = validatedData.sample_id;
    if (validatedData.soil_batch_id) record.soil_batch_id = validatedData.soil_batch_id;
    if (validatedData.calibration_phase) record.calibration_phase = validatedData.calibration_phase;
    if (validatedData.reference_vwc_m3_m3 !== undefined) record.reference_vwc_m3_m3 = validatedData.reference_vwc_m3_m3;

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
  getAllNodes(timeoutMs = 30000) {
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
  getNode(nodeId, timeoutMs = 30000) {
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
  getStats(timeoutMs = 30000) {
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
}
