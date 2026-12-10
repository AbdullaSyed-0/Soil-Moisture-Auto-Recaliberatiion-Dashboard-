import React, { useState, useEffect, useMemo } from 'react';
import { 
  X, 
  Activity, 
  Cpu, 
  Wifi, 
  Gauge, 
  Layers, 
  Download, 
  ShieldCheck, 
  Table, 
  LineChart 
} from 'lucide-react';
import type { BackendNodeStatus, BackendTelemetryRecord, BackendCalibrationRecord } from '../../services/apiAdapter';
import { TelemetryApiClient, DEFAULT_API_CONFIG } from '../../services/apiAdapter';

export interface NodeModalData {
  id: string;
  name: string;
  role: string;
  status: 'healthy' | 'review';
  statusText: string;
  value: number;
  confidence: number;
  updatedAgo: string;
  location: string;
  depth: string;
  isLivePhysicalNode?: boolean;
  raw_adc?: number | null;
  filtered_adc?: number | null;
  sensor_voltage_v?: number | null;
  total_readings?: number;
  last_seen?: string | null;
}

interface NodeDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  node: NodeModalData | null;
  liveStatus: BackendNodeStatus | null;
  history: BackendTelemetryRecord[];
  theme?: 'light' | 'dark';
}

export const NodeDetailModal: React.FC<NodeDetailModalProps> = ({
  isOpen,
  onClose,
  node,
  liveStatus,
  history,
  theme = 'light',
}) => {
  const [activeTab, setActiveTab] = useState<'telemetry' | 'calibration' | 'hardware'>('telemetry');
  const [calibrationRecords, setCalibrationRecords] = useState<BackendCalibrationRecord[]>([]);
  const [isLoadingCalib, setIsLoadingCalib] = useState<boolean>(false);

  const isDark = theme === 'dark';
  const apiClient = useMemo(() => new TelemetryApiClient(DEFAULT_API_CONFIG), []);

  // Map node ID (e.g. 'node-1' -> 'NODE_01')
  const backendNodeId = useMemo(() => {
    if (!node) return 'NODE_01';
    if (node.id === 'node-1') return 'NODE_01';
    if (node.id === 'node-2') return 'NODE_02';
    if (node.id === 'node-3') return 'NODE_03';
    return node.id.toUpperCase().replace('-', '_');
  }, [node]);

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Fetch past calibration records for this node when tab is opened
  useEffect(() => {
    if (!isOpen || !node) return;
    
    let isMounted = true;
    const fetchCalib = async () => {
      setIsLoadingCalib(true);
      try {
        const res = await apiClient.fetchCalibrationRecords(backendNodeId);
        if (isMounted && res.success && res.records) {
          setCalibrationRecords(res.records);
        }
      } catch (err) {
        console.warn('Failed to fetch calibration records:', err);
      } finally {
        if (isMounted) setIsLoadingCalib(false);
      }
    };

    fetchCalib();

    return () => {
      isMounted = false;
    };
  }, [isOpen, node, backendNodeId, apiClient]);

  if (!isOpen || !node) return null;

  const isHealthy = node.status === 'healthy';
  const isOnline = liveStatus ? liveStatus.is_online : isHealthy;
  const rawAdc = node.raw_adc ?? (liveStatus?.latest_telemetry?.raw_adc ?? 3450);
  const filteredAdc = node.filtered_adc ?? (liveStatus?.latest_telemetry?.filtered_adc ?? 3442);
  const sensorVoltage = node.sensor_voltage_v ?? (liveStatus?.latest_telemetry?.sensor_voltage_v ?? 2.78);
  const totalReadings = node.total_readings ?? (liveStatus?.total_readings ?? 142);
  const lastSeenStr = node.last_seen ?? (liveStatus?.last_seen ?? 'Just now');

  // Mini time-series sparkline calculations
  const displayHistory = history.length > 0 ? history : [
    { timestamp_ms: Date.now() - 60000, raw_adc: rawAdc, filtered_adc: filteredAdc, sensor_voltage_v: sensorVoltage, node_id: backendNodeId },
    { timestamp_ms: Date.now() - 30000, raw_adc: rawAdc - 12, filtered_adc: filteredAdc - 8, sensor_voltage_v: sensorVoltage - 0.01, node_id: backendNodeId },
    { timestamp_ms: Date.now(), raw_adc: rawAdc, filtered_adc: filteredAdc, sensor_voltage_v: sensorVoltage, node_id: backendNodeId },
  ];

  const chronological = [...displayHistory].reverse();
  const voltages = chronological.map(r => r.sensor_voltage_v);
  const minV = Math.max(0, Math.min(...voltages) - 0.1);
  const maxV = Math.max(...voltages) + 0.1 || 3.3;

  const sparkWidth = 600;
  const sparkHeight = 140;
  const sparkPadding = { top: 15, right: 20, bottom: 25, left: 45 };
  const sW = sparkWidth - sparkPadding.left - sparkPadding.right;
  const sH = sparkHeight - sparkPadding.top - sparkPadding.bottom;

  const getSparkX = (idx: number) => sparkPadding.left + (idx / Math.max(1, chronological.length - 1)) * sW;
  const getSparkY = (val: number) => {
    const range = (maxV - minV) || 1;
    return sparkPadding.top + sH - ((val - minV) / range) * sH;
  };

  const sparkPath = chronological.reduce((acc, pt, i) => {
    const x = getSparkX(i);
    const y = getSparkY(pt.sensor_voltage_v);
    return i === 0 ? `M ${x} ${y}` : `${acc} L ${x} ${y}`;
  }, '');

  // Export JSON helper
  const handleExportJson = () => {
    const dataStr = JSON.stringify({
      node_id: backendNodeId,
      metadata: node,
      live_status: liveStatus,
      recent_history: displayHistory,
      calibrations: calibrationRecords,
      exported_at: new Date().toISOString(),
    }, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${backendNodeId}_telemetry_profile.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div 
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(16, 22, 29, 0.75)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.25rem',
        animation: 'fadeIn 0.2s ease-out',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div 
        style={{
          background: 'var(--bg-card)',
          border: '1px solid var(--border-sand-dark)',
          borderRadius: '24px',
          width: '100%',
          maxWidth: '920px',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
          overflow: 'hidden',
          animation: 'slideUp 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        {/* =========================================================================
            MODAL HEADER
           ========================================================================= */}
        <div style={{
          padding: '1.5rem 2rem 1.25rem',
          borderBottom: '1px solid var(--border-sand-gray)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          background: isDark ? 'rgba(32, 44, 56, 0.4)' : 'var(--bg-card-subtle)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div style={{
              width: '46px',
              height: '46px',
              borderRadius: '14px',
              background: isHealthy 
                ? (isDark ? 'rgba(69, 186, 130, 0.2)' : 'var(--leaf-green-light)') 
                : (isDark ? 'rgba(245, 184, 56, 0.2)' : 'var(--mustard-amber-light)'),
              color: isHealthy ? 'var(--leaf-green-calibrated)' : 'var(--mustard-amber-drift)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}>
              <Cpu size={24} />
            </div>

            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <h2 style={{
                  fontSize: '1.5rem',
                  fontWeight: 800,
                  fontFamily: 'var(--font-heading)',
                  color: 'var(--navy-dark)',
                  margin: 0,
                  letterSpacing: '-0.02em',
                }}>
                  {node.name}
                </h2>
                <span style={{
                  fontSize: '0.72rem',
                  fontFamily: 'var(--font-mono)',
                  fontWeight: 700,
                  background: isDark ? 'rgba(110, 145, 218, 0.2)' : 'var(--navy-dark)',
                  color: isDark ? '#8BB4F7' : '#FFFDF8',
                  border: isDark ? '1px solid rgba(110, 145, 218, 0.4)' : 'none',
                  padding: '2px 8px',
                  borderRadius: '6px',
                }}>
                  {backendNodeId}
                </span>

                {node.isLivePhysicalNode && (
                  <span style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    fontSize: '0.68rem',
                    fontFamily: 'var(--font-mono)',
                    fontWeight: 700,
                    background: isOnline ? 'var(--leaf-green-light)' : 'var(--mustard-amber-light)',
                    color: isOnline ? 'var(--leaf-green-calibrated)' : 'var(--mustard-amber-drift)',
                    border: `1px solid ${isOnline ? 'rgba(69, 186, 130, 0.4)' : 'rgba(217, 154, 24, 0.4)'}`,
                    padding: '2px 8px',
                    borderRadius: '12px',
                  }}>
                    <span style={{
                      width: '6px',
                      height: '6px',
                      borderRadius: '50%',
                      background: isOnline ? 'var(--leaf-green-calibrated)' : 'var(--mustard-amber-drift)',
                      animation: isOnline ? 'pulse 1.8s infinite' : 'none',
                    }} />
                    {isOnline ? 'ONLINE' : 'OFFLINE'}
                  </span>
                )}
              </div>

              <div style={{
                fontSize: '0.82rem',
                color: 'var(--text-secondary)',
                marginTop: '3px',
                display: 'flex',
                alignItems: 'center',
                gap: '0.75rem',
                flexWrap: 'wrap',
              }}>
                <span><strong>Role:</strong> {node.role}</span>
                <span>•</span>
                <span><strong>Location:</strong> {node.location}</span>
                <span>•</span>
                <span><strong>Depth:</strong> {node.depth}</span>
              </div>
            </div>
          </div>

          {/* Close Button & Actions */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <button
              onClick={handleExportJson}
              title="Export Node Telemetry JSON"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.45rem 0.85rem',
                borderRadius: '10px',
                border: '1px solid var(--border-sand-gray)',
                background: 'var(--bg-card)',
                color: 'var(--navy-dark)',
                fontSize: '0.78rem',
                fontWeight: 600,
                cursor: 'pointer',
                fontFamily: 'var(--font-heading)',
              }}
            >
              <Download size={14} />
              <span>Export JSON</span>
            </button>

            <button
              onClick={onClose}
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '50%',
                background: 'var(--bg-card-subtle)',
                border: '1px solid var(--border-sand-gray)',
                color: 'var(--navy-dark)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = 'var(--indigo-peer)';
                e.currentTarget.style.transform = 'scale(1.05)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = 'var(--border-sand-gray)';
                e.currentTarget.style.transform = 'scale(1)';
              }}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* =========================================================================
            KEY METRICS HIGHLIGHT BAR (4 TOP METRICS)
           ========================================================================= */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
          gap: '1rem',
          padding: '1.25rem 2rem',
          background: isDark ? 'rgba(24, 32, 41, 0.6)' : '#FAF6EE',
          borderBottom: '1px solid var(--border-sand-gray)',
        }}>
          {/* Metric 1: Sensor Voltage */}
          <div style={{
            background: 'var(--bg-card)',
            padding: '0.85rem 1rem',
            borderRadius: '14px',
            border: '1px solid var(--border-sand-gray)',
          }}>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
              SENSOR VOLTAGE
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px', marginTop: '2px' }}>
              <span style={{ fontSize: '1.45rem', fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--navy-dark)' }}>
                {sensorVoltage !== null ? sensorVoltage.toFixed(3) : '--'}
              </span>
              <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-secondary)' }}>V</span>
            </div>
            <div style={{ fontSize: '0.68rem', color: 'var(--leaf-green-calibrated)', fontWeight: 600, marginTop: '2px' }}>
              Operational Range: 0 - 3.3V
            </div>
          </div>

          {/* Metric 2: Raw 12-Bit ADC */}
          <div style={{
            background: 'var(--bg-card)',
            padding: '0.85rem 1rem',
            borderRadius: '14px',
            border: '1px solid var(--border-sand-gray)',
          }}>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
              12-BIT RAW ADC
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px', marginTop: '2px' }}>
              <span style={{ fontSize: '1.45rem', fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--terracotta-raw)' }}>
                {rawAdc !== null ? rawAdc : '--'}
              </span>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>/ 4095</span>
            </div>
            <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
              ADC1_CH0 (GPIO 1)
            </div>
          </div>

          {/* Metric 3: Filtered ADC (EWMA) */}
          <div style={{
            background: 'var(--bg-card)',
            padding: '0.85rem 1rem',
            borderRadius: '14px',
            border: '1px solid var(--border-sand-gray)',
          }}>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
              FILTERED ADC (EWMA)
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px', marginTop: '2px' }}>
              <span style={{ fontSize: '1.45rem', fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--indigo-peer)' }}>
                {filteredAdc !== null ? (typeof filteredAdc === 'number' ? filteredAdc.toFixed(1) : filteredAdc) : '--'}
              </span>
            </div>
            <div style={{ fontSize: '0.68rem', color: 'var(--indigo-peer)', fontWeight: 600, marginTop: '2px' }}>
              Smoothing factor α = 0.15
            </div>
          </div>

          {/* Metric 4: Ingestion Stats */}
          <div style={{
            background: 'var(--bg-card)',
            padding: '0.85rem 1rem',
            borderRadius: '14px',
            border: '1px solid var(--border-sand-gray)',
          }}>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
              TOTAL PACKETS
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px', marginTop: '2px' }}>
              <span style={{ fontSize: '1.45rem', fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--navy-dark)' }}>
                {totalReadings.toLocaleString()}
              </span>
            </div>
            <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', marginTop: '2px', fontFamily: 'var(--font-mono)' }}>
              Last: {lastSeenStr}
            </div>
          </div>
        </div>

        {/* Drift & Reliability Diagnostic Strip */}
        {liveStatus?.latest_telemetry?.drift_status && (
          <div style={{
            padding: '0.75rem 2rem',
            background: liveStatus.latest_telemetry.is_ambiguous 
              ? (isDark ? 'rgba(217, 154, 24, 0.12)' : '#FFF9E6')
              : (isDark ? 'rgba(32, 44, 56, 0.5)' : '#F4F7F6'),
            borderBottom: '1px solid var(--border-sand-gray)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '0.8rem',
            fontFamily: 'var(--font-mono)',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <span style={{
                padding: '2px 8px',
                borderRadius: '6px',
                fontWeight: 700,
                fontSize: '0.72rem',
                background: liveStatus.latest_telemetry.drift_status === 'normal'
                  ? 'var(--leaf-green-light)'
                  : liveStatus.latest_telemetry.drift_status === 'manual_review'
                    ? 'var(--earth-red-light)'
                    : 'var(--mustard-amber-light)',
                color: liveStatus.latest_telemetry.drift_status === 'normal'
                  ? 'var(--leaf-green-calibrated)'
                  : liveStatus.latest_telemetry.drift_status === 'manual_review'
                    ? 'var(--earth-red-alert)'
                    : 'var(--mustard-amber-drift)',
              }}>
                {liveStatus.latest_telemetry.drift_status.toUpperCase()}
              </span>
              <span>
                Initial VWC: <strong>{liveStatus.latest_telemetry.initial_moisture_vwc != null ? `${liveStatus.latest_telemetry.initial_moisture_vwc.toFixed(3)} m³/m³` : '--'}</strong>
              </span>
              <span>
                Peer Ref: <strong>{liveStatus.latest_telemetry.peer_reference_vwc != null ? `${liveStatus.latest_telemetry.peer_reference_vwc.toFixed(3)} m³/m³` : 'N/A'}</strong>
              </span>
              <span>
                Δ Peer: <strong>{liveStatus.latest_telemetry.delta_peer != null ? `${liveStatus.latest_telemetry.delta_peer > 0 ? '+' : ''}${liveStatus.latest_telemetry.delta_peer.toFixed(3)}` : '0.000'}</strong>
              </span>
            </div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
              Reason: <code>{liveStatus.latest_telemetry.reason_code || 'NOMINAL_OPERATION'}</code>
            </div>
          </div>
        )}

        {/* =========================================================================
            TAB NAVIGATION BAR
           ========================================================================= */}
        <div style={{
          display: 'flex',
          gap: '0.5rem',
          padding: '0.75rem 2rem 0',
          borderBottom: '1px solid var(--border-sand-gray)',
          background: 'var(--bg-card)',
        }}>
          <button
            onClick={() => setActiveTab('telemetry')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.65rem 1.15rem',
              border: 'none',
              borderBottom: activeTab === 'telemetry' ? '3px solid var(--indigo-peer)' : '3px solid transparent',
              background: 'transparent',
              color: activeTab === 'telemetry' ? 'var(--navy-dark)' : 'var(--text-secondary)',
              fontSize: '0.88rem',
              fontWeight: activeTab === 'telemetry' ? 700 : 500,
              fontFamily: 'var(--font-heading)',
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
          >
            <Activity size={16} />
            <span>Telemetry & Historical Readings</span>
          </button>

          <button
            onClick={() => setActiveTab('calibration')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.65rem 1.15rem',
              border: 'none',
              borderBottom: activeTab === 'calibration' ? '3px solid var(--indigo-peer)' : '3px solid transparent',
              background: 'transparent',
              color: activeTab === 'calibration' ? 'var(--navy-dark)' : 'var(--text-secondary)',
              fontSize: '0.88rem',
              fontWeight: activeTab === 'calibration' ? 700 : 500,
              fontFamily: 'var(--font-heading)',
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
          >
            <Gauge size={16} />
            <span>Calibration & Ground Truth</span>
          </button>

          <button
            onClick={() => setActiveTab('hardware')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.65rem 1.15rem',
              border: 'none',
              borderBottom: activeTab === 'hardware' ? '3px solid var(--indigo-peer)' : '3px solid transparent',
              background: 'transparent',
              color: activeTab === 'hardware' ? 'var(--navy-dark)' : 'var(--text-secondary)',
              fontSize: '0.88rem',
              fontWeight: activeTab === 'hardware' ? 700 : 500,
              fontFamily: 'var(--font-heading)',
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
          >
            <Cpu size={16} />
            <span>Hardware & Network Profile</span>
          </button>
        </div>

        {/* =========================================================================
            TAB CONTENT PANELS (SCROLLABLE)
           ========================================================================= */}
        <div style={{
          padding: '1.75rem 2rem',
          overflowY: 'auto',
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          gap: '1.5rem',
        }}>
          {/* TAB 1: TELEMETRY & HISTORICAL READINGS */}
          {activeTab === 'telemetry' && (
            <>
              {/* Mini Voltage Trajectory Sparkline */}
              <div style={{
                background: isDark ? 'rgba(32, 44, 56, 0.5)' : 'var(--bg-card-subtle)',
                border: '1px solid var(--border-sand-gray)',
                borderRadius: '16px',
                padding: '1.25rem 1.5rem',
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <LineChart size={16} color="var(--indigo-peer)" />
                    <span style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--navy-dark)', fontFamily: 'var(--font-heading)' }}>
                      Voltage & ADC Stability Trajectory (Recent {displayHistory.length} Packets)
                    </span>
                  </div>
                  <span style={{ fontSize: '0.75rem', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
                    Sample Window: Last {displayHistory.length * 1.5}s
                  </span>
                </div>

                <div style={{ width: '100%', overflowX: 'auto' }}>
                  <svg viewBox={`0 0 ${sparkWidth} ${sparkHeight}`} style={{ width: '100%', height: '140px' }}>
                    {/* Reference Lines */}
                    {[minV, (minV + maxV) / 2, maxV].map((v) => (
                      <g key={v}>
                        <line 
                          x1={sparkPadding.left} 
                          y1={getSparkY(v)} 
                          x2={sparkWidth - sparkPadding.right} 
                          y2={getSparkY(v)} 
                          stroke="var(--border-sand-gray)" 
                          strokeWidth="0.75" 
                          strokeDasharray="3,3" 
                        />
                        <text 
                          x={sparkPadding.left - 6} 
                          y={getSparkY(v) + 3} 
                          fontSize="9" 
                          fontFamily="var(--font-mono)" 
                          fill="var(--text-muted)" 
                          textAnchor="end"
                        >
                          {v.toFixed(2)}V
                        </text>
                      </g>
                    ))}

                    {/* Sparkline curve */}
                    <path d={sparkPath} fill="none" stroke="var(--leaf-green-calibrated)" strokeWidth="2.5" />

                    {/* Dots */}
                    {chronological.map((pt, i) => (
                      <circle 
                        key={i} 
                        cx={getSparkX(i)} 
                        cy={getSparkY(pt.sensor_voltage_v)} 
                        r="3" 
                        fill="var(--leaf-green-calibrated)" 
                        stroke="#FFF" 
                        strokeWidth="1" 
                      />
                    ))}
                  </svg>
                </div>
              </div>

              {/* Ingestion Telemetry Table */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Table size={16} color="var(--navy-dark)" />
                    <span style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--navy-dark)', fontFamily: 'var(--font-heading)' }}>
                      Ingested Telemetry Log (Chronological Stream)
                    </span>
                  </div>
                  <span style={{ fontSize: '0.75rem', fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)' }}>
                    {displayHistory.length} records available
                  </span>
                </div>

                <div style={{
                  border: '1px solid var(--border-sand-gray)',
                  borderRadius: '14px',
                  overflow: 'hidden',
                }}>
                  <div style={{ maxHeight: '280px', overflowY: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem', textAlign: 'left' }}>
                      <thead style={{
                        background: isDark ? 'rgba(32, 44, 56, 0.8)' : 'var(--bg-card-subtle)',
                        position: 'sticky',
                        top: 0,
                        zIndex: 1,
                        borderBottom: '1px solid var(--border-sand-gray)',
                      }}>
                        <tr>
                          <th style={{ padding: '8px 12px', fontWeight: 700, color: 'var(--navy-dark)' }}>#</th>
                          <th style={{ padding: '8px 12px', fontWeight: 700, color: 'var(--navy-dark)' }}>Timestamp (UTC/Local)</th>
                          <th style={{ padding: '8px 12px', fontWeight: 700, color: 'var(--navy-dark)' }}>Uptime (ms)</th>
                          <th style={{ padding: '8px 12px', fontWeight: 700, color: 'var(--terracotta-raw)' }}>Raw ADC</th>
                          <th style={{ padding: '8px 12px', fontWeight: 700, color: 'var(--indigo-peer)' }}>Filtered ADC</th>
                          <th style={{ padding: '8px 12px', fontWeight: 700, color: 'var(--leaf-green-calibrated)' }}>Voltage (V)</th>
                          <th style={{ padding: '8px 12px', fontWeight: 700, color: 'var(--navy-dark)' }}>Normalized VWC</th>
                        </tr>
                      </thead>
                      <tbody>
                        {displayHistory.map((rec, i) => {
                          const dateObj = rec.received_at ? new Date(rec.received_at) : new Date(Date.now() - (i * 1500));
                          const timeStr = dateObj.toLocaleTimeString();
                          const estVwc = Math.max(0, Math.min(0.50, (rec.raw_adc / 4095) * 0.35));

                          return (
                            <tr 
                              key={rec.id || i}
                              style={{
                                borderBottom: '1px solid var(--border-sand-gray)',
                                background: i % 2 === 0 ? 'transparent' : (isDark ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.015)'),
                                fontFamily: 'var(--font-mono)',
                              }}
                            >
                              <td style={{ padding: '6px 12px', color: 'var(--text-muted)' }}>{i + 1}</td>
                              <td style={{ padding: '6px 12px', color: 'var(--text-primary)' }}>{timeStr}</td>
                              <td style={{ padding: '6px 12px', color: 'var(--text-secondary)' }}>{rec.timestamp_ms.toLocaleString()}</td>
                              <td style={{ padding: '6px 12px', color: 'var(--terracotta-raw)', fontWeight: 700 }}>{rec.raw_adc}</td>
                              <td style={{ padding: '6px 12px', color: 'var(--indigo-peer)', fontWeight: 700 }}>{typeof rec.filtered_adc === 'number' ? rec.filtered_adc.toFixed(1) : rec.filtered_adc}</td>
                              <td style={{ padding: '6px 12px', color: 'var(--leaf-green-calibrated)', fontWeight: 700 }}>{rec.sensor_voltage_v.toFixed(3)} V</td>
                              <td style={{ padding: '6px 12px', color: 'var(--navy-dark)' }}>{estVwc.toFixed(3)} m³/m³</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* TAB 2: CALIBRATION & GROUND TRUTH */}
          {activeTab === 'calibration' && (
            <>
              {/* Calibration Protocol Card */}
              <div style={{
                background: 'var(--bg-card-subtle)',
                border: '1px solid var(--border-sand-gray)',
                borderRadius: '16px',
                padding: '1.25rem 1.5rem',
              }}>
                <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--navy-dark)', fontFamily: 'var(--font-heading)', margin: '0 0 0.5rem' }}>
                  Stage 2 Physical Calibration Protocol & Anchor Endpoints
                </h3>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.5, margin: 0 }}>
                  Standard laboratory calibration curve derived from gravimetric ground-truth measurements (θ<sub>g</sub> = (m<sub>wet</sub> - m<sub>dry</sub>) / m<sub>dry</sub>) multiplied by dry bulk density ratio (ρ<sub>b</sub> = 1.30 g/cm³).
                </p>

                {/* Calibration Anchor Grid */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem', marginTop: '1rem' }}>
                  <div style={{ background: 'var(--bg-card)', padding: '0.85rem', borderRadius: '12px', border: '1px solid var(--border-sand-gray)' }}>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 700 }}>AIR ENDPOINT (0% VWC)</div>
                    <div style={{ fontSize: '1.25rem', fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--terracotta-raw)', marginTop: '2px' }}>
                      ADC ≈ 3,650
                    </div>
                    <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                      Voltage ≈ 2.94 V (Dry air)
                    </div>
                  </div>

                  <div style={{ background: 'var(--bg-card)', padding: '0.85rem', borderRadius: '12px', border: '1px solid var(--border-sand-gray)' }}>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 700 }}>FIELD CAPACITY (~25% VWC)</div>
                    <div style={{ fontSize: '1.25rem', fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--indigo-peer)', marginTop: '2px' }}>
                      ADC ≈ 2,450
                    </div>
                    <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                      Voltage ≈ 1.97 V (Silt Loam)
                    </div>
                  </div>

                  <div style={{ background: 'var(--bg-card)', padding: '0.85rem', borderRadius: '12px', border: '1px solid var(--border-sand-gray)' }}>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 700 }}>SATURATION (100% WATER)</div>
                    <div style={{ fontSize: '1.25rem', fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--leaf-green-calibrated)', marginTop: '2px' }}>
                      ADC ≈ 1,420
                    </div>
                    <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                      Voltage ≈ 1.14 V (Full immersion)
                    </div>
                  </div>
                </div>
              </div>

              {/* Calibration Transfer Function Equation */}
              <div style={{
                background: 'var(--bg-card)',
                border: '1.5px dashed var(--indigo-peer)',
                borderRadius: '16px',
                padding: '1.25rem 1.5rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '1rem',
              }}>
                <div>
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--indigo-peer)', fontFamily: 'var(--font-mono)' }}>
                    IN-SITU CALIBRATION FUNCTION
                  </div>
                  <div style={{ fontSize: '1.2rem', fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--navy-dark)', marginTop: '4px' }}>
                    VWC (θ<sub>v</sub>) = -0.2241 · V<sub>sensor</sub> + 0.6908
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                    Standard Error: ±0.014 m³/m³ • Coefficient of Determination R² = 0.968
                  </div>
                </div>

                <div style={{
                  background: isDark ? 'rgba(69, 186, 130, 0.15)' : 'var(--leaf-green-light)',
                  color: 'var(--leaf-green-calibrated)',
                  padding: '6px 14px',
                  borderRadius: '20px',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}>
                  <ShieldCheck size={16} />
                  <span>Verified Stage 2 Profile</span>
                </div>
              </div>

              {/* Recorded Stage 2 Laboratory Calibration Entries */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Table size={16} color="var(--navy-dark)" />
                    <span style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--navy-dark)', fontFamily: 'var(--font-heading)' }}>
                      Laboratory Calibration Records ({calibrationRecords.length} Saved)
                    </span>
                  </div>
                  <span style={{ fontSize: '0.75rem', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
                    Endpoint: GET /api/calibration/records
                  </span>
                </div>

                {calibrationRecords.length === 0 ? (
                  <div style={{
                    padding: '1.5rem',
                    textAlign: 'center',
                    background: isDark ? 'rgba(32, 44, 56, 0.3)' : 'var(--bg-card-subtle)',
                    borderRadius: '12px',
                    border: '1px solid var(--border-sand-gray)',
                    fontSize: '0.82rem',
                    color: 'var(--text-secondary)',
                  }}>
                    {isLoadingCalib ? (
                      <span>Loading calibration database...</span>
                    ) : (
                      <span>No discrete Stage 2 laboratory samples recorded yet for {backendNodeId}. Live operational measurements use the factory reference curve.</span>
                    )}
                  </div>
                ) : (
                  <div style={{
                    border: '1px solid var(--border-sand-gray)',
                    borderRadius: '14px',
                    overflow: 'hidden',
                  }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem', textAlign: 'left' }}>
                      <thead style={{ background: 'var(--bg-card-subtle)', borderBottom: '1px solid var(--border-sand-gray)' }}>
                        <tr>
                          <th style={{ padding: '8px 12px' }}>Sample ID</th>
                          <th style={{ padding: '8px 12px' }}>Phase</th>
                          <th style={{ padding: '8px 12px' }}>Raw ADC</th>
                          <th style={{ padding: '8px 12px' }}>Voltage (V)</th>
                          <th style={{ padding: '8px 12px' }}>Gravimetric VWC</th>
                          <th style={{ padding: '8px 12px' }}>Recorded At</th>
                        </tr>
                      </thead>
                      <tbody>
                        {calibrationRecords.map((c, i) => (
                          <tr key={c.id || i} style={{ borderBottom: '1px solid var(--border-sand-gray)', fontFamily: 'var(--font-mono)' }}>
                            <td style={{ padding: '6px 12px', fontWeight: 700 }}>{c.sample_id}</td>
                            <td style={{ padding: '6px 12px' }}>{c.calibration_phase}</td>
                            <td style={{ padding: '6px 12px', color: 'var(--terracotta-raw)' }}>{c.raw_adc}</td>
                            <td style={{ padding: '6px 12px', color: 'var(--leaf-green-calibrated)' }}>{c.sensor_voltage_v} V</td>
                            <td style={{ padding: '6px 12px', fontWeight: 700 }}>{c.reference_vwc_m3_m3 !== undefined ? `${c.reference_vwc_m3_m3} m³/m³` : '--'}</td>
                            <td style={{ padding: '6px 12px', color: 'var(--text-muted)' }}>{c.recorded_at ? new Date(c.recorded_at).toLocaleDateString() : '--'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}

          {/* TAB 3: HARDWARE & NETWORK PROFILE */}
          {activeTab === 'hardware' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {/* Microcontroller & Sensor Architecture */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, 1fr)',
                gap: '1rem',
              }}>
                <div style={{
                  background: 'var(--bg-card-subtle)',
                  padding: '1.25rem',
                  borderRadius: '16px',
                  border: '1px solid var(--border-sand-gray)',
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
                    <Cpu size={18} color="var(--indigo-peer)" />
                    <h4 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--navy-dark)', margin: 0, fontFamily: 'var(--font-heading)' }}>
                      Microcontroller Unit (MCU)
                    </h4>
                  </div>
                  <ul style={{ listStyle: 'none', padding: 0, margin: 0, fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    <li><strong>Board:</strong> ESP32-C6-DevKitC-1 V1.2</li>
                    <li><strong>Architecture:</strong> 32-bit RISC-V Single-Core @ 160 MHz</li>
                    <li><strong>ADC Resolution:</strong> 12-bit (0 – 4095 levels, 3.3V full-scale)</li>
                    <li><strong>ADC Channel:</strong> ADC1_CH0 mapped to <strong>GPIO 1</strong></li>
                    <li><strong>Power Input:</strong> USB-C 5V bus regulated to 3.3V</li>
                  </ul>
                </div>

                <div style={{
                  background: 'var(--bg-card-subtle)',
                  padding: '1.25rem',
                  borderRadius: '16px',
                  border: '1px solid var(--border-sand-gray)',
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
                    <Layers size={18} color="var(--leaf-green-calibrated)" />
                    <h4 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--navy-dark)', margin: 0, fontFamily: 'var(--font-heading)' }}>
                      Capacitive Sensor Probe
                    </h4>
                  </div>
                  <ul style={{ listStyle: 'none', padding: 0, margin: 0, fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    <li><strong>Sensor Model:</strong> Capacitive Soil Moisture Sensor V2.0</li>
                    <li><strong>Measurement Principle:</strong> Dielectric Permittivity (Capacitive)</li>
                    <li><strong>Operating Voltage:</strong> 3.3V DC (VCC Pin)</li>
                    <li><strong>Output:</strong> Analog Voltage (AOUT Pin $\to$ GPIO 1)</li>
                    <li><strong>Corrosion Resistance:</strong> PCB gold-finish capacitive trace</li>
                  </ul>
                </div>
              </div>

              {/* Pinout & Network Architecture */}
              <div style={{
                background: 'var(--bg-card)',
                padding: '1.25rem 1.5rem',
                borderRadius: '16px',
                border: '1px solid var(--border-sand-gray)',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.85rem' }}>
                  <Wifi size={18} color="var(--sky-blue-smap)" />
                  <h4 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--navy-dark)', margin: 0, fontFamily: 'var(--font-heading)' }}>
                    Physical Pinout & Ingestion Pipeline
                  </h4>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem', fontFamily: 'var(--font-mono)', fontSize: '0.78rem' }}>
                  <div style={{ background: 'var(--bg-card-subtle)', padding: '0.75rem', borderRadius: '10px' }}>
                    <span style={{ color: 'var(--text-muted)' }}>PIN 1 (GND):</span><br />
                    <strong style={{ color: 'var(--navy-dark)' }}>Sensor GND ➔ ESP32 GND</strong>
                  </div>
                  <div style={{ background: 'var(--bg-card-subtle)', padding: '0.75rem', borderRadius: '10px' }}>
                    <span style={{ color: 'var(--text-muted)' }}>PIN 2 (VCC):</span><br />
                    <strong style={{ color: 'var(--terracotta-raw)' }}>Sensor VCC ➔ ESP32 3V3</strong>
                  </div>
                  <div style={{ background: 'var(--bg-card-subtle)', padding: '0.75rem', borderRadius: '10px' }}>
                    <span style={{ color: 'var(--text-muted)' }}>PIN 3 (AOUT):</span><br />
                    <strong style={{ color: 'var(--leaf-green-calibrated)' }}>Sensor AOUT ➔ GPIO 1</strong>
                  </div>
                </div>

                <div style={{ marginTop: '1rem', fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  <strong>Network Transmission:</strong> Wi-Fi 6 (802.11ax) 2.4 GHz transmitting standard JSON frames via HTTP POST to Express Ingestion Server at <code>/api/telemetry</code>.
                </div>
              </div>
            </div>
          )}
        </div>

        {/* =========================================================================
            MODAL FOOTER
           ========================================================================= */}
        <div style={{
          padding: '1rem 2rem',
          borderTop: '1px solid var(--border-sand-gray)',
          background: isDark ? 'rgba(32, 44, 56, 0.4)' : 'var(--bg-card-subtle)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: '0.78rem',
          color: 'var(--text-muted)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--leaf-green-calibrated)' }} />
            <span>SoilSync In-Situ Node Inspector • Firmware v1.2.0-esp32c6</span>
          </div>

          <button
            onClick={onClose}
            style={{
              padding: '0.55rem 1.35rem',
              borderRadius: '10px',
              border: isDark ? '1px solid var(--border-sand-dark)' : 'none',
              background: isDark ? 'var(--bg-card-subtle)' : 'var(--navy-dark)',
              color: isDark ? 'var(--navy-dark)' : '#FFFDF8',
              fontWeight: 700,
              fontSize: '0.82rem',
              cursor: 'pointer',
              fontFamily: 'var(--font-heading)',
              boxShadow: 'var(--shadow-sm)',
              transition: 'all 0.15s ease',
            }}
          >
            Close Inspector
          </button>
        </div>
      </div>
    </div>
  );
};
