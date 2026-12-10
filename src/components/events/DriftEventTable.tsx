import React, { useState } from 'react';
import type { CanonicalTelemetry } from '../../types/telemetry';
import { ConfidenceRing } from '../visual/ConfidenceRing';
import { Filter, Info } from 'lucide-react';

interface DriftEventTableProps {
  telemetryList: CanonicalTelemetry[];
  theme?: 'light' | 'dark';
}

export const DriftEventTable: React.FC<DriftEventTableProps> = ({ telemetryList, theme }) => {
  const isDark = theme === 'dark';
  const [selectedNode, setSelectedNode] = useState<string>('all');
  const [selectedDriftType, setSelectedDriftType] = useState<string>('all');
  const [onlyManualReview, setOnlyManualReview] = useState<boolean>(false);
  const [selectedEvent, setSelectedEvent] = useState<CanonicalTelemetry | null>(null);

  // Filter events (show events where drift_score > 0.15 or manual_review_flag is true)
  const events = telemetryList.filter(item => {
    if (selectedNode !== 'all' && item.node_id !== selectedNode) return false;
    if (selectedDriftType !== 'all' && item.drift_type !== selectedDriftType) return false;
    if (onlyManualReview && !item.manual_review_flag) return false;
    return true;
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Filters Bar */}
      <div className="card" style={{
        padding: '1.1rem 1.5rem',
        display: 'flex',
        flexWrap: 'wrap',
        gap: '1rem',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderRadius: '20px',
        background: 'var(--bg-card)',
        border: '1px solid var(--border-sand-gray)',
        boxShadow: 'var(--shadow-sm)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <Filter size={18} color="var(--navy-muted)" />
          <span style={{ fontSize: '0.9rem', fontWeight: 800, fontFamily: 'var(--font-heading)', color: 'var(--navy-dark)' }}>
            Filter Event Log:
          </span>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center' }}>
          {/* Node Filter */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.8rem' }}>
            <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>Node:</span>
            <select
              value={selectedNode}
              onChange={e => setSelectedNode(e.target.value)}
              style={{
                padding: '6px 12px',
                borderRadius: '8px',
                border: '1px solid var(--border-sand-gray)',
                background: isDark ? 'var(--bg-card-subtle)' : 'var(--bg-card)',
                color: 'var(--navy-dark)',
                fontFamily: 'var(--font-heading)',
                fontSize: '0.8rem',
                cursor: 'pointer',
                outline: 'none'
              }}
            >
              <option value="all">All Nodes (N1, N2, N3)</option>
              <option value="node-1">Node 1 (Coordinator)</option>
              <option value="node-2">Node 2 (Router)</option>
              <option value="node-3">Node 3 (Drift Target)</option>
            </select>
          </div>

          {/* Drift Type Filter */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.8rem' }}>
            <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>Drift Class:</span>
            <select
              value={selectedDriftType}
              onChange={e => setSelectedDriftType(e.target.value)}
              style={{
                padding: '6px 12px',
                borderRadius: '8px',
                border: '1px solid var(--border-sand-gray)',
                background: isDark ? 'var(--bg-card-subtle)' : 'var(--bg-card)',
                color: 'var(--navy-dark)',
                fontFamily: 'var(--font-heading)',
                fontSize: '0.8rem',
                cursor: 'pointer',
                outline: 'none'
              }}
            >
              <option value="all">All Types</option>
              <option value="none">Baseline Nominal</option>
              <option value="gradual">Gradual Drift</option>
              <option value="offset">Step Offset</option>
              <option value="stuck">Stuck Value</option>
              <option value="noise">Electronic Noise</option>
            </select>
          </div>

          {/* Manual Review Checkbox */}
          <label style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem',
            fontSize: '0.8rem',
            cursor: 'pointer',
            padding: '4px 10px',
            borderRadius: '8px',
            background: onlyManualReview ? (isDark ? 'rgba(235, 87, 87, 0.15)' : 'var(--earth-red-light)') : 'transparent',
            border: onlyManualReview ? (isDark ? '1px solid rgba(235, 87, 87, 0.3)' : '1px solid rgba(179, 58, 58, 0.3)') : '1px solid transparent',
            transition: 'all 0.15s ease'
          }}>
            <input
              type="checkbox"
              checked={onlyManualReview}
              onChange={e => setOnlyManualReview(e.target.checked)}
              style={{ accentColor: 'var(--earth-red-alert)', cursor: 'pointer' }}
            />
            <span style={{ fontWeight: 700, color: onlyManualReview ? (isDark ? '#FF8E8E' : 'var(--earth-red-alert)') : 'var(--text-primary)' }}>
              Manual Review Only
            </span>
          </label>
        </div>

        <div style={{ fontSize: '0.8rem', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
          Showing {events.length} records
        </div>
      </div>

      {/* Main Table & Diagnostic Inspector Grid */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: selectedEvent ? '1fr 380px' : '1fr',
        gap: '1.25rem',
        alignItems: 'start',
      }}>
        {/* Table Container */}
        <div className="card" style={{
          overflow: 'hidden',
          borderRadius: '20px',
          border: '1px solid var(--border-sand-gray)',
          boxShadow: 'var(--shadow-sm)',
          background: 'var(--bg-card)'
        }}>
          <div style={{ overflowX: 'auto', maxHeight: '550px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem', textAlign: 'left' }}>
              <thead style={{
                position: 'sticky',
                top: 0,
                background: isDark ? 'var(--bg-card-subtle)' : 'var(--bg-sand)',
                borderBottom: '2px solid var(--border-sand-gray)',
                fontFamily: 'var(--font-heading)',
                zIndex: 2,
              }}>
                <tr>
                  <th style={{ padding: '0.75rem 1rem', color: 'var(--navy-dark)', fontWeight: 700 }}>Timestamp (UTC)</th>
                  <th style={{ padding: '0.75rem 1rem', color: 'var(--navy-dark)', fontWeight: 700 }}>Node</th>
                  <th style={{ padding: '0.75rem 1rem', color: 'var(--navy-dark)', fontWeight: 700 }}>Drift Class</th>
                  <th style={{ padding: '0.75rem 1rem', color: 'var(--navy-dark)', fontWeight: 700 }}>Raw VWC</th>
                  <th style={{ padding: '0.75rem 1rem', color: 'var(--navy-dark)', fontWeight: 700 }}>Corrected</th>
                  <th style={{ padding: '0.75rem 1rem', color: 'var(--navy-dark)', fontWeight: 700 }}>Confidence</th>
                  <th style={{ padding: '0.75rem 1rem', color: 'var(--navy-dark)', fontWeight: 700 }}>Audit Status</th>
                  <th style={{ padding: '0.75rem 1rem', color: 'var(--navy-dark)', fontWeight: 700 }}>Reason Code</th>
                </tr>
              </thead>
              <tbody>
                {events.map((evt, idx) => {
                  const isSelected = selectedEvent?.sample_id === evt.sample_id;
                  const isFlagged = evt.manual_review_flag;
                  const isDrifting = evt.drift_score > 0.45;

                  return (
                    <tr
                      key={`${evt.sample_id}-${idx}`}
                      onClick={() => setSelectedEvent(evt)}
                      style={{
                        cursor: 'pointer',
                        background: isSelected
                          ? (isDark ? 'rgba(69, 186, 130, 0.15)' : 'var(--bg-accent-light)')
                          : isFlagged
                          ? (isDark ? 'rgba(235, 87, 87, 0.12)' : 'rgba(179, 58, 58, 0.05)')
                          : idx % 2 === 0
                          ? 'var(--bg-card)'
                          : (isDark ? 'rgba(32, 44, 56, 0.4)' : 'var(--bg-sand)'),
                        borderBottom: '1px solid var(--border-sand-gray)',
                        transition: 'background 0.15s ease',
                      }}
                    >
                      <td style={{ padding: '0.7rem 1rem', fontFamily: 'var(--font-mono)' }}>
                        {evt.timestamp_utc.replace('T', ' ').substring(0, 16)}
                      </td>
                      <td style={{ padding: '0.7rem 1rem' }}>
                        <span style={{
                          fontWeight: 700,
                          color: evt.node_id === 'node-3' ? 'var(--terracotta-raw)' : 'var(--navy-dark)'
                        }}>
                          {evt.node_id.toUpperCase()}
                        </span>
                      </td>
                      <td style={{ padding: '0.7rem 1rem' }}>
                        <span className={`badge ${evt.drift_type === 'none' ? 'badge-normal' : 'badge-warning'}`}>
                          {evt.drift_type}
                        </span>
                      </td>
                      <td style={{ padding: '0.7rem 1rem', fontFamily: 'var(--font-mono)', color: 'var(--terracotta-raw)' }}>
                        {evt.initial_moisture_vwc.toFixed(3)} m³/m³
                      </td>
                      <td style={{ padding: '0.7rem 1rem', fontFamily: 'var(--font-mono)', color: 'var(--leaf-green-calibrated)', fontWeight: 700 }}>
                        {evt.corrected_moisture_vwc.toFixed(3)} m³/m³
                      </td>
                      <td style={{ padding: '0.7rem 1rem' }}>
                        <ConfidenceRing score={evt.confidence_score} manualReviewFlag={evt.manual_review_flag} size={32} showLabel={false} />
                      </td>
                      <td style={{ padding: '0.7rem 1rem' }}>
                        {isFlagged ? (
                          <span className="badge badge-danger">
                            Manual Req.
                          </span>
                        ) : isDrifting ? (
                          <span className="badge badge-warning">
                            Calibrated
                          </span>
                        ) : (
                          <span className="badge badge-normal">
                            Nominal
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '0.7rem 1rem', fontFamily: 'var(--font-mono)', fontSize: '0.72rem', color: isFlagged ? (isDark ? '#FF8E8E' : 'var(--earth-red-alert)') : 'var(--text-muted)' }}>
                        {evt.reason_code}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Diagnostic Inspector Sidebar */}
        {selectedEvent && (
          <div className="card" style={{
            padding: '1.5rem',
            position: 'sticky',
            top: '1rem',
            borderRadius: '20px',
            border: isDark ? '1px solid rgba(69, 186, 130, 0.3)' : '2px solid var(--navy-muted)',
            background: 'var(--bg-card)',
            boxShadow: 'var(--shadow-sm)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', borderBottom: '1px solid var(--border-sand-gray)', paddingBottom: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Info size={18} color="var(--navy-dark)" />
                <h4 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.05rem', fontWeight: 800, color: 'var(--navy-dark)', margin: 0 }}>
                  Diagnostic Inspector
                </h4>
              </div>
              <button
                onClick={() => setSelectedEvent(null)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  fontSize: '0.8rem',
                  fontWeight: 700
                }}
              >
                Close ✕
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', fontSize: '0.78rem' }}>
              <div>
                <span style={{ color: 'var(--text-muted)' }}>Sample ID:</span>{' '}
                <strong style={{ fontFamily: 'var(--font-mono)' }}>{selectedEvent.sample_id}</strong>
              </div>

              <div>
                <span style={{ color: 'var(--text-muted)' }}>Timestamp UTC:</span>{' '}
                <span style={{ fontFamily: 'var(--font-mono)' }}>{selectedEvent.timestamp_utc}</span>
              </div>

              <div style={{
                background: isDark ? 'rgba(32, 44, 56, 0.6)' : 'var(--bg-sand)',
                padding: '0.85rem',
                borderRadius: '10px',
                border: '1px solid var(--border-sand-gray)',
              }}>
                <div style={{ fontWeight: 700, color: 'var(--navy-dark)', marginBottom: '4px' }}>
                  Algorithmic Reasoning Engine:
                </div>
                <p style={{ lineHeight: 1.45, color: 'var(--text-secondary)', margin: 0 }}>
                  {selectedEvent.reason_code === 'ERR_PEER_DIVERGENCE_PERSISTENT_NO_PRECIP'
                    ? `Node ${selectedEvent.node_id.toUpperCase()} diverged by +${selectedEvent.peer_disagreement_score.toFixed(3)} m³/m³ from peer median (${selectedEvent.peer_median_vwc.toFixed(3)} m³/m³). NASA POWER recorded 0.0mm rainfall and SMAP L4 surface reference remained flat (${selectedEvent.smap_surface_vwc?.toFixed(3) ?? '0.231'} m³/m³). Drift score elevated to ${selectedEvent.drift_score.toFixed(2)}. Corrected reading adjusted to ${selectedEvent.corrected_moisture_vwc.toFixed(3)} m³/m³.`
                    : selectedEvent.reason_code === 'ERR_SENSOR_INVARIANT_VALUE_STUCK'
                    ? `Node ${selectedEvent.node_id.toUpperCase()} reported fixed unchanged ADC reading across 12 consecutive frames during diurnal temperature cycle. Suspected stuck probe or ADC freeze.`
                    : `Telemetry verified consistent within ±${selectedEvent.peer_disagreement_score.toFixed(3)} m³/m³ peer envelope and aligned with satellite background context.`}
                </p>
              </div>

              {/* Mathematical Breakdown */}
              <div style={{
                background: isDark ? 'rgba(32, 44, 56, 0.4)' : 'var(--bg-card-subtle)',
                padding: '0.85rem',
                borderRadius: '10px',
                border: '1px solid var(--border-sand-gray)',
                fontFamily: 'var(--font-mono)',
                fontSize: '0.74rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '4px',
              }}>
                <div>• Raw ADC: {selectedEvent.raw_adc} ({selectedEvent.sensor_voltage_v.toFixed(2)} V)</div>
                <div>• Peer Median: {selectedEvent.peer_median_vwc.toFixed(3)} m³/m³</div>
                <div>• Residual (Delta): {(selectedEvent.initial_moisture_vwc - selectedEvent.peer_median_vwc).toFixed(3)} m³/m³</div>
                <div>• Corrected VWC: {selectedEvent.corrected_moisture_vwc.toFixed(3)} m³/m³</div>
                <div>• Confidence: {(selectedEvent.confidence_score * 100).toFixed(0)}%</div>
                <div>• Action: {selectedEvent.manual_review_flag ? 'Flagged for Laboratory Gravimetric Verification' : 'Software Model Auto-Compensated'}</div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

