import React from 'react';
import type { CanonicalTelemetry } from '../../types/telemetry';
import { ArrowRight, ShieldAlert } from 'lucide-react';

interface DriftAlertBannerProps {
  telemetryList: CanonicalTelemetry[];
  onInspectNode: (nodeId: string) => void;
}

export const DriftAlertBanner: React.FC<DriftAlertBannerProps> = ({
  telemetryList,
  onInspectNode,
}) => {
  const latestByNode = new Map<string, CanonicalTelemetry>();
  for (const item of telemetryList) {
    const existing = latestByNode.get(item.node_id);
    if (!existing || new Date(item.timestamp_utc) > new Date(existing.timestamp_utc)) {
      latestByNode.set(item.node_id, item);
    }
  }

  const flaggedNodes = Array.from(latestByNode.values()).filter(r => r.manual_review_flag || r.drift_score > 0.6);

  if (flaggedNodes.length === 0) return null;

  return (
    <div style={{
      background: 'var(--earth-red-light)',
      border: '1px solid rgba(179, 58, 58, 0.45)',
      borderRadius: '8px',
      padding: '1rem 1.25rem',
      marginBottom: '1.25rem',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
      gap: '1rem',
      boxShadow: 'var(--shadow-sm)',
    }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.85rem' }}>
        <div style={{
          background: 'var(--earth-red-alert)',
          color: '#fff',
          padding: '0.45rem',
          borderRadius: '6px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          marginTop: '2px',
        }}>
          <ShieldAlert size={22} className="pulse-alert" />
        </div>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <h4 style={{ color: 'var(--earth-red-alert)', fontSize: '0.95rem', margin: 0 }}>
              System Alert: Sensor Drift Anomaly Flagged for Manual Verification
            </h4>
            <span className="badge badge-danger">
              {flaggedNodes.length} Node Action Required
            </span>
          </div>
          <p style={{ fontSize: '0.8rem', color: '#732626', margin: '4px 0 0 0', lineHeight: 1.4 }}>
            {flaggedNodes.map(n => (
              <span key={n.node_id}>
                <strong>{n.node_id.toUpperCase()}</strong>: Injected {n.drift_type} drift detected (Disagreement: +{n.peer_disagreement_score.toFixed(3)} m³/m³ with zero precipitation). Confidence reduced to {(n.confidence_score * 100).toFixed(0)}%. Software calibration applied.
              </span>
            ))}
          </p>
        </div>
      </div>

      <button
        onClick={() => onInspectNode(flaggedNodes[0].node_id)}
        style={{
          background: 'var(--earth-red-alert)',
          color: '#fff',
          border: 'none',
          padding: '0.45rem 0.9rem',
          borderRadius: '5px',
          fontSize: '0.78rem',
          fontWeight: 700,
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          gap: '0.4rem',
        }}
      >
        <span>Inspect Diagnostics</span>
        <ArrowRight size={14} />
      </button>
    </div>
  );
};
