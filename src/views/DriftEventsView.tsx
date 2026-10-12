import React from 'react';
import type { CanonicalTelemetry } from '../types/telemetry';
import { DriftEventTable } from '../components/events/DriftEventTable';
import { ShieldAlert } from 'lucide-react';

interface DriftEventsViewProps {
  telemetryDataset: CanonicalTelemetry[];
}

export const DriftEventsView: React.FC<DriftEventsViewProps> = ({ telemetryDataset }) => {
  const flaggedEvents = telemetryDataset.filter(r => r.manual_review_flag);
  const compensatedEvents = telemetryDataset.filter(r => r.drift_score > 0.4 && !r.manual_review_flag);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', maxWidth: '1280px', margin: '0 auto', padding: '1rem 0' }}>
      {/* Top Audit Header */}
      <section className="card" style={{ padding: '1.5rem', background: 'linear-gradient(135deg, #FFFDF8 0%, #FBF6EC 100%)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem' }}>
              <ShieldAlert size={22} color="var(--earth-red-alert)" />
              <h2 style={{ fontSize: '1.3rem', color: 'var(--navy-dark)', margin: 0 }}>
                Drift Diagnostic Events & Verification Audit Log
              </h2>
            </div>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: 0 }}>
              Audit trail of detected spatial anomalies, software compensation actions, and low-confidence manual verification triggers.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '0.75rem', fontSize: '0.78rem', fontFamily: 'var(--font-mono)' }}>
            <div style={{ background: 'var(--earth-red-light)', padding: '0.4rem 0.75rem', borderRadius: '5px', border: '1px solid rgba(179,58,58,0.3)', color: 'var(--earth-red-alert)', fontWeight: 700 }}>
              {flaggedEvents.length} Manual Review Triggers
            </div>
            <div style={{ background: 'var(--mustard-amber-light)', padding: '0.4rem 0.75rem', borderRadius: '5px', border: '1px solid rgba(217,154,24,0.3)', color: '#946508', fontWeight: 700 }}>
              {compensatedEvents.length} Auto-Calibrated Records
            </div>
          </div>
        </div>
      </section>

      {/* Main Drift Event Table with Inspector */}
      <DriftEventTable telemetryList={telemetryDataset} />
    </div>
  );
};
