import React from 'react';
import type { CanonicalTelemetry } from '../types/telemetry';
import { DriftEventTable } from '../components/events/DriftEventTable';
import { ShieldAlert, Activity } from 'lucide-react';

interface DriftEventsViewProps {
  telemetryDataset: CanonicalTelemetry[];
  theme?: 'light' | 'dark';
}

export const DriftEventsView: React.FC<DriftEventsViewProps> = ({ telemetryDataset, theme }) => {
  const isDark = theme === 'dark';
  const flaggedEvents = telemetryDataset.filter(r => r.manual_review_flag);
  const compensatedEvents = telemetryDataset.filter(r => r.drift_score > 0.4 && !r.manual_review_flag);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.75rem', maxWidth: '1440px', margin: '0 auto', padding: '0 0.5rem' }}>
      {/* Top Audit Hero Header */}
      <section className="card" style={{
        padding: '1.75rem 2rem',
        background: isDark ? 'var(--bg-card)' : 'linear-gradient(135deg, #FFFDF8 0%, #FBF6EC 100%)',
        border: '1px solid var(--border-sand-gray)',
        borderRadius: '20px',
        boxShadow: 'var(--shadow-sm)'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1.25rem' }}>
          <div>
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '4px 10px',
              borderRadius: '999px',
              background: isDark ? 'rgba(235, 87, 87, 0.15)' : 'var(--earth-red-light)',
              color: isDark ? '#FF8E8E' : 'var(--earth-red-alert)',
              fontSize: '0.68rem',
              fontWeight: 800,
              textTransform: 'uppercase',
              letterSpacing: '0.08em',
              marginBottom: '0.75rem'
            }}>
              <ShieldAlert size={14} />
              <span>SYSTEM DRIFT AUDIT & INCIDENT LOG</span>
            </div>
            <h2 style={{
              fontFamily: 'var(--font-heading)',
              fontSize: '1.75rem',
              fontWeight: 800,
              color: 'var(--navy-dark)',
              margin: '0 0 0.4rem 0',
              letterSpacing: '-0.02em',
              lineHeight: 1.2
            }}>
              Drift Diagnostic Events & Verification Audit Log
            </h2>
            <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', margin: 0, maxWidth: '780px', lineHeight: 1.5 }}>
              Comprehensive audit trail of detected spatial sensor anomalies, automated software model compensation actions, and low-confidence manual laboratory verification flags.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '0.75rem', fontSize: '0.8rem', fontFamily: 'var(--font-mono)', flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{
              background: isDark ? 'rgba(235, 87, 87, 0.15)' : 'var(--earth-red-light)',
              padding: '0.5rem 0.9rem',
              borderRadius: '10px',
              border: isDark ? '1px solid rgba(235, 87, 87, 0.3)' : '1px solid rgba(179,58,58,0.3)',
              color: isDark ? '#FF8E8E' : 'var(--earth-red-alert)',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem'
            }}>
              <ShieldAlert size={14} />
              <span>{flaggedEvents.length} Manual Review Triggers</span>
            </div>
            <div style={{
              background: isDark ? 'rgba(245, 184, 56, 0.15)' : 'var(--mustard-amber-light)',
              padding: '0.5rem 0.9rem',
              borderRadius: '10px',
              border: isDark ? '1px solid rgba(245, 184, 56, 0.3)' : '1px solid rgba(217,154,24,0.3)',
              color: isDark ? '#F5B838' : 'var(--mustard-amber-drift)',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem'
            }}>
              <Activity size={14} />
              <span>{compensatedEvents.length} Auto-Calibrated Records</span>
            </div>
          </div>
        </div>
      </section>

      {/* Main Drift Event Table with Inspector */}
      <DriftEventTable telemetryList={telemetryDataset} theme={theme} />
    </div>
  );
};
