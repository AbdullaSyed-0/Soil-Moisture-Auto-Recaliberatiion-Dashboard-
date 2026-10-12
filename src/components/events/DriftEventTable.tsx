import React, { useState } from 'react';
import type { CanonicalTelemetry } from '../../types/telemetry';
import { ConfidenceRing } from '../visual/ConfidenceRing';
import { Filter, Info } from 'lucide-react';

interface DriftEventTableProps {
  telemetryList: CanonicalTelemetry[];
}

export const DriftEventTable: React.FC<DriftEventTableProps> = ({ telemetryList }) => {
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
      <div className="card" style={{ padding: '1rem 1.25rem', display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Filter size={16} color="var(--navy-muted)" />
          <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--navy-dark)' }}>
            Filter Event Log:
          </span>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
          {/* Node Filter */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.78rem' }}>
            <span style={{ color: 'var(--text-secondary)' }}>Node:</span>
            <select
              value={selectedNode}
              onChange={e => setSelectedNode(e.target.value)}
              style={{
                padding: '4px 8px',
                borderRadius: '4px',
                border: '1px solid var(--border-sand-gray)',
                background: 'var(--bg-card)',
                fontFamily: 'var(--font-heading)',
                fontSize: '0.78rem',
              }}
            >
              <option value="all">All Nodes (N1, N2, N3)</option>
              <option value="node-1">Node 1 (Coordinator)</option>
              <option value="node-2">Node 2 (Router)</option>
              <option value="node-3">Node 3 (Drift Target)</option>
            </select>
          </div>

          {/* Drift Type Filter */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.78rem' }}>
            <span style={{ color: 'var(--text-secondary)' }}>Drift Class:</span>
            <select
              value={selectedDriftType}
              onChange={e => setSelectedDriftType(e.target.value)}
              style={{
                padding: '4px 8px',
                borderRadius: '4px',
                border: '1px solid var(--border-sand-gray)',
                background: 'var(--bg-card)',
                fontFamily: 'var(--font-heading)',
                fontSize: '0.78rem',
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
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.78rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={onlyManualReview}
              onChange={e => setOnlyManualReview(e.target.checked)}
              style={{ accentColor: 'var(--earth-red-alert)' }}
            />
            <span style={{ fontWeight: 600, color: onlyManualReview ? 'var(--earth-red-alert)' : 'var(--text-primary)' }}>
              Manual Review Only
            </span>
          </label>
        </div>

        <div style={{ fontSize: '0.75rem', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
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
        <div className="card" style={{ overflow: 'hidden' }}>
          <div style={{ overflowX: 'auto', maxHeight: '550px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem', textAlign: 'left' }}>
              <thead style={{
                position: 'sticky',
                top: 0,
                background: 'var(--bg-card-subtle)',
                borderBottom: '2px solid var(--border-sand-gray)',
                zIndex: 2,
              }}>
                <tr>
                  <th style={{ padding: '0.65rem 0.85rem', color: 'var(--navy-dark)' }}>Timestamp (UTC)</th>
                  <th style={{ padding: '0.65rem 0.85rem', color: 'var(--navy-dark)' }}>Node</th>
                  <th style={{ padding: '0.65rem 0.85rem', color: 'var(--navy-dark)' }}>Drift Class</th>
                  <th style={{ padding: '0.65rem 0.85rem', color: 'var(--navy-dark)' }}>Raw VWC</th>
                  <th style={{ padding: '0.65rem 0.85rem', color: 'var(--navy-dark)' }}>Corrected</th>
                  <th style={{ padding: '0.65rem 0.85rem', color: 'var(--navy-dark)' }}>Confidence</th>
                  <th style={{ padding: '0.65rem 0.85rem', color: 'var(--navy-dark)' }}>Audit Status</th>
                  <th style={{ padding: '0.65rem 0.85rem', color: 'var(--navy-dark)' }}>Reason Code</th>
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
                          ? 'var(--bg-accent-light)'
                          : isFlagged
                          ? 'rgba(179, 58, 58, 0.05)'
                          : idx % 2 === 0
                          ? 'var(--bg-card)'
                          : 'var(--bg-sand)',
                        borderBottom: '1px solid var(--border-sand-gray)',
                        transition: 'background 0.15s ease',
                      }}
                    >
                      <td style={{ padding: '0.6rem 0.85rem', fontFamily: 'var(--font-mono)' }}>
                        {evt.timestamp_utc.replace('T', ' ').substring(0, 16)}
                      </td>
                      <td style={{ padding: '0.6rem 0.85rem' }}>
                        <span style={{
                          fontWeight: 700,
                          color: evt.node_id === 'node-3' ? 'var(--terracotta-raw)' : 'var(--navy-dark)'
                        }}>
                          {evt.node_id.toUpperCase()}
                        </span>
                      </td>
                      <td style={{ padding: '0.6rem 0.85rem' }}>
                        <span className={`badge ${evt.drift_type === 'none' ? 'badge-normal' : 'badge-warning'}`}>
                          {evt.drift_type}
                        </span>
                      </td>
                      <td style={{ padding: '0.6rem 0.85rem', fontFamily: 'var(--font-mono)', color: 'var(--terracotta-raw)' }}>
                        {evt.initial_moisture_vwc.toFixed(3)} m³/m³
                      </td>
                      <td style={{ padding: '0.6rem 0.85rem', fontFamily: 'var(--font-mono)', color: 'var(--leaf-green-calibrated)', fontWeight: 700 }}>
                        {evt.corrected_moisture_vwc.toFixed(3)} m³/m³
                      </td>
                      <td style={{ padding: '0.6rem 0.85rem' }}>
                        <ConfidenceRing score={evt.confidence_score} manualReviewFlag={evt.manual_review_flag} size={32} showLabel={false} />
                      </td>
                      <td style={{ padding: '0.6rem 0.85rem' }}>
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
                      <td style={{ padding: '0.6rem 0.85rem', fontFamily: 'var(--font-mono)', fontSize: '0.72rem', color: isFlagged ? 'var(--earth-red-alert)' : 'var(--text-muted)' }}>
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
          <div className="card" style={{ padding: '1.25rem', position: 'sticky', top: '1rem', border: '2px solid var(--navy-muted)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', borderBottom: '1px solid var(--border-sand-gray)', paddingBottom: '0.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Info size={16} color="var(--navy-dark)" />
                <h4 style={{ fontSize: '0.95rem', color: 'var(--navy-dark)', margin: 0 }}>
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
                  fontSize: '0.75rem',
                }}
              >
                Close ✕
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.75rem' }}>
              <div>
                <span style={{ color: 'var(--text-muted)' }}>Sample ID:</span>{' '}
                <strong style={{ fontFamily: 'var(--font-mono)' }}>{selectedEvent.sample_id}</strong>
              </div>

              <div>
                <span style={{ color: 'var(--text-muted)' }}>Timestamp UTC:</span>{' '}
                <span style={{ fontFamily: 'var(--font-mono)' }}>{selectedEvent.timestamp_utc}</span>
              </div>

              <div style={{
                background: 'var(--bg-sand)',
                padding: '0.65rem',
                borderRadius: '6px',
                border: '1px solid var(--border-sand-gray)',
              }}>
                <div style={{ fontWeight: 700, color: 'var(--navy-dark)', marginBottom: '4px' }}>
                  Algorithmic Reasoning Engine:
                </div>
                <p style={{ lineHeight: 1.4, color: 'var(--text-secondary)', margin: 0 }}>
                  {selectedEvent.reason_code === 'ERR_PEER_DIVERGENCE_PERSISTENT_NO_PRECIP'
                    ? `Node ${selectedEvent.node_id.toUpperCase()} diverged by +${selectedEvent.peer_disagreement_score.toFixed(3)} m³/m³ from peer median (${selectedEvent.peer_median_vwc.toFixed(3)} m³/m³). NASA POWER recorded 0.0mm rainfall and SMAP L4 surface reference remained flat (${selectedEvent.smap_surface_vwc?.toFixed(3) ?? '0.231'} m³/m³). Drift score elevated to ${selectedEvent.drift_score.toFixed(2)}. Corrected reading adjusted to ${selectedEvent.corrected_moisture_vwc.toFixed(3)} m³/m³.`
                    : selectedEvent.reason_code === 'ERR_SENSOR_INVARIANT_VALUE_STUCK'
                    ? `Node ${selectedEvent.node_id.toUpperCase()} reported fixed unchanged ADC reading across 12 consecutive frames during diurnal temperature cycle. Suspected stuck probe or ADC freeze.`
                    : `Telemetry verified consistent within ±${selectedEvent.peer_disagreement_score.toFixed(3)} m³/m³ peer envelope and aligned with satellite background context.`}
                </p>
              </div>

              {/* Mathematical Breakdown */}
              <div style={{
                background: 'var(--bg-card-subtle)',
                padding: '0.65rem',
                borderRadius: '6px',
                fontFamily: 'var(--font-mono)',
                fontSize: '0.72rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '3px',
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
