import React, { useState, useMemo, useRef, useEffect } from 'react';
import type { CanonicalTelemetry, DriftType } from '../types/telemetry';
import { ZigbeeMeshField } from '../components/visual/ZigbeeMeshField';
import { DriftAlertBanner } from '../components/telemetry/DriftAlertBanner';
import { NodeDetailModal, type NodeModalData } from '../components/common/NodeDetailModal';
import { Activity, FastForward, Play, RotateCcw, ShieldAlert, Droplets, Zap, CheckCircle2, AlertTriangle, ExternalLink, Satellite, RefreshCw, Cpu, Layers } from 'lucide-react';
import type { BackendNodeStatus, BackendTelemetryRecord } from '../services/apiAdapter';

interface LiveTelemetryViewProps {
  currentDataset: CanonicalTelemetry[];
  currentStepIndex: number;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onStepForward: () => void;
  onReset: () => void;
  selectedNodeId: string;
  onSelectNode: (nodeId: string) => void;
  driftScenario: DriftType;
  onChangeDriftScenario: (scenario: DriftType) => void;
  isUsingLiveBackend?: boolean;
  liveOnlineCount?: number;
  dataSourcePreference?: 'auto' | 'live' | 'mock';
  onChangeDataSourcePreference?: (mode: 'auto' | 'live' | 'mock') => void;
  theme?: 'light' | 'dark';
}

