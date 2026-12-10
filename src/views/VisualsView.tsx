import React, { useState, useEffect, useMemo, useRef } from 'react';
import type { CanonicalTelemetry } from '../types/telemetry';
import { ZigbeeMeshField } from '../components/visual/ZigbeeMeshField';
import { NodeDetailModal, type NodeModalData } from '../components/common/NodeDetailModal';
import {
  TelemetryApiClient,
  DEFAULT_API_CONFIG,
  toFrontendNodeId,
  toBackendNodeId,
  type BackendNodeStatus,
  type BackendTelemetryRecord,
} from '../services/apiAdapter';
import { Radio, Droplets, Zap, ExternalLink, Activity, CheckCircle2, AlertTriangle, RotateCcw, RefreshCw } from 'lucide-react';

interface VisualsViewProps {
  telemetryDataset: CanonicalTelemetry[];
  selectedNodeId: string;
  onSelectNode: (nodeId: string) => void;
  isUsingLiveBackend?: boolean;
  liveOnlineCount?: number;
  theme?: 'light' | 'dark';
}

const NODE_META_MAP: Record<string, { backendId: string; name: string; role: string; location: string; depthCm: number; soilLayer: 'topsoil' | 'rootzone' | 'deep' }> = {
  'node-1': { backendId: 'NODE_01', name: 'Node 1', role: 'Coordinator Gateway (ESP32-C6)', location: 'Plot A • North Corner', depthCm: 10, soilLayer: 'topsoil' },
  'node-2': { backendId: 'NODE_02', name: 'Node 2', role: 'Router A Relay (ESP32-C6)', location: 'Plot A • Central Zone', depthCm: 20, soilLayer: 'rootzone' },
  'node-3': { backendId: 'NODE_03', name: 'Node 3', role: 'End Device A (ESP32-C6)', location: 'Plot A • South Incline', depthCm: 10, soilLayer: 'topsoil' },
  'node-4': { backendId: 'NODE_04', name: 'Node 4', role: 'Router B Backup Gateway', location: 'Plot B • East Border', depthCm: 30, soilLayer: 'deep' },
  'node-5': { backendId: 'NODE_05', name: 'Node 5', role: 'Router C Cross-Mesh Relay', location: 'Plot B • Irrigation Canal', depthCm: 10, soilLayer: 'topsoil' },
  'node-6': { backendId: 'NODE_06', name: 'Node 6', role: 'End Device B Deep Probe', location: 'Plot B • South Border', depthCm: 20, soilLayer: 'rootzone' },
};

