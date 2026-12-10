import React from 'react';
import type { CanonicalTelemetry, NodeMetadata } from '../../types/telemetry';
import { SoilProfileAccent } from '../visual/SoilProfileAccent';
import { ConfidenceRing } from '../visual/ConfidenceRing';
import { BatteryCharging, Cpu, Radio, ShieldAlert } from 'lucide-react';

interface NodeCardProps {
  metadata: NodeMetadata;
  telemetry?: CanonicalTelemetry;
  isSelected: boolean;
  onSelect: () => void;
  theme?: 'light' | 'dark';
}

export const NodeCard: React.FC<NodeCardProps> = ({
  metadata,
  telemetry,
  isSelected,
  onSelect,
  theme = 'light',
}) => {
  const isDark = theme === 'dark';

  if (!telemetry) {
    return (
      <div className="card" style={{ padding: '1.5rem', borderRadius: '20px', opacity: 0.6 }}>
        <SoilProfileAccent depthCm={metadata.depthCm} soilLayer={metadata.soilLayer} />
        <h3 style={{ fontSize: '1rem', marginTop: '0.75rem', fontFamily: 'var(--font-heading)', color: 'var(--navy-dark)' }}>{metadata.name}</h3>
        <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>No telemetry frames received yet.</p>
      </div>
    );
  }

  const isDrifting = telemetry.drift_score > 0.45 || telemetry.manual_review_flag;
  const isTargetNode = metadata.isDriftTarget;

  return (
    <div
      onClick={onSelect}
      className={`card ${isDrifting && isTargetNode ? 'drifting-node-halo' : ''}`}
      style={{
        padding: '1.6rem 1.75rem',
        borderRadius: '20px',
        cursor: 'pointer',
        border: isSelected
          ? '2px solid var(--leaf-green-calibrated)'
          : isDrifting
          ? '2px solid var(--mustard-amber-drift)'
          : '1px solid var(--border-sand-gray)',
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        gap: '1rem',
        background: isSelected ? (isDark ? 'rgba(69, 186, 130, 0.12)' : 'var(--bg-card)') : 'var(--bg-card)',
        boxShadow: isSelected ? 'var(--shadow-md)' : 'var(--shadow-sm)',
        transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
      }}
    >
      {/* Soil Strata Indicator Accent */}
      <SoilProfileAccent depthCm={telemetry.probe_depth_cm} soilLayer={metadata.soilLayer} />

      {/* Header: Node Name, Role & Status */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Cpu size={16} color="var(--navy-dark)" />
            <h3 style={{ fontSize: '1.05rem', color: 'var(--navy-dark)' }}>
              {metadata.name}
            </h3>
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: '2px', fontFamily: 'var(--font-mono)' }}>
            ID: {telemetry.node_id} • FW: {telemetry.firmware_version} • Seq #{telemetry.packet_sequence}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.25rem' }}>
          <span className={`badge ${telemetry.zigbee_role === 'coordinator' ? 'badge-info' : 'badge-normal'}`}>
            {telemetry.zigbee_role}
          </span>
          <span style={{ fontSize: '0.68rem', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
            {telemetry.timestamp_utc.split('T')[1]?.replace('Z', ' UTC')}
          </span>
        </div>
      </div>

      {/* Manual Review Callout if Triggered */}
      {telemetry.manual_review_flag && (
        <div style={{
          background: 'var(--earth-red-light)',
          border: '1px solid rgba(179, 58, 58, 0.4)',
          borderRadius: '6px',
          padding: '0.5rem 0.75rem',
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
        }}>
          <ShieldAlert size={18} color="var(--earth-red-alert)" className="pulse-alert" />
          <div style={{ fontSize: '0.75rem', color: 'var(--earth-red-alert)', fontWeight: 600 }}>
            MANUAL VERIFICATION REQUIRED
            <div style={{ fontSize: '0.68rem', fontWeight: 400, fontFamily: 'var(--font-mono)' }}>
              Code: {telemetry.reason_code}
            </div>
          </div>
        </div>
      )}

      {/* Primary Moisture Comparison (Raw vs Calibrated) */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        gap: '0.65rem',
        background: isDark ? 'rgba(32, 44, 56, 0.4)' : 'var(--bg-sand)',
        padding: '0.85rem',
        borderRadius: '12px',
        border: '1px solid var(--border-sand-gray)',
      }}>
        {/* Raw Sensor Estimate */}
        <div>
          <div style={{ fontSize: '0.7rem', color: 'var(--terracotta-raw)', fontWeight: 700, textTransform: 'uppercase' }}>
            Raw Estimate (Uncorrected)
          </div>
          <div style={{
            fontSize: '1.25rem',
            fontWeight: 700,
            fontFamily: 'var(--font-mono)',
            color: 'var(--terracotta-raw)',
          }}>
            {telemetry.initial_moisture_vwc.toFixed(3)}
            <span style={{ fontSize: '0.72rem', fontWeight: 500, marginLeft: '3px' }}>m³/m³</span>
          </div>
          <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
            ADC: {telemetry.raw_adc} ({telemetry.sensor_voltage_v.toFixed(2)} V)
          </div>
        </div>

        {/* Corrected Moisture Estimate */}
        <div style={{ borderLeft: '1px solid var(--border-sand-gray)', paddingLeft: '0.65rem' }}>
          <div style={{ fontSize: '0.7rem', color: 'var(--leaf-green-calibrated)', fontWeight: 700, textTransform: 'uppercase' }}>
            Calibrated Output
          </div>
          <div style={{
            fontSize: '1.25rem',
            fontWeight: 700,
            fontFamily: 'var(--font-mono)',
            color: 'var(--leaf-green-calibrated)',
          }}>
            {telemetry.corrected_moisture_vwc.toFixed(3)}
            <span style={{ fontSize: '0.72rem', fontWeight: 500, marginLeft: '3px' }}>m³/m³</span>
          </div>
          <div style={{ fontSize: '0.68rem', color: 'var(--leaf-green-calibrated)', fontFamily: 'var(--font-mono)' }}>
            {telemetry.drift_score > 0.4 ? `Drift Adj: -${(telemetry.initial_moisture_vwc - telemetry.corrected_moisture_vwc).toFixed(3)}` : 'Residual: Nominal'}
          </div>
        </div>
      </div>

      {/* Hardware & Network Layer Details */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(3, 1fr)',
        gap: '0.5rem',
        fontSize: '0.72rem',
        fontFamily: 'var(--font-mono)',
        color: 'var(--text-secondary)',
      }}>
        <div style={{ background: isDark ? 'rgba(32, 44, 56, 0.6)' : 'var(--bg-card-subtle)', padding: '0.45rem 0.6rem', borderRadius: '8px' }}>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.65rem' }}>PEER DISAGREE</div>
          <div style={{ fontWeight: 600, color: telemetry.peer_disagreement_score > 0.05 ? 'var(--mustard-amber-drift)' : 'var(--navy-dark)' }}>
            {telemetry.peer_disagreement_score.toFixed(3)} m³/m³
          </div>
        </div>

        <div style={{ background: isDark ? 'rgba(32, 44, 56, 0.6)' : 'var(--bg-card-subtle)', padding: '0.45rem 0.6rem', borderRadius: '8px' }}>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.65rem' }}>BATTERY SUPPLY</div>
          <div style={{ fontWeight: 600, color: 'var(--navy-dark)', display: 'flex', alignItems: 'center', gap: '3px' }}>
            <BatteryCharging size={12} color="var(--leaf-green-calibrated)" />
            {telemetry.battery_voltage_v.toFixed(2)} V
          </div>
        </div>

        <div style={{ background: isDark ? 'rgba(32, 44, 56, 0.6)' : 'var(--bg-card-subtle)', padding: '0.45rem 0.6rem', borderRadius: '8px' }}>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.65rem' }}>ZIGBEE LINK</div>
          <div style={{ fontWeight: 600, color: 'var(--navy-dark)', display: 'flex', alignItems: 'center', gap: '3px' }}>
            <Radio size={12} color="var(--indigo-peer)" />
            {telemetry.rssi_dbm} dBm
          </div>
        </div>
      </div>

      {/* Model Confidence Gauge & Drift Classifier */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderTop: '1px solid var(--border-sand-gray)',
        paddingTop: '0.75rem',
      }}>
        <ConfidenceRing
          score={telemetry.confidence_score}
          manualReviewFlag={telemetry.manual_review_flag}
          size={48}
        />

        <div style={{ textAlign: 'right', fontSize: '0.72rem' }}>
          <div style={{ color: 'var(--text-muted)', textTransform: 'uppercase', fontSize: '0.65rem' }}>
            Drift Classifier
          </div>
          <div style={{
            fontFamily: 'var(--font-mono)',
            fontWeight: 700,
            color: isDrifting ? 'var(--mustard-amber-drift)' : 'var(--leaf-green-calibrated)',
          }}>
            Score: {telemetry.drift_score.toFixed(2)} ({telemetry.drift_type})
          </div>
        </div>
      </div>
    </div>
  );
};