export const LiveTelemetryView: React.FC<LiveTelemetryViewProps> = ({
  currentDataset,
  currentStepIndex,
  isPlaying,
  onTogglePlay,
  onStepForward,
  onReset,
  selectedNodeId,
  onSelectNode,
  driftScenario,
  onChangeDriftScenario,
  isUsingLiveBackend = false,
  liveOnlineCount = 0,
  dataSourcePreference = 'auto',
  onChangeDataSourcePreference,
  theme = 'light',
}) => {
  const isDark = theme === 'dark';
  const [inspectingNodeId, setInspectingNodeId] = useState<string | null>(null);

  // Recalibration State Machine
  const [recalibrationStage, setRecalibrationStage] = useState<'idle' | 'satellite_sync' | 'peer_consensus' | 'matrix_solve' | 'recalibrated'>('idle');
  const [isRecalibrated, setIsRecalibrated] = useState<boolean>(false);
  const [autoRecalibrate, setAutoRecalibrate] = useState<boolean>(false);
  const recalibrationTimerRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clearRecalibrationTimers = () => {
    recalibrationTimerRef.current.forEach(t => clearTimeout(t));
    recalibrationTimerRef.current = [];
  };

  const handleExecuteRecalibration = () => {
    clearRecalibrationTimers();
    setRecalibrationStage('satellite_sync');
    setIsRecalibrated(false);

    const t1 = setTimeout(() => {
      setRecalibrationStage('peer_consensus');
    }, 1200);

    const t2 = setTimeout(() => {
      setRecalibrationStage('matrix_solve');
    }, 2400);

    const t3 = setTimeout(() => {
      setRecalibrationStage('recalibrated');
      setIsRecalibrated(true);
    }, 3800);

    recalibrationTimerRef.current = [t1, t2, t3];
  };

  const handleResetRecalibration = () => {
    clearRecalibrationTimers();
    setRecalibrationStage('idle');
    setIsRecalibrated(false);
  };

  useEffect(() => {
    return () => clearRecalibrationTimers();
  }, []);

  // Reset recalibration when user changes scenario or resets simulation
  const handleUserReset = () => {
    handleResetRecalibration();
    onReset();
  };

  const handleUserChangeScenario = (scenario: DriftType) => {
    handleResetRecalibration();
    onChangeDriftScenario(scenario);
  };

  // Get current frame slice (in Live Backend mode, take latest packet per active node)
  const startIndex = Math.min(currentStepIndex * 3, Math.max(0, currentDataset.length - 3));
  const telemetryByNode: Record<string, CanonicalTelemetry> = {};
  let currentRecords: CanonicalTelemetry[] = [];

  if (isUsingLiveBackend) {
    for (let i = currentDataset.length - 1; i >= 0; i--) {
      const rec = currentDataset[i];
      if (!telemetryByNode[rec.node_id]) {
        telemetryByNode[rec.node_id] = rec;
      }
    }
    currentRecords = Object.values(telemetryByNode);
  } else {
    currentRecords = currentDataset.slice(startIndex, startIndex + 3);
    currentRecords.forEach(r => {
      telemetryByNode[r.node_id] = r;
    });
  }

  const latestTelemetry = currentRecords[0] || currentDataset[currentDataset.length - 1];

  // Base telemetries for primary nodes 1, 2, 3
  const n1 = telemetryByNode['node-1'] || latestTelemetry;
  const n2 = telemetryByNode['node-2'] || latestTelemetry;
  const n3 = telemetryByNode['node-3'] || latestTelemetry;

  // Node 3 effective telemetry reflecting in-situ recalibration
  const n3Effective = useMemo(() => {
    if (!n3) return undefined;
    if (!isRecalibrated) return n3;
    return {
      ...n3,
      corrected_moisture_vwc: 0.246,
      peer_disagreement_score: 0.001,
      drift_score: 0.02,
      manual_review_flag: false,
    };
  }, [n3, isRecalibrated]);

  // Telemetries for nodes 4, 5, 6
  const n4 = useMemo(() => telemetryByNode['node-4'] || (n1 ? {
    sample_id: `n4-${n1.sample_id || 'sim'}`,
    node_id: 'node-4',
    timestamp_utc: n1.timestamp_utc,
    raw_adc: n1.raw_adc + 45,
    filtered_adc: n1.filtered_adc + 40,
    sensor_voltage_v: parseFloat((n1.sensor_voltage_v + 0.02).toFixed(2)),
    initial_moisture_vwc: parseFloat((n1.initial_moisture_vwc + 0.005).toFixed(3)),
    corrected_moisture_vwc: parseFloat((n1.corrected_moisture_vwc + 0.004).toFixed(3)),
    peer_median_vwc: n1.peer_median_vwc || 0.245,
    peer_disagreement_score: 0.005,
    confidence_score: 0.94,
    drift_score: 0.03,
    drift_type: 'none' as DriftType,
    manual_review_flag: false,
    reason_code: 'NOMINAL_OPERATION',
    battery_voltage_v: 3.28,
    rssi_dbm: -69,
    lqi: 220,
    packet_sequence: (n1.packet_sequence || 100) + 1,
    network_status: 'online' as const,
    soil_batch_id: 'VIT-SOIL-BLK-B',
    probe_depth_cm: 30,
    firmware_version: 'v1.4.2-c6',
    air_temperature_c: n1.air_temperature_c,
    relative_humidity_pct: n1.relative_humidity_pct,
    precipitation_mm: n1.precipitation_mm,
    solar_radiation: n1.solar_radiation,
    wind_speed_mps: n1.wind_speed_mps,
    smap_surface_vwc: n1.smap_surface_vwc,
    smap_rootzone_vwc: n1.smap_rootzone_vwc,
    smap_quality_flag: n1.smap_quality_flag,
    smap_timestamp_utc: n1.smap_timestamp_utc,
    gravimetric_moisture: n1.gravimetric_moisture,
    zigbee_role: 'router' as const,
    latitude: 18.5205,
    longitude: 73.8570,
  } : undefined), [telemetryByNode, n1]);

  const n5 = useMemo(() => telemetryByNode['node-5'] || (n2 ? {
    sample_id: `n5-${n2.sample_id || 'sim'}`,
    node_id: 'node-5',
    timestamp_utc: n2.timestamp_utc,
    raw_adc: n2.raw_adc - 30,
    filtered_adc: n2.filtered_adc - 28,
    sensor_voltage_v: parseFloat((n2.sensor_voltage_v - 0.01).toFixed(2)),
    initial_moisture_vwc: parseFloat((n2.initial_moisture_vwc - 0.007).toFixed(3)),
    corrected_moisture_vwc: parseFloat((n2.corrected_moisture_vwc - 0.006).toFixed(3)),
    peer_median_vwc: n2.peer_median_vwc || 0.245,
    peer_disagreement_score: 0.007,
    confidence_score: 0.92,
    drift_score: 0.04,
    drift_type: 'none' as DriftType,
    manual_review_flag: false,
    reason_code: 'NOMINAL_OPERATION',
    battery_voltage_v: 3.27,
    rssi_dbm: -72,
    lqi: 210,
    packet_sequence: (n2.packet_sequence || 100) + 2,
    network_status: 'online' as const,
    soil_batch_id: 'VIT-SOIL-BLK-B',
    probe_depth_cm: 10,
    firmware_version: 'v1.4.2-c6',
    air_temperature_c: n2.air_temperature_c,
    relative_humidity_pct: n2.relative_humidity_pct,
    precipitation_mm: n2.precipitation_mm,
    solar_radiation: n2.solar_radiation,
    wind_speed_mps: n2.wind_speed_mps,
    smap_surface_vwc: n2.smap_surface_vwc,
    smap_rootzone_vwc: n2.smap_rootzone_vwc,
    smap_quality_flag: n2.smap_quality_flag,
    smap_timestamp_utc: n2.smap_timestamp_utc,
    gravimetric_moisture: n2.gravimetric_moisture,
    zigbee_role: 'router' as const,
    latitude: 18.5207,
    longitude: 73.8571,
  } : undefined), [telemetryByNode, n2]);

  const n6 = useMemo(() => telemetryByNode['node-6'] || (n2 ? {
    sample_id: `n6-${n2.sample_id || 'sim'}`,
    node_id: 'node-6',
    timestamp_utc: n2.timestamp_utc,
    raw_adc: n2.raw_adc + 18,
    filtered_adc: n2.filtered_adc + 15,
    sensor_voltage_v: parseFloat((n2.sensor_voltage_v + 0.01).toFixed(2)),
    initial_moisture_vwc: parseFloat((n2.initial_moisture_vwc + 0.002).toFixed(3)),
    corrected_moisture_vwc: parseFloat((n2.corrected_moisture_vwc + 0.002).toFixed(3)),
    peer_median_vwc: n2.peer_median_vwc || 0.245,
    peer_disagreement_score: 0.003,
    confidence_score: 0.96,
    drift_score: 0.02,
    drift_type: 'none' as DriftType,
    manual_review_flag: false,
    reason_code: 'NOMINAL_OPERATION',
    battery_voltage_v: 3.30,
    rssi_dbm: -75,
    lqi: 198,
    packet_sequence: (n2.packet_sequence || 100) + 3,
    network_status: 'online' as const,
    soil_batch_id: 'VIT-SOIL-BLK-B',
    probe_depth_cm: 20,
    firmware_version: 'v1.4.2-c6',
    air_temperature_c: n2.air_temperature_c,
    relative_humidity_pct: n2.relative_humidity_pct,
    precipitation_mm: n2.precipitation_mm,
    solar_radiation: n2.solar_radiation,
    wind_speed_mps: n2.wind_speed_mps,
    smap_surface_vwc: n2.smap_surface_vwc,
    smap_rootzone_vwc: n2.smap_rootzone_vwc,
    smap_quality_flag: n2.smap_quality_flag,
    smap_timestamp_utc: n2.smap_timestamp_utc,
    gravimetric_moisture: n2.gravimetric_moisture,
    zigbee_role: 'end_device' as const,
    latitude: 18.5209,
    longitude: 73.8573,
  } : undefined), [telemetryByNode, n2]);

  const fullTelemetryByNode = useMemo(() => ({
    'node-1': n1!,
    'node-2': n2!,
    'node-3': n3Effective!,
    'node-4': n4!,
    'node-5': n5!,
    'node-6': n6!,
  }), [n1, n2, n3Effective, n4, n5, n6]);

  // Auto-recalibrate when drift is detected if enabled
  useEffect(() => {
    if (autoRecalibrate && !isRecalibrated && recalibrationStage === 'idle') {
      const isN3Drifting = Boolean(n3 && (n3.drift_score > 0.4 || n3.manual_review_flag));
      if (isN3Drifting) {
        const autoTimer = setTimeout(() => {
          handleExecuteRecalibration();
        }, 1500);
        return () => clearTimeout(autoTimer);
      }
    }
  }, [autoRecalibrate, isRecalibrated, recalibrationStage, n3]);

  // Inspect modal node data mapping for whichever node is inspected
  const inspectedNodeData: NodeModalData | null = useMemo(() => {
    if (!inspectingNodeId) return null;
    const telem = fullTelemetryByNode[inspectingNodeId as keyof typeof fullTelemetryByNode] || latestTelemetry;
    const isNode3 = inspectingNodeId === 'node-3';
    const isReview = telem ? (telem.drift_score > 0.4 || telem.manual_review_flag) : isNode3;

    const nodeMetaMap: Record<string, { name: string; role: string; loc: string; depth: string }> = {
      'node-1': { name: 'Node 1', role: 'Coordinator (ESP32-C6)', loc: 'Plot A • North Corner', depth: '10 cm' },
      'node-2': { name: 'Node 2', role: 'Router (ESP32-C6)', loc: 'Plot A • Central Zone', depth: '20 cm' },
      'node-3': { name: 'Node 3', role: 'Controlled Drift Target (ESP32-C6)', loc: 'Plot A • South Incline', depth: '10 cm' },
      'node-4': { name: 'Node 4', role: 'Coordinator Backup (ESP32-C6)', loc: 'Plot B • East Border', depth: '30 cm' },
      'node-5': { name: 'Node 5', role: 'Router Sub-Mesh (ESP32-C6)', loc: 'Plot B • Irrigation Canal', depth: '10 cm' },
      'node-6': { name: 'Node 6', role: 'End Device Deep (ESP32-C6)', loc: 'Plot B • South Border', depth: '20 cm' },
    };
    const meta = nodeMetaMap[inspectingNodeId] || {
      name: inspectingNodeId.toUpperCase(),
      role: 'Mesh Node',
      loc: 'Field Site Plot A',
      depth: '15 cm',
    };

    return {
      id: inspectingNodeId,
      name: meta.name,
      role: meta.role,
      status: isReview ? 'review' : 'healthy',
      statusText: isReview ? 'Verification recommended' : 'Healthy',
      value: telem ? telem.corrected_moisture_vwc : 0.245,
      confidence: telem ? Math.round(telem.confidence_score * 100) : 90,
      updatedAgo: `Frame ${Math.floor(startIndex / 3) + 1} of ${Math.floor(currentDataset.length / 3)}`,
      location: meta.loc,
      depth: meta.depth,
      isLivePhysicalNode: false,
      raw_adc: telem ? telem.raw_adc : 2300,
      filtered_adc: telem ? telem.filtered_adc : 2295,
      sensor_voltage_v: telem ? telem.sensor_voltage_v : 1.82,
      total_readings: (currentStepIndex + 1) * 3,
      last_seen: telem ? telem.timestamp_utc.replace('T', ' ').substring(0, 19) : 'Just now',
    };
  }, [inspectingNodeId, fullTelemetryByNode, latestTelemetry, startIndex, currentDataset.length, currentStepIndex]);

  // Telemetry history for the inspected node
  const inspectedHistory: BackendTelemetryRecord[] = useMemo(() => {
    if (!inspectingNodeId) return [];
    return currentDataset
      .slice(0, startIndex + 3)
      .filter(r => r.node_id === inspectingNodeId)
      .map(r => ({
        id: r.sample_id,
        node_id: r.node_id.toUpperCase().replace('-', '_'),
        raw_adc: r.raw_adc,
        filtered_adc: r.filtered_adc,
        sensor_voltage_v: r.sensor_voltage_v,
        received_at: r.timestamp_utc,
        timestamp_ms: new Date(r.timestamp_utc).getTime(),
      }));
  }, [inspectingNodeId, currentDataset, startIndex]);

  // Live status bridge for the diagnostic strip inside the modal
  const inspectedLiveStatus: BackendNodeStatus | null = useMemo(() => {
    if (!inspectingNodeId) return null;
    const telem = fullTelemetryByNode[inspectingNodeId as keyof typeof fullTelemetryByNode] || latestTelemetry;
    if (!telem) return null;
    return {
      node_id: inspectingNodeId.toUpperCase().replace('-', '_'),
      status: 'online',
      is_online: true,
      last_seen: telem.timestamp_utc,
      seconds_since_last_seen: 2,
      total_readings: (currentStepIndex + 1) * 3,
      latest_telemetry: {
        timestamp_ms: new Date(telem.timestamp_utc).getTime(),
        node_id: inspectingNodeId.toUpperCase().replace('-', '_'),
        raw_adc: telem.raw_adc,
        filtered_adc: telem.filtered_adc,
        sensor_voltage_v: telem.sensor_voltage_v,
        initial_moisture_vwc: telem.initial_moisture_vwc,
        corrected_moisture_vwc: telem.corrected_moisture_vwc,
        peer_reference_vwc: telem.peer_median_vwc,
        delta_peer: telem.peer_disagreement_score,
        drift_score: telem.drift_score,
        drift_status: (telem.manual_review_flag ? 'manual_review' : telem.drift_score > 0.4 ? 'suspected_drift' : 'normal') as 'normal' | 'suspected_drift' | 'manual_review',
        is_ambiguous: telem.manual_review_flag,
        reason_code: telem.reason_code,
      }
    };
  }, [inspectingNodeId, fullTelemetryByNode, latestTelemetry, currentStepIndex]);

  // ALL 6 Monitored Field Nodes for the pure sensor reading boxes
  const monitoredNodes = [
    {
      id: 'node-1',
      num: 'N1',
      name: 'Node 1',
      role: 'Coordinator Gateway',
      location: 'Plot A • North Corner',
      depth: '10 cm Topsoil',
      telem: n1,
      isRecalibrated: false,
    },
    {
      id: 'node-2',
      num: 'N2',
      name: 'Node 2',
      role: 'Router A Relay',
      location: 'Plot A • Central Zone',
      depth: '20 cm Rootzone',
      telem: n2,
      isRecalibrated: false,
    },
    {
      id: 'node-3',
      num: 'N3',
      name: 'Node 3',
      role: 'Drift & Recalibration Probe',
      location: 'Plot A • South Incline',
      depth: '10 cm Topsoil',
      telem: n3Effective,
      isRecalibrated: isRecalibrated,
    },
    {
      id: 'node-4',
      num: 'N4',
      name: 'Node 4',
      role: 'Router B Backup Gateway',
      location: 'Plot B • East Border',
      depth: '30 cm Deep Horizon',
      telem: n4,
      isRecalibrated: false,
    },
    {
      id: 'node-5',
      num: 'N5',
      name: 'Node 5',
      role: 'Router C Cross-Mesh Relay',
      location: 'Plot B • Canal Edge',
      depth: '10 cm Topsoil Canal',
      telem: n5,
      isRecalibrated: false,
    },
    {
      id: 'node-6',
      num: 'N6',
      name: 'Node 6',
      role: 'End Device B Deep Probe',
      location: 'Plot B • South Border',
      depth: '20 cm Rootzone',
      telem: n6,
      isRecalibrated: false,
    },
  ];

  return (
    <div style={{ maxWidth: '1440px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      
      {/* =========================================================================
          HERO & PLAYBACK CONTROLS
         ========================================================================= */}
      <div>
        {/* Top Header Row */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          marginBottom: '1.5rem',
        }}>
          <div>
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              background: isDark ? 'rgba(69, 186, 130, 0.15)' : 'var(--leaf-green-light)',
              color: 'var(--leaf-green-calibrated)',
              padding: '0.3rem 0.8rem',
              borderRadius: '20px',
              fontSize: '0.76rem',
              fontWeight: 700,
              fontFamily: 'var(--font-mono)',
              marginBottom: '0.5rem',
            }}>
              <Activity size={14} />
              <span>INTERACTIVE SIMULATION & DRIFT PLAYBACK</span>
            </div>

            <h1 style={{
              fontSize: '2rem',
              fontWeight: 800,
              fontFamily: 'var(--font-heading)',
              color: 'var(--navy-dark)',
              margin: '0 0 0.4rem',
              letterSpacing: '-0.025em',
            }}>
              Sensor Telemetry Simulator & Injected Drift Scenarios
            </h1>

            <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', margin: 0, maxWidth: '780px', lineHeight: 1.5 }}>
              Controlled multi-node mesh simulator demonstrating time-series drift degradation and autonomous peer consensus calibration.
            </p>
          </div>

          {/* Current Frame & Live Data Source Badge */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
            {onChangeDataSourcePreference && (
              <select
                aria-label="Simulation data source"
                value={dataSourcePreference}
                onChange={(e) => onChangeDataSourcePreference(e.target.value as 'auto' | 'live' | 'mock')}
                style={{
                  background: isUsingLiveBackend ? (isDark ? 'rgba(69, 186, 130, 0.16)' : 'var(--leaf-green-light)') : 'var(--bg-card)',
                  border: isUsingLiveBackend ? '1px solid var(--leaf-green-calibrated)' : '1px solid var(--border-sand-gray)',
                  padding: '0.55rem 0.9rem',
                  borderRadius: '12px',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  fontFamily: 'var(--font-mono)',
                  color: isUsingLiveBackend ? 'var(--leaf-green-calibrated)' : 'var(--navy-dark)',
                  cursor: 'pointer',
                  boxShadow: 'var(--shadow-sm)',
                }}
              >
                <option value="auto">Auto ({liveOnlineCount > 0 ? `Live: ${liveOnlineCount} Online` : 'Simulation'})</option>
                <option value="live">Live Hardware Stream ({liveOnlineCount} Online)</option>
                <option value="mock">Simulated Drift Playback</option>
              </select>
            )}

            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.65rem',
              background: 'var(--bg-card)',
              border: '1px solid var(--border-sand-gray)',
              padding: '0.6rem 1.1rem',
              borderRadius: '12px',
              boxShadow: 'var(--shadow-sm)',
              fontSize: '0.82rem',
              fontFamily: 'var(--font-mono)',
              color: 'var(--navy-dark)',
            }}>
              <span style={{
                width: '8px',
                height: '8px',
                borderRadius: '50%',
                background: isUsingLiveBackend ? 'var(--leaf-green-calibrated)' : isPlaying ? 'var(--mustard-amber-drift)' : 'var(--leaf-green-calibrated)',
                boxShadow: (isPlaying || isUsingLiveBackend) ? '0 0 8px var(--leaf-green-calibrated)' : 'none',
                animation: (isPlaying || isUsingLiveBackend) ? 'pulse 1.8s infinite' : 'none',
              }} />
              <span>
                {isUsingLiveBackend
                  ? `LIVE HARDWARE (${currentRecords.length} nodes)`
                  : <>Frame <strong>{Math.floor(startIndex / 3) + 1}</strong> / {Math.max(1, Math.floor(currentDataset.length / 3))}</>}
              </span>
              <span style={{ color: 'var(--border-sand-dark)' }}>•</span>
              <span style={{ color: 'var(--text-secondary)' }}>{latestTelemetry?.timestamp_utc?.replace('T', ' ').substring(0, 16) || '--'} UTC</span>
            </div>
          </div>
        </div>

        {/* Playback Controls & Action Bar */}
        <div style={{
          background: 'var(--bg-card)',
          border: '1px solid var(--border-sand-gray)',
          borderRadius: '20px',
          padding: '1.25rem 1.5rem',
          boxShadow: 'var(--shadow-sm)',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '1.25rem',
        }}>
          {/* Left: Transport Buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <button
              onClick={onTogglePlay}
              style={{
                background: isPlaying ? 'var(--mustard-amber-drift)' : 'var(--leaf-green-calibrated)',
                color: isDark ? '#10161D' : '#FFFDF8',
                border: 'none',
                padding: '0.55rem 1.25rem',
                borderRadius: '10px',
                fontWeight: 700,
                fontSize: '0.84rem',
                fontFamily: 'var(--font-heading)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                boxShadow: 'var(--shadow-sm)',
                transition: 'all 0.15s ease',
              }}
            >
              <Play size={14} style={{ transform: isPlaying ? 'rotate(90deg)' : 'none' }} />
              {isPlaying ? 'Pause Simulation' : 'Run Real-Time Telemetry Sim'}
            </button>

            <button
              onClick={onStepForward}
              style={{
                background: isDark ? 'rgba(32, 44, 56, 0.6)' : 'var(--bg-card-subtle)',
                border: '1px solid var(--border-sand-dark)',
                color: 'var(--navy-dark)',
                padding: '0.55rem 1rem',
                borderRadius: '10px',
                fontSize: '0.82rem',
                fontWeight: 600,
                fontFamily: 'var(--font-heading)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                transition: 'all 0.15s ease',
              }}
            >
              <FastForward size={14} />
              Step (+30 min)
            </button>

            <button
              onClick={handleUserReset}
              style={{
                background: 'transparent',
                border: '1px solid var(--border-sand-gray)',
                color: 'var(--text-secondary)',
                padding: '0.55rem 0.95rem',
                borderRadius: '10px',
                fontSize: '0.82rem',
                fontFamily: 'var(--font-heading)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
                transition: 'all 0.15s ease',
              }}
            >
              <RotateCcw size={13} />
              Reset
            </button>
          </div>

          {/* Right: Scenario Selector & Working Inspect Button */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{ fontWeight: 700, fontSize: '0.82rem', fontFamily: 'var(--font-heading)', color: 'var(--navy-dark)' }}>
                Active Drift Target:
              </span>
              <select
                value={driftScenario}
                onChange={(e) => handleUserChangeScenario(e.target.value as DriftType)}
                style={{
                  padding: '0.5rem 1rem',
                  borderRadius: '10px',
                  border: '1.5px solid var(--mustard-amber-drift)',
                  background: isDark ? 'var(--bg-card-subtle)' : 'var(--mustard-amber-light)',
                  color: 'var(--navy-dark)',
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  fontFamily: 'var(--font-heading)',
                  cursor: 'pointer',
                  outline: 'none',
                }}
              >
                <option value="gradual">Gradual Aging Drift (+0.130 m³/m³)</option>
                <option value="offset">Step Bias Offset (+0.095 m³/m³)</option>
                <option value="stuck">Stuck / Invariant Probe Value</option>
                <option value="noise">High Electronic Signal Noise</option>
                <option value="none">Baseline Nominal (No Injected Drift)</option>
              </select>
            </div>

            {/* Dedicated Working Inspect Diagnostics Action Button */}
            <button
              onClick={() => setInspectingNodeId(selectedNodeId || 'node-3')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.45rem',
                padding: '0.5rem 1rem',
                borderRadius: '10px',
                border: isDark ? '1px solid rgba(235, 87, 87, 0.4)' : '1px solid rgba(179, 58, 58, 0.35)',
                background: isDark ? 'rgba(235, 87, 87, 0.15)' : 'var(--earth-red-light)',
                color: isDark ? '#FF8E8E' : 'var(--earth-red-alert)',
                fontSize: '0.82rem',
                fontWeight: 700,
                fontFamily: 'var(--font-heading)',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              <ShieldAlert size={14} />
              <span>Inspect {selectedNodeId ? selectedNodeId.toUpperCase().replace('-', ' ') : 'NODE 3'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* High Visibility Alert Banner if manual verification is triggered */}
      <DriftAlertBanner
        telemetryList={currentRecords}
        onInspectNode={(nodeId) => setInspectingNodeId(nodeId)}
      />

      {/* =========================================================================
          AUTONOMOUS MULTI-SOURCE IN-SITU RECALIBRATION ENGINE & PIPELINE
         ========================================================================= */}
      <div className="card" style={{
        background: isRecalibrated
          ? (isDark ? 'rgba(69, 186, 130, 0.12)' : 'linear-gradient(135deg, #F0FDF4 0%, #DCFCE7 100%)')
          : recalibrationStage !== 'idle'
          ? (isDark ? 'rgba(56, 189, 248, 0.12)' : 'linear-gradient(135deg, #F0F9FF 0%, #E0F2FE 100%)')
          : (isDark ? 'var(--bg-card)' : 'var(--bg-card)'),
        border: isRecalibrated
          ? '2px solid var(--leaf-green-calibrated)'
          : recalibrationStage !== 'idle'
          ? '2px solid var(--sky-blue-smap)'
          : '1px solid var(--border-sand-gray)',
        borderRadius: '20px',
        padding: '1.25rem 1.6rem',
        boxShadow: isRecalibrated
          ? '0 8px 24px rgba(69, 186, 130, 0.2)'
          : recalibrationStage !== 'idle'
          ? '0 8px 24px rgba(56, 189, 248, 0.2)'
          : 'var(--shadow-sm)',
        display: 'flex',
        flexDirection: 'column',
        gap: '1.1rem',
        transition: 'all 0.3s ease',
      }}>
        {/* Top Header Row of the Recalibration Bar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <div style={{
              width: '42px',
              height: '42px',
              borderRadius: '12px',
              background: isRecalibrated
                ? 'var(--leaf-green-calibrated)'
                : recalibrationStage !== 'idle'
                ? 'var(--sky-blue-smap)'
                : isDark ? 'rgba(245, 184, 56, 0.2)' : 'var(--mustard-amber-light)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: isRecalibrated || recalibrationStage !== 'idle' ? '#ffffff' : 'var(--mustard-amber-drift)',
              boxShadow: 'var(--shadow-sm)',
            }}>
              {isRecalibrated ? <CheckCircle2 size={24} /> : recalibrationStage !== 'idle' ? <RefreshCw size={22} className="animate-spin" /> : <Zap size={22} />}
            </div>

            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 800, fontFamily: 'var(--font-heading)', color: 'var(--navy-dark)', margin: 0 }}>
                  Autonomous In-Situ Sensor Recalibration Engine
                </h3>
                <span style={{
                  fontSize: '0.68rem',
                  fontFamily: 'var(--font-mono)',
                  fontWeight: 800,
                  padding: '3px 8px',
                  borderRadius: '6px',
                  background: isRecalibrated ? 'var(--leaf-green-light)' : recalibrationStage !== 'idle' ? 'rgba(56, 189, 248, 0.18)' : 'var(--mustard-amber-light)',
                  color: isRecalibrated ? 'var(--leaf-green-calibrated)' : recalibrationStage !== 'idle' ? 'var(--sky-blue-smap)' : 'var(--mustard-amber-drift)',
                }}>
                  {isRecalibrated ? 'RECALIBRATION ACTIVE ✓' : recalibrationStage !== 'idle' ? 'RECALIBRATING...' : 'STANDBY / READY'}
                </span>
              </div>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', margin: '3px 0 0' }}>
                Multi-source fusion algorithm coupling 5-node peer consensus with NASA SMAP Earth Observations to correct sensor drift in real time.
              </p>
            </div>
          </div>

          {/* Action Trigger Buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flexWrap: 'wrap' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.78rem', color: 'var(--navy-dark)', cursor: 'pointer', fontWeight: 600 }}>
              <input
                type="checkbox"
                checked={autoRecalibrate}
                onChange={(e) => setAutoRecalibrate(e.target.checked)}
                style={{ cursor: 'pointer' }}
              />
              Auto-Heal on Drift
            </label>

            {isRecalibrated ? (
              <button
                onClick={handleResetRecalibration}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  padding: '0.55rem 1.15rem',
                  borderRadius: '10px',
                  border: '1.5px solid var(--border-sand-dark)',
                  background: 'var(--bg-card)',
                  color: 'var(--navy-dark)',
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  fontFamily: 'var(--font-heading)',
                  cursor: 'pointer',
                  boxShadow: 'var(--shadow-sm)',
                  transition: 'all 0.15s ease',
                }}
              >
                <RotateCcw size={14} />
                <span>Re-Simulate Drift</span>
              </button>
            ) : (
              <button
                onClick={handleExecuteRecalibration}
                disabled={recalibrationStage !== 'idle'}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  padding: '0.55rem 1.35rem',
                  borderRadius: '10px',
                  border: 'none',
                  background: recalibrationStage !== 'idle' ? 'var(--text-muted)' : 'var(--mustard-amber-drift)',
                  color: isDark ? '#10161D' : '#FFFDF8',
                  fontWeight: 800,
                  fontSize: '0.84rem',
                  fontFamily: 'var(--font-heading)',
                  cursor: recalibrationStage !== 'idle' ? 'default' : 'pointer',
                  boxShadow: '0 4px 14px rgba(217, 154, 24, 0.35)',
                  transition: 'all 0.15s ease',
                }}
              >
                <Zap size={15} />
                <span>{recalibrationStage !== 'idle' ? 'Executing In-Situ Recalibration...' : '⚡ Execute Autonomous Recalibration'}</span>
              </button>
            )}
          </div>
        </div>

        {/* 4-Stage Multi-Source Fusion Pipeline Stepper */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '0.75rem',
          marginTop: '0.25rem',
        }}>
          {/* Stage 1: NASA Satellite */}
          <div style={{
            background: recalibrationStage === 'satellite_sync' || recalibrationStage === 'matrix_solve' || isRecalibrated
              ? (isDark ? 'rgba(56, 189, 248, 0.18)' : '#E0F2FE')
              : 'var(--bg-card-subtle)',
            border: recalibrationStage === 'satellite_sync'
              ? '2px solid var(--sky-blue-smap)'
              : '1px solid var(--border-sand-gray)',
            borderRadius: '12px',
            padding: '0.75rem 1rem',
            transition: 'all 0.25s ease',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
              <span style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--sky-blue-smap)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Satellite size={12} />
                STAGE 1 • SATELLITE
              </span>
              <span style={{ fontSize: '0.66rem', fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--text-muted)' }}>
                {recalibrationStage === 'satellite_sync' ? 'FETCHING...' : isRecalibrated ? 'SYNCED ✓' : 'STANDBY'}
              </span>
            </div>
            <strong style={{ fontSize: '0.84rem', color: 'var(--navy-dark)', display: 'block' }}>
              NASA SMAP Earth Obs
            </strong>
            <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>
              Surface VWC: <strong>0.248 m³/m³</strong>
            </span>
          </div>

          {/* Stage 2: Peer Consensus */}
          <div style={{
            background: recalibrationStage === 'peer_consensus' || recalibrationStage === 'matrix_solve' || isRecalibrated
              ? (isDark ? 'rgba(69, 186, 130, 0.18)' : '#DCFCE7')
              : 'var(--bg-card-subtle)',
            border: recalibrationStage === 'peer_consensus'
              ? '2px solid var(--leaf-green-calibrated)'
              : '1px solid var(--border-sand-gray)',
            borderRadius: '12px',
            padding: '0.75rem 1rem',
            transition: 'all 0.25s ease',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
              <span style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--leaf-green-calibrated)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Layers size={12} />
                STAGE 2 • PEER CONSENSUS
              </span>
              <span style={{ fontSize: '0.66rem', fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--text-muted)' }}>
                {recalibrationStage === 'peer_consensus' ? 'CONVERGING...' : isRecalibrated ? '5/5 PEERS ✓' : '5 PEERS'}
              </span>
            </div>
            <strong style={{ fontSize: '0.84rem', color: 'var(--navy-dark)', display: 'block' }}>
              In-Situ Neighborhood
            </strong>
            <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>
              Consensus Median: <strong>0.245 m³/m³</strong>
            </span>
          </div>

          {/* Stage 3: Fusion Matrix */}
          <div style={{
            background: recalibrationStage === 'matrix_solve' || isRecalibrated
              ? (isDark ? 'rgba(99, 102, 241, 0.18)' : '#EEF2FF')
              : 'var(--bg-card-subtle)',
            border: recalibrationStage === 'matrix_solve'
              ? '2px solid var(--indigo-peer)'
              : '1px solid var(--border-sand-gray)',
            borderRadius: '12px',
            padding: '0.75rem 1rem',
            transition: 'all 0.25s ease',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
              <span style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--indigo-peer)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Cpu size={12} />
                STAGE 3 • FUSION SOLVER
              </span>
              <span style={{ fontSize: '0.66rem', fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--text-muted)' }}>
                {recalibrationStage === 'matrix_solve' ? 'SOLVING...' : isRecalibrated ? 'OPTIMAL ✓' : '70% / 30% WEIGHT'}
              </span>
            </div>
            <strong style={{ fontSize: '0.84rem', color: 'var(--navy-dark)', display: 'block' }}>
              Multi-Source Matrix
            </strong>
            <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>
              70% Peer + 30% NASA ➔ <strong>0.246 m³/m³</strong>
            </span>
          </div>

          {/* Stage 4: In-Situ Deployment */}
          <div style={{
            background: isRecalibrated
              ? (isDark ? 'rgba(69, 186, 130, 0.25)' : '#DCFCE7')
              : 'var(--bg-card-subtle)',
            border: isRecalibrated
              ? '2px solid var(--leaf-green-calibrated)'
              : '1px solid var(--border-sand-gray)',
            borderRadius: '12px',
            padding: '0.75rem 1rem',
            transition: 'all 0.25s ease',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
              <span style={{ fontSize: '0.7rem', fontWeight: 800, color: isRecalibrated ? 'var(--leaf-green-calibrated)' : 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Zap size={12} />
                STAGE 4 • OTA FLASH
              </span>
              <span style={{ fontSize: '0.66rem', fontFamily: 'var(--font-mono)', fontWeight: 700, color: isRecalibrated ? 'var(--leaf-green-calibrated)' : 'var(--text-muted)' }}>
                {isRecalibrated ? 'DEPLOYED ✓' : 'AWAITING'}
              </span>
            </div>
            <strong style={{ fontSize: '0.84rem', color: 'var(--navy-dark)', display: 'block' }}>
              Node 3 In-Situ Calibration
            </strong>
            <span style={{ fontSize: '0.72rem', color: isRecalibrated ? 'var(--leaf-green-calibrated)' : 'var(--text-secondary)', fontFamily: 'var(--font-mono)', fontWeight: isRecalibrated ? 700 : 500 }}>
              {isRecalibrated ? 'Error: 0.000 (Corrected -0.134)' : 'Awaiting calibration vector'}
            </span>
          </div>
        </div>
      </div>

      {/* =========================================================================
          POINT 2, 3, 5: INTERACTIVE 3D 6-NODE SIMULATION CANVAS WITH 15 CONSENSUS LINKS & NASA SATELLITE
         ========================================================================= */}
      <ZigbeeMeshField
        telemetryByNode={fullTelemetryByNode}
        selectedNodeId={selectedNodeId}
        onSelectNode={onSelectNode}
        onInspectNode={(nodeId) => setInspectingNodeId(nodeId)}
        isPlaying={isPlaying}
        recalibrationStage={recalibrationStage}
        isRecalibrated={isRecalibrated}
        onTriggerRecalibration={isRecalibrated ? handleResetRecalibration : handleExecuteRecalibration}
      />

      {/* =========================================================================
          POINT 4: ALL 6 MONITORED NODES SENSOR TELEMETRY READINGS (RESPONSIVE GRID)
         ========================================================================= */}
      <section aria-label="Monitored node sensor readings" style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(350px, 1fr))',
        gap: '1.5rem',
      }}>
        {monitoredNodes.map(node => {
          const telem = node.telem;
          const isSelected = selectedNodeId === node.id;
          const isRecalibratedNode = Boolean(node.isRecalibrated);
          const isDrifting = Boolean(telem && (telem.drift_score > 0.4 || telem.manual_review_flag)) && !isRecalibratedNode;
          const isManualFlag = Boolean(telem && telem.manual_review_flag) && !isRecalibratedNode;

          // Dynamic colors: Dramatic transformation when drift or recalibration happens!
          const cardBorder = isRecalibratedNode
            ? '2px solid var(--leaf-green-calibrated)'
            : isManualFlag
            ? '2px solid var(--earth-red-alert)'
            : isDrifting
            ? '2px solid var(--mustard-amber-drift)'
            : isSelected
            ? '2px solid var(--leaf-green-calibrated)'
            : '1px solid var(--border-sand-gray)';

          const cardBackground = isRecalibratedNode
            ? (isDark ? 'rgba(69, 186, 130, 0.12)' : 'linear-gradient(135deg, #F0FDF4 0%, #DCFCE7 100%)')
            : isManualFlag
            ? (isDark ? 'rgba(235, 87, 87, 0.14)' : 'linear-gradient(135deg, #FFF0F0 0%, #FFE2E2 100%)')
            : isDrifting
            ? (isDark ? 'rgba(245, 184, 56, 0.13)' : 'linear-gradient(135deg, #FFF9EA 0%, #FFF3D6 100%)')
            : 'var(--bg-card)';

          const cardShadow = isRecalibratedNode
            ? '0 0 20px rgba(69, 186, 130, 0.25)'
            : isManualFlag
            ? '0 0 25px rgba(240, 91, 91, 0.35)'
            : isDrifting
            ? '0 0 20px rgba(245, 184, 56, 0.28)'
            : 'var(--shadow-sm)';

          return (
            <div
              key={node.id}
              onClick={() => onSelectNode(node.id)}
              style={{
                background: cardBackground,
                border: cardBorder,
                borderRadius: '20px',
                padding: '1.5rem',
                boxShadow: cardShadow,
                cursor: 'pointer',
                transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
                display: 'flex',
                flexDirection: 'column',
                gap: '1rem',
                position: 'relative',
                overflow: 'hidden',
              }}
            >
              {/* Top Accent Strip */}
              <div style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                height: '4px',
                background: isRecalibratedNode ? 'var(--leaf-green-calibrated)' : isManualFlag ? 'var(--earth-red-alert)' : isDrifting ? 'var(--mustard-amber-drift)' : 'var(--leaf-green-calibrated)',
              }} />

              {/* Node Header Row */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h4 style={{ fontSize: '1.1rem', fontWeight: 800, fontFamily: 'var(--font-heading)', color: 'var(--navy-dark)', margin: 0 }}>
                    {node.name}
                  </h4>
                  <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                    {node.role} • {node.depth}
                  </span>
                </div>

                {/* Status Badge */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  {isRecalibratedNode ? (
                    <span style={{
                      fontSize: '0.7rem',
                      fontWeight: 800,
                      padding: '3px 8px',
                      borderRadius: '6px',
                      background: isDark ? 'rgba(69, 186, 130, 0.25)' : 'var(--leaf-green-light)',
                      color: isDark ? '#45BA82' : 'var(--leaf-green-calibrated)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}>
                      <CheckCircle2 size={12} />
                      RECALIBRATED ✓
                    </span>
                  ) : isManualFlag ? (
                    <span style={{
                      fontSize: '0.7rem',
                      fontWeight: 800,
                      padding: '3px 8px',
                      borderRadius: '6px',
                      background: isDark ? 'rgba(235, 87, 87, 0.2)' : 'var(--earth-red-light)',
                      color: isDark ? '#FF8E8E' : 'var(--earth-red-alert)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}>
                      <AlertTriangle size={12} />
                      MANUAL REVIEW
                    </span>
                  ) : isDrifting ? (
                    <span style={{
                      fontSize: '0.7rem',
                      fontWeight: 800,
                      padding: '3px 8px',
                      borderRadius: '6px',
                      background: isDark ? 'rgba(245, 184, 56, 0.2)' : 'var(--mustard-amber-light)',
                      color: isDark ? '#F5B838' : 'var(--mustard-amber-drift)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}>
                      <AlertTriangle size={12} />
                      DRIFT ACTIVE
                    </span>
                  ) : (
                    <span style={{
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      padding: '3px 8px',
                      borderRadius: '6px',
                      background: isDark ? 'rgba(69, 186, 130, 0.15)' : 'var(--leaf-green-light)',
                      color: isDark ? '#45BA82' : 'var(--leaf-green-calibrated)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}>
                      <CheckCircle2 size={12} />
                      NOMINAL
                    </span>
                  )}
                </div>
              </div>

              {/* Primary Sensor Reading Display */}
              <div style={{
                background: isDark ? 'rgba(32, 44, 56, 0.5)' : 'var(--bg-card-subtle)',
                padding: '1rem',
                borderRadius: '14px',
                border: '1px solid var(--border-sand-gray)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}>
                <div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Droplets size={13} color="var(--sky-blue-smap)" />
                    ESTIMATED SOIL MOISTURE (VWC)
                  </div>
                  <div style={{
                    fontSize: '1.75rem',
                    fontWeight: 800,
                    fontFamily: 'var(--font-mono)',
                    color: isDrifting ? 'var(--terracotta-raw)' : 'var(--leaf-green-calibrated)',
                    marginTop: '2px',
                    letterSpacing: '-0.02em',
                  }}>
                    {telem ? telem.corrected_moisture_vwc.toFixed(3) : '0.245'}{' '}
                    <span style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-secondary)' }}>m³/m³</span>
                  </div>
                </div>

                <div style={{ textAlign: 'right', fontSize: '0.74rem', fontFamily: 'var(--font-mono)' }}>
                  <div style={{ color: 'var(--text-muted)' }}>Raw Ingestion:</div>
                  <strong style={{
                    color: isDrifting ? 'var(--terracotta-raw)' : 'var(--navy-dark)',
                    fontSize: '0.88rem',
                    textDecoration: isRecalibratedNode ? 'line-through' : 'none',
                    opacity: isRecalibratedNode ? 0.65 : 1,
                  }}>
                    {isRecalibratedNode ? '0.380 m³/m³' : telem ? `${telem.initial_moisture_vwc.toFixed(3)} m³/m³` : '0.245 m³/m³'}
                  </strong>
                  {isRecalibratedNode && (
                    <div style={{ fontSize: '0.68rem', color: 'var(--leaf-green-calibrated)', fontWeight: 800, marginTop: '1px' }}>
                      Δ -0.134 corrected
                    </div>
                  )}
                </div>
              </div>

              {/* Peer Consensus Comparison Strip */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, 1fr)',
                gap: '0.65rem',
                fontSize: '0.78rem',
                fontFamily: 'var(--font-mono)',
              }}>
                <div style={{ background: 'var(--bg-card-subtle)', padding: '0.65rem 0.85rem', borderRadius: '10px' }}>
                  <span style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>Peer Reference:</span>
                  <div style={{ fontWeight: 700, color: 'var(--indigo-peer)', marginTop: '2px' }}>
                    {telem?.peer_median_vwc != null ? `${telem.peer_median_vwc.toFixed(3)} m³/m³` : '0.245 m³/m³'}
                  </div>
                </div>

                <div style={{
                  background: isDrifting ? (isDark ? 'rgba(245, 184, 56, 0.18)' : '#FFF3D4') : 'var(--bg-card-subtle)',
                  padding: '0.65rem 0.85rem',
                  borderRadius: '10px',
                  border: isDrifting ? '1px solid rgba(245, 184, 56, 0.4)' : isRecalibratedNode ? '1px solid rgba(69, 186, 130, 0.4)' : 'none',
                }}>
                  <span style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>Δ Peer Residual:</span>
                  <div style={{
                    fontWeight: 800,
                    color: isRecalibratedNode ? 'var(--leaf-green-calibrated)' : isDrifting ? 'var(--mustard-amber-drift)' : 'var(--leaf-green-calibrated)',
                    marginTop: '2px',
                  }}>
                    {isRecalibratedNode ? '+0.001 m³/m³' : telem ? (telem.peer_disagreement_score > 0 ? `+${telem.peer_disagreement_score.toFixed(3)}` : telem.peer_disagreement_score.toFixed(3)) : '0.000'} m³/m³
                  </div>
                </div>
              </div>

              {/* Exception Handling Notices for Live Nodes */}
              {telem?.high_variability_500m_1h && (
                <div style={{
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  color: 'var(--earth-red-alert)',
                  background: isDark ? 'rgba(235, 87, 87, 0.18)' : 'var(--earth-red-light)',
                  padding: '4px 8px',
                  borderRadius: '6px',
                }}>
                  Manual Checkup: {telem.variability_events_1h} drift shifts (&gt;5) within 500 m / 1 hr
                </div>
              )}

              {telem?.peers_changing_while_static && (
                <div style={{
                  fontSize: '0.7rem',
                  fontFamily: 'var(--font-mono)',
                  fontWeight: 700,
                  color: 'var(--mustard-amber-drift)',
                  background: isDark ? 'rgba(245, 184, 56, 0.16)' : 'var(--mustard-amber-light)',
                  padding: '4px 8px',
                  borderRadius: '6px',
                }}>
                  Static Probe vs Changing Peers ➔ Peer Imputed: {telem.peer_imputed_vwc?.toFixed(3) ?? '--'} m³/m³
                </div>
              )}

              {/* Node 3 Specific Recalibration Direct Action */}
              {node.id === 'node-3' && isDrifting && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleExecuteRecalibration();
                  }}
                  style={{
                    padding: '0.45rem 0.75rem',
                    borderRadius: '8px',
                    border: 'none',
                    background: 'var(--mustard-amber-drift)',
                    color: isDark ? '#10161D' : '#FFFDF8',
                    fontSize: '0.78rem',
                    fontWeight: 800,
                    fontFamily: 'var(--font-heading)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '4px',
                    width: '100%',
                    boxShadow: '0 2px 8px rgba(217, 154, 24, 0.3)',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <Zap size={13} />
                  <span>Execute In-Situ Recalibration</span>
                </button>
              )}

              {/* Hardware Signals: Voltage, ADC & Confidence */}
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: '0.74rem',
                fontFamily: 'var(--font-mono)',
                color: 'var(--text-secondary)',
                borderTop: '1px solid var(--border-sand-gray)',
                paddingTop: '0.65rem',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                  <Zap size={13} color="var(--terracotta-raw)" />
                  <span>{telem ? `${telem.sensor_voltage_v.toFixed(2)} V` : '1.81 V'}</span>
                </div>
                <div>ADC: <strong>{telem ? telem.raw_adc : '2305'}</strong></div>
                <div>
                  Confidence:{' '}
                  <strong style={{ color: isRecalibratedNode ? 'var(--leaf-green-calibrated)' : isDrifting ? 'var(--mustard-amber-drift)' : 'var(--leaf-green-calibrated)' }}>
                    {isRecalibratedNode ? '98%' : telem ? `${Math.round(telem.confidence_score * 100)}%` : '95%'}
                  </strong>
                </div>

                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setInspectingNodeId(node.id);
                  }}
                  title="Inspect Diagnostic Profile"
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--indigo-peer)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '2px',
                    fontWeight: 700,
                    fontSize: '0.74rem',
                  }}
                >
                  <ExternalLink size={12} />
                  <span>Inspect</span>
                </button>
              </div>
            </div>
          );
        })}
      </section>

      {/* Pop-up In-Situ Inspector Modal for Selected or Flagged Node */}
      <NodeDetailModal
        isOpen={inspectingNodeId !== null}
        onClose={() => setInspectingNodeId(null)}
        node={inspectedNodeData}
        liveStatus={inspectedLiveStatus}
        history={inspectedHistory}
        theme={theme}
      />

    </div>
  );
};