export const VisualsView: React.FC<VisualsViewProps> = ({
  selectedNodeId,
  onSelectNode,
  theme = 'light',
}) => {
  const isDark = theme === 'dark';
  const [activeLayer, setActiveLayer] = useState<'all' | 'topsoil' | 'rootzone' | 'deep'>('all');
  const [inspectingNodeId, setInspectingNodeId] = useState<string | null>(null);
  const [backendNodes, setBackendNodes] = useState<Record<string, BackendNodeStatus>>({});
  const [inspectedHistory, setInspectedHistory] = useState<BackendTelemetryRecord[]>([]);
  const [externalCtx, setExternalCtx] = useState<{
    precipitation_mm?: number;
    temperature_c?: number;
    smap_surface_vwc?: number | null;
    nasa_surface_vwc?: number | null;
    location_label?: string;
  }>({});

  // Live Recalibration State
  const [recalibrationStage, setRecalibrationStage] = useState<'idle' | 'satellite_sync' | 'peer_consensus' | 'matrix_solve' | 'recalibrated'>('idle');
  const [isRecalibrated, setIsRecalibrated] = useState<boolean>(false);
  const [recalibrationMsg, setRecalibrationMsg] = useState<string | null>(null);
  const [recalTargetId, setRecalTargetId] = useState<string | undefined>(undefined);
  const recalTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const apiClient = useMemo(() => new TelemetryApiClient(DEFAULT_API_CONFIG), []);

  const clearTimers = () => {
    recalTimersRef.current.forEach(t => clearTimeout(t));
    recalTimersRef.current = [];
  };

  useEffect(() => () => clearTimers(), []);

  const isPollingNodesRef = useRef<boolean>(false);

  const pollBackend = async () => {
    if (isPollingNodesRef.current) return;
    isPollingNodesRef.current = true;
    try {
      const nodesRes = await apiClient.fetchAllNodes();
      if (nodesRes.success && nodesRes.nodes) {
        const map: Record<string, BackendNodeStatus> = {};
        nodesRes.nodes.forEach(n => {
          const frontendId = toFrontendNodeId(n.node_id);
          map[frontendId] = n;
        });
        setBackendNodes(map);

        const anyManualApplied = Object.values(map).some(
          n => n.is_online && n.latest_telemetry?.reason_code === 'USER_TRIGGERED_CONSENSUS_NASA_RECALIBRATED'
        );
        if (anyManualApplied && recalibrationStage === 'idle') {
          setIsRecalibrated(true);
        }
      }
    } finally {
      isPollingNodesRef.current = false;
    }
  };

  // Independent fast polling for live hardware nodes (every 1.5s, never blocked by NASA fetch)
  useEffect(() => {
    let mounted = true;
    const runPoll = async () => {
      if (!mounted) return;
      await pollBackend();
    };
    runPoll();
    const timer = setInterval(runPoll, 1000);
    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, [apiClient]);

  // Independent slower polling for NASA area reference (once immediately + every 60s)
  useEffect(() => {
    let mounted = true;
    const loadExt = async () => {
      const extRes = await apiClient.fetchExternalContext().catch(() => ({ success: false, data: undefined }));
      if (!mounted || !extRes.success || !extRes.data) return;
      setExternalCtx({
        precipitation_mm: extRes.data.weather?.precipitation_mm_day ?? 0,
        temperature_c: extRes.data.weather?.temperature_c ?? 21.5,
        smap_surface_vwc: extRes.data.smap?.latest_surface_vwc ?? null,
        nasa_surface_vwc: extRes.data.weather?.nasa_surface_vwc ?? extRes.data.smap?.latest_surface_vwc ?? null,
        location_label: extRes.data.coordinates?.description ?? extRes.data.weather?.location_label,
      });
    };
    loadExt();
    const extTimer = setInterval(loadExt, 60000);
    return () => {
      mounted = false;
      clearInterval(extTimer);
    };
  }, [apiClient]);

  // Fetch history when opening inspector modal
  useEffect(() => {
    if (!inspectingNodeId) {
      setInspectedHistory([]);
      return;
    }
    const backendId = toBackendNodeId(inspectingNodeId);
    let mounted = true;
    apiClient.fetchNodeHistory(backendId, 50).then(res => {
      if (mounted && res.success && res.history) {
        setInspectedHistory(res.history);
      }
    });
    return () => { mounted = false; };
  }, [inspectingNodeId, apiClient]);

  // ONLY include nodes that are CURRENTLY LIVE (is_online === true)
  const liveTelemetryByNode: Record<string, CanonicalTelemetry> = useMemo(() => {
    const map: Record<string, CanonicalTelemetry> = {};
    Object.entries(backendNodes).forEach(([frontendId, bNode]) => {
      if (bNode.is_online && bNode.latest_telemetry) {
        map[frontendId] = TelemetryApiClient.mapBackendRecordToCanonical(
          bNode.latest_telemetry,
          true,
          {
            precipitation_mm: externalCtx.precipitation_mm,
            temperature_c: externalCtx.temperature_c,
            smap_surface_vwc: externalCtx.nasa_surface_vwc ?? externalCtx.smap_surface_vwc,
          }
        );
      }
    });
    return map;
  }, [backendNodes, externalCtx]);

  const liveNodeEntries = useMemo(() => {
    return Object.entries(liveTelemetryByNode)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([id, telem]) => {
        const meta = NODE_META_MAP[id] || {
          backendId: id.toUpperCase().replace('-', '_'),
          name: id.toUpperCase(),
          role: 'Live ESP32-C6 Sensor Node',
          location: externalCtx.location_label || 'Active Field Plot',
          depthCm: 15,
          soilLayer: 'topsoil' as const,
        };
        return { id, ...meta, telem, bStatus: backendNodes[id] };
      });
  }, [liveTelemetryByNode, backendNodes, externalCtx.location_label]);

  const visibleLiveCards = useMemo(() => {
    if (activeLayer === 'all') return liveNodeEntries;
    return liveNodeEntries.filter(n => n.soilLayer === activeLayer);
  }, [liveNodeEntries, activeLayer]);

  const effectiveSelectedNodeId = useMemo(() => {
    if (liveTelemetryByNode[selectedNodeId]) return selectedNodeId;
    return liveNodeEntries[0]?.id || selectedNodeId;
  }, [liveTelemetryByNode, liveNodeEntries, selectedNodeId]);

  const handleRecalibrateLive = async (specificFrontendId?: string) => {
    clearTimers();
    setRecalibrationStage('satellite_sync');
    setIsRecalibrated(false);
    setRecalibrationMsg(null);

    const backendTarget = specificFrontendId ? toBackendNodeId(specificFrontendId) : undefined;
    const res = await apiClient.recalibrateLiveNodes(backendTarget);

    if (res.success && res.recalibrated && res.recalibrated.length > 0) {
      const first = res.recalibrated[0];
      const targetFront = toFrontendNodeId(first.node_id);
      setRecalTargetId(targetFront);
      setRecalibrationMsg(
        `Recalibrated ${first.node_id}: raw ${first.old_vwc.toFixed(3)} ➔ ${first.target_ref_vwc.toFixed(3)} m³/m³ (offset b̂ = ${first.offset_b_hat >= 0 ? '+' : ''}${first.offset_b_hat.toFixed(3)}${res.nasa_ref_vwc != null ? `, NASA Area Ref = ${res.nasa_ref_vwc.toFixed(3)}` : ''}).`
      );
    } else if (res.success) {
      setRecalibrationMsg('Live nodes are already aligned within consensus tolerance.');
    } else {
      setRecalibrationMsg(`Recalibration failed: ${res.error || 'Backend error'}`);
    }

    const t1 = setTimeout(() => setRecalibrationStage('peer_consensus'), 900);
    const t2 = setTimeout(() => setRecalibrationStage('matrix_solve'), 1800);
    const t3 = setTimeout(() => {
      setRecalibrationStage('recalibrated');
      setIsRecalibrated(true);
      pollBackend();
    }, 2600);
    recalTimersRef.current = [t1, t2, t3];
  };

  const handleResetRecalibration = async () => {
    clearTimers();
    await apiClient.resetLiveRecalibration();
    setRecalibrationStage('idle');
    setIsRecalibrated(false);
    setRecalibrationMsg(null);
    setRecalTargetId(undefined);
    await pollBackend();
  };

  // Modal inspection data
  const inspectedBackend = inspectingNodeId ? backendNodes[inspectingNodeId] || null : null;
  const inspectedModalData: NodeModalData | null = useMemo(() => {
    if (!inspectingNodeId) return null;
    const meta = NODE_META_MAP[inspectingNodeId] || {
      backendId: toBackendNodeId(inspectingNodeId),
      name: inspectingNodeId.toUpperCase(),
      role: 'Live Sensor Node',
      location: 'Field Plot',
      depthCm: 15,
      soilLayer: 'topsoil' as const,
    };
    const telem = liveTelemetryByNode[inspectingNodeId];
    const isOnline = inspectedBackend?.is_online ?? false;
    const isReview = Boolean(telem && (telem.drift_score > 0.4 || telem.manual_review_flag));

    return {
      id: inspectingNodeId,
      name: meta.name,
      role: meta.role,
      status: isReview ? 'review' : 'healthy',
      statusText: isOnline ? (isReview ? 'Drift / Manual review' : 'Live & Healthy') : 'Offline',
      value: telem ? telem.corrected_moisture_vwc : 0,
      confidence: telem ? Math.round(telem.confidence_score * 100) : 0,
      updatedAgo: inspectedBackend?.seconds_since_last_seen != null ? `${inspectedBackend.seconds_since_last_seen}s ago` : 'Live',
      location: meta.location,
      depth: `${meta.depthCm} cm (${meta.soilLayer})`,
      isLivePhysicalNode: true,
      raw_adc: telem?.raw_adc ?? null,
      filtered_adc: telem?.filtered_adc ?? null,
      sensor_voltage_v: telem?.sensor_voltage_v ?? null,
      total_readings: inspectedBackend?.total_readings ?? 0,
      last_seen: inspectedBackend?.last_seen ?? telem?.timestamp_utc ?? null,
    };
  }, [inspectingNodeId, backendNodes, liveTelemetryByNode, inspectedBackend]);

  return (
    <div style={{ maxWidth: '1440px', margin: '0 auto', padding: '0 0.5rem', display: 'flex', flexDirection: 'column', gap: '1.75rem' }}>
      
      {/* Header Section with Live Node Count & Recalibrate Control */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '1.25rem',
        background: 'var(--bg-card)',
        padding: '1.65rem 2rem',
        borderRadius: '20px',
        border: '1px solid var(--border-sand-gray)',
        boxShadow: 'var(--shadow-sm)',
      }}>
        <div>
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            background: liveNodeEntries.length > 0
              ? (isDark ? 'rgba(69, 186, 130, 0.2)' : 'var(--leaf-green-light)')
              : (isDark ? 'rgba(245, 184, 56, 0.2)' : 'var(--mustard-amber-light)'),
            color: liveNodeEntries.length > 0 ? 'var(--leaf-green-calibrated)' : 'var(--mustard-amber-drift)',
            padding: '4px 10px',
            borderRadius: '999px',
            fontSize: '0.68rem',
            fontWeight: 800,
            fontFamily: 'var(--font-mono)',
            textTransform: 'uppercase',
            letterSpacing: '0.08em',
            marginBottom: '0.65rem',
          }}>
            <Activity size={14} />
            <span>
              {liveNodeEntries.length > 0
                ? `${liveNodeEntries.length} LIVE HARDWARE NODE${liveNodeEntries.length === 1 ? '' : 'S'} STREAMING`
                : '0 LIVE NODES ONLINE • WAITING FOR ESP32 STREAM'}
            </span>
          </div>
          <h2 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--navy-dark)', fontFamily: 'var(--font-heading)', margin: '0 0 0.35rem 0', letterSpacing: '-0.02em', lineHeight: 1.2 }}>
            Live Physical Node Visuals &amp; In-Situ Recalibration
          </h2>
          <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', margin: 0, maxWidth: '740px', lineHeight: 1.5 }}>
            Displays strictly currently online ESP32 nodes ({liveNodeEntries.map(n => n.backendId).join(', ') || 'none'}). Hover any node to view live readings or recalibrate outlier sensors against peer + NASA area reference.
          </p>
        </div>

        {/* Live Action Controls: Recalibrate Button + Layer Filters */}
        <div style={{ display: 'flex', gap: '0.65rem', alignItems: 'center', flexWrap: 'wrap' }}>
          {liveNodeEntries.length > 0 && (
            <>
              <button
                onClick={() => handleRecalibrateLive()}
                disabled={recalibrationStage !== 'idle' && recalibrationStage !== 'recalibrated'}
                style={{
                  padding: '0.55rem 1.15rem',
                  borderRadius: '10px',
                  border: 'none',
                  background: isRecalibrated ? 'var(--leaf-green-calibrated)' : 'var(--mustard-amber-drift)',
                  color: isDark ? '#10161D' : '#FFFDF8',
                  fontWeight: 800,
                  fontSize: '0.82rem',
                  fontFamily: 'var(--font-heading)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  boxShadow: 'var(--shadow-sm)',
                }}
              >
                {recalibrationStage !== 'idle' && recalibrationStage !== 'recalibrated' ? (
                  <RefreshCw size={14} className="animate-spin" />
                ) : (
                  <Zap size={14} />
                )}
                <span>
                  {recalibrationStage !== 'idle' && recalibrationStage !== 'recalibrated'
                    ? 'Recalibrating...'
                    : isRecalibrated
                      ? 'Re-Run Recalibration'
                      : '⚡ Recalibrate Live Nodes'}
                </span>
              </button>

              {isRecalibrated && (
                <button
                  onClick={handleResetRecalibration}
                  style={{
                    padding: '0.55rem 0.95rem',
                    borderRadius: '10px',
                    border: '1px solid var(--border-sand-dark)',
                    background: 'var(--bg-card-subtle)',
                    color: 'var(--navy-dark)',
                    fontWeight: 700,
                    fontSize: '0.8rem',
                    fontFamily: 'var(--font-heading)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                  }}
                >
                  <RotateCcw size={13} />
                  <span>Reset</span>
                </button>
              )}
            </>
          )}

          <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
            {(['all', 'topsoil', 'rootzone', 'deep'] as const).map(layer => {
              const isActive = activeLayer === layer;
              return (
                <button
                  key={layer}
                  onClick={() => setActiveLayer(layer)}
                  style={{
                    padding: '0.45rem 0.8rem',
                    borderRadius: '10px',
                    border: '1px solid',
                    borderColor: isActive ? 'var(--indigo-peer)' : 'var(--border-sand-gray)',
                    background: isActive ? 'var(--indigo-peer)' : (isDark ? 'var(--bg-card-subtle)' : 'var(--bg-card)'),
                    color: isActive ? '#FFFFFF' : 'var(--navy-dark)',
                    fontSize: '0.74rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {layer === 'all' ? 'ALL' : layer.toUpperCase()}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Live Recalibration Result Feedback */}
      {recalibrationMsg && (
        <div style={{
          background: isDark ? 'rgba(69, 186, 130, 0.14)' : 'var(--leaf-green-light)',
          border: '1.5px solid var(--leaf-green-calibrated)',
          color: 'var(--navy-dark)',
          borderRadius: '14px',
          padding: '0.85rem 1.25rem',
          fontSize: '0.82rem',
          fontFamily: 'var(--font-mono)',
          fontWeight: 600,
          display: 'flex',
          alignItems: 'center',
          gap: '0.55rem',
        }}>
          <CheckCircle2 size={16} color="var(--leaf-green-calibrated)" />
          <span>{recalibrationMsg}</span>
        </div>
      )}

      {/* Strictly Live 3D Field Canvas (Only currently online nodes rendered) */}
      <ZigbeeMeshField
        telemetryByNode={liveTelemetryByNode}
        selectedNodeId={effectiveSelectedNodeId}
        onSelectNode={onSelectNode}
        onInspectNode={(nodeId) => setInspectingNodeId(nodeId)}
        isPlaying={liveNodeEntries.length > 0}
        liveOnly={true}
        nasaSurfaceVwc={externalCtx.nasa_surface_vwc ?? externalCtx.smap_surface_vwc}
        recalibrationTargetId={recalTargetId}
        recalibrationStage={recalibrationStage}
        isRecalibrated={isRecalibrated}
        onTriggerRecalibration={liveNodeEntries.length > 0 ? () => handleRecalibrateLive() : undefined}
      />

      {/* Live Node Cards (ONLY shows nodes that are actually live right now) */}
      {visibleLiveCards.length > 0 ? (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))',
          gap: '1.5rem',
        }}>
          {visibleLiveCards.map((node) => {
            const telem = node.telem;
            const isSelected = node.id === effectiveSelectedNodeId;
            const isCalibrated = telem.calibration_action === 'applied';
            const isDrifting = (telem.drift_score > 0.4 || telem.manual_review_flag) && !isCalibrated;

            return (
              <div
                key={node.id}
                onClick={() => onSelectNode(node.id)}
                style={{
                  background: 'var(--bg-card)',
                  border: `2px solid ${isCalibrated ? 'var(--leaf-green-calibrated)' : isSelected ? (isDark ? '#45BA82' : 'var(--indigo-peer)') : isDrifting ? 'var(--mustard-amber-drift)' : 'var(--border-sand-gray)'}`,
                  borderRadius: '20px',
                  padding: '1.5rem 1.65rem',
                  boxShadow: isSelected ? 'var(--shadow-md)' : 'var(--shadow-sm)',
                  cursor: 'pointer',
                  transition: 'all 0.22s ease',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.9rem',
                }}
              >
                {/* Header */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <div style={{
                      width: '38px',
                      height: '38px',
                      borderRadius: '10px',
                      background: isSelected ? (isDark ? '#45BA82' : 'var(--indigo-peer)') : 'var(--bg-card-subtle)',
                      color: isSelected ? '#FFFFFF' : 'var(--navy-dark)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                      <Radio size={18} />
                    </div>
                    <div>
                      <h4 style={{ fontSize: '1.05rem', fontWeight: 800, fontFamily: 'var(--font-heading)', color: 'var(--navy-dark)', margin: 0 }}>
                        {node.name}
                      </h4>
                      <span style={{ fontSize: '0.73rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                        {node.backendId} • {node.depthCm} cm ({node.soilLayer})
                      </span>
                    </div>
                  </div>

                  <span style={{
                    fontSize: '0.68rem',
                    fontWeight: 800,
                    padding: '3px 9px',
                    borderRadius: '999px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    background: isCalibrated
                      ? 'var(--leaf-green-light)'
                      : isDrifting
                        ? 'var(--mustard-amber-light)'
                        : 'var(--leaf-green-light)',
                    color: isCalibrated
                      ? 'var(--leaf-green-calibrated)'
                      : isDrifting
                        ? 'var(--mustard-amber-drift)'
                        : 'var(--leaf-green-calibrated)',
                  }}>
                    {isDrifting ? <AlertTriangle size={11} /> : <CheckCircle2 size={11} />}
                    {isCalibrated ? 'LIVE • RECALIBRATED ✓' : isDrifting ? 'LIVE • DRIFT / REVIEW' : 'LIVE • ONLINE'}
                  </span>
                </div>

                {/* Live Sensor Readout Box */}
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '0.75rem',
                  background: isDark ? 'rgba(32, 44, 56, 0.5)' : 'var(--bg-card-subtle)',
                  padding: '0.9rem 1rem',
                  borderRadius: '12px',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '0.76rem',
                }}>
                  <div>
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.68rem' }}>Calibrated VWC:</span>
                    <div style={{ fontWeight: 800, fontSize: '1.15rem', color: isDrifting ? 'var(--terracotta-raw)' : 'var(--leaf-green-calibrated)' }}>
                      {telem.corrected_moisture_vwc.toFixed(3)} m³/m³
                    </div>
                  </div>
                  <div>
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.68rem' }}>Raw Sensor VWC / Volt:</span>
                    <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--navy-dark)', marginTop: '2px' }}>
                      {telem.initial_moisture_vwc.toFixed(3)} m³/m³ ({telem.sensor_voltage_v.toFixed(2)} V)
                    </div>
                  </div>
                  <div>
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.68rem' }}>Raw ADC / Filtered:</span>
                    <div style={{ fontWeight: 700, color: 'var(--navy-dark)' }}>
                      {telem.raw_adc} / {telem.filtered_adc.toFixed(1)}
                    </div>
                  </div>
                  <div>
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.68rem' }}>Peer Ref / Δ Peer:</span>
                    <div style={{ fontWeight: 700, color: isDrifting ? 'var(--mustard-amber-drift)' : 'var(--indigo-peer)' }}>
                      {telem.peer_median_vwc.toFixed(3)} ({telem.peer_disagreement_score >= 0 ? '+' : ''}{telem.peer_disagreement_score.toFixed(3)})
                    </div>
                  </div>
                </div>

                {/* Per-Node Recalibrate + Footer Info */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.74rem', fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Droplets size={13} color="var(--sky-blue-smap)" />
                    {node.bStatus?.seconds_since_last_seen != null ? `Updated ${node.bStatus.seconds_since_last_seen}s ago` : 'Live'}
                  </span>

                  <span>
                    Conf: <strong>{Math.round(telem.confidence_score * 100)}%</strong>
                    {telem.offset_b_hat ? ` • b̂=${telem.offset_b_hat >= 0 ? '+' : ''}${telem.offset_b_hat.toFixed(3)}` : ''}
                  </span>

                  <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRecalibrateLive(node.id);
                      }}
                      style={{
                        background: isDark ? 'rgba(245, 184, 56, 0.16)' : 'var(--mustard-amber-light)',
                        border: '1px solid var(--mustard-amber-drift)',
                        color: 'var(--mustard-amber-drift)',
                        borderRadius: '6px',
                        padding: '3px 8px',
                        fontWeight: 700,
                        fontSize: '0.72rem',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '3px',
                      }}
                    >
                      <Zap size={11} />
                      <span>Recalibrate</span>
                    </button>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setInspectingNodeId(node.id);
                      }}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'var(--indigo-peer)',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '3px',
                        fontSize: '0.74rem',
                      }}
                    >
                      <ExternalLink size={12} />
                      <span>Inspect</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="card" style={{ padding: '2rem', textAlign: 'center', borderRadius: '18px', border: '1px solid var(--border-sand-gray)', background: 'var(--bg-card)', color: 'var(--text-secondary)' }}>
          No live nodes are currently transmitting to the backend gateway (`is_online = true`). Power on your ESP32 Wi-Fi nodes to see their real-time visuals here.
        </div>
      )}

      {/* Diagnostic Inspector Modal */}
      <NodeDetailModal
        isOpen={inspectingNodeId !== null}
        onClose={() => setInspectingNodeId(null)}
        node={inspectedModalData}
        liveStatus={inspectedBackend}
        history={inspectedHistory}
        theme={theme}
      />
    </div>
  );
};
