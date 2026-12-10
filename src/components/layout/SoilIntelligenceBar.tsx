import React from 'react';
import type { SystemStats } from '../../types/telemetry';
import { Activity, AlertTriangle, CheckCircle, Radio, Satellite, ShieldAlert } from 'lucide-react';

interface SoilIntelligenceBarProps {
  stats: SystemStats;
  activeMode: 'mock' | 'csv' | 'rest';
  onOpenCsvModal: () => void;
  onOpenApiModal: () => void;
}

export const SoilIntelligenceBar: React.FC<SoilIntelligenceBarProps> = ({
  stats,
  activeMode,
  onOpenCsvModal,
  onOpenApiModal,
}) => {
  return (
    <aside aria-label="System status overview" style={{
      background: 'var(--bg-card-subtle)',
      color: 'var(--navy-dark)',
      padding: '0.55rem 1.25rem',
      fontSize: '0.8rem',
      display: 'flex',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: '1rem',
      borderBottom: '1px solid var(--border-sand-dark)',
      boxShadow: 'var(--shadow-sm)',
    }}>
      {/* Live System Indicators */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem', flexWrap: 'wrap' }}>
        {/* Node Health */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <Radio size={15} color="var(--leaf-green-calibrated)" style={{ filter: 'brightness(1.5)' }} />
          <span style={{ fontWeight: 600 }}>
            {stats.onlineNodes}/{stats.totalNodes} Nodes Online
          </span>
          <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>[Zigbee 802.15.4]</span>
        </div>

        {/* Drift Status */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          {stats.activeDriftAlerts > 0 ? (
            <>
              <AlertTriangle size={15} color="var(--mustard-amber-drift)" />
              <span style={{ color: '#FAD87F', fontWeight: 600 }}>
                Node 3: Suspected Injected Drift Active
              </span>
            </>
          ) : (
            <>
              <CheckCircle size={15} color="#8CE0A8" />
              <span style={{ color: '#E4F4EC' }}>All Nodes Baseline Nominal</span>
            </>
          )}
        </div>

        {/* Manual Review Alert */}
        {stats.manualReviewRequiredCount > 0 && (
          <div className="pulse-alert" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <ShieldAlert size={15} color="#FF7A7A" />
            <span style={{ color: '#FFB8B8', fontWeight: 700 }}>
              {stats.manualReviewRequiredCount} Manual Verification Required
            </span>
          </div>
        )}

        {/* NASA SMAP Status */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <Satellite size={15} color="var(--sky-blue-smap)" style={{ filter: 'brightness(1.3)' }} />
          <span>NASA SMAP SPL4SMGP/008:</span>
          <span style={{
            fontFamily: 'var(--font-mono)',
            fontSize: '0.72rem',
            color: stats.smapStatus === 'nominal' ? '#A2DEFA' : '#F7B731',
            textTransform: 'uppercase'
          }}>
            {stats.smapStatus} (9km External Ref)
          </span>
        </div>
      </div>

      {/* Mode Selector & Action Buttons */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.75rem' }}>
          <Activity size={14} color="#A0B3C5" />
          <span style={{ color: '#C2D1DE' }}>Data Pipeline:</span>
          <span style={{
            fontFamily: 'var(--font-mono)',
            fontWeight: 600,
            color: '#FFFDF8',
            background: 'rgba(255,255,255,0.12)',
            padding: '2px 6px',
            borderRadius: '4px'
          }}>
            {activeMode === 'mock' ? 'Mock Scenario Playback' : activeMode === 'csv' ? 'Custom CSV Ingested' : 'REST Bridge'}
          </span>
        </div>

        <button
          onClick={onOpenCsvModal}
          style={{
            background: activeMode === 'csv' ? 'var(--indigo-peer)' : 'rgba(255,255,255,0.1)',
            border: '1px solid rgba(255,255,255,0.2)',
            color: '#FFFDF8',
            padding: '3px 9px',
            borderRadius: '4px',
            cursor: 'pointer',
            fontSize: '0.72rem',
            fontWeight: 600,
          }}
        >
          Upload CSV
        </button>

        <button
          onClick={onOpenApiModal}
          style={{
            background: activeMode === 'rest' ? 'var(--leaf-green-calibrated)' : 'rgba(255,255,255,0.1)',
            border: '1px solid rgba(255,255,255,0.2)',
            color: '#FFFDF8',
            padding: '3px 9px',
            borderRadius: '4px',
            cursor: 'pointer',
            fontSize: '0.72rem',
            fontWeight: 600,
          }}
        >
          REST API ⚙
        </button>
      </div>
    </aside>
  );
};
