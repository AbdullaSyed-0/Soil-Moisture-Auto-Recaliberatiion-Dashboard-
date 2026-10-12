import React from 'react';
import type { CanonicalTelemetry, DriftType } from '../types/telemetry';
import { NODES_METADATA } from '../services/mockDataGenerator';
import { NodeCard } from '../components/telemetry/NodeCard';
import { ZigbeeMeshField } from '../components/visual/ZigbeeMeshField';
import { DriftAlertBanner } from '../components/telemetry/DriftAlertBanner';
import { CloudRain, FastForward, Play, RotateCcw, Satellite, Sun, Thermometer } from 'lucide-react';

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
}) => {
  // Get slice for the current step
  const startIndex = Math.min(currentStepIndex * 3, Math.max(0, currentDataset.length - 3));
  const currentRecords = currentDataset.slice(startIndex, startIndex + 3);

  const telemetryByNode: Record<string, CanonicalTelemetry> = {};
  currentRecords.forEach(r => {
    telemetryByNode[r.node_id] = r;
  });

  const latestTelemetry = currentRecords[0] || currentDataset[0];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', maxWidth: '1280px', margin: '0 auto', padding: '1rem 0' }}>
      {/* Interactive Simulation / Live Stream Control Toolbar */}
      <section aria-label="Playback and drift controls" className="card" style={{ padding: '0.85rem 1.25rem', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <button
            onClick={onTogglePlay}
            style={{
              background: isPlaying ? 'var(--mustard-amber-drift)' : 'var(--leaf-green-calibrated)',
              color: '#fff',
              border: 'none',
              padding: '0.45rem 1rem',
              borderRadius: '5px',
              fontWeight: 700,
              fontSize: '0.8rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
            }}
          >
            <Play size={14} style={{ transform: isPlaying ? 'rotate(90deg)' : 'none' }} />
            {isPlaying ? 'Pause Simulation' : 'Run Real-Time Telemetry Sim'}
          </button>

          <button
            onClick={onStepForward}
            style={{
              background: 'var(--bg-card-subtle)',
              border: '1px solid var(--border-sand-dark)',
              color: 'var(--navy-dark)',
              padding: '0.45rem 0.85rem',
              borderRadius: '5px',
              fontSize: '0.8rem',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
            }}
          >
            <FastForward size={14} />
            Step (+30 min)
          </button>

          <button
            onClick={onReset}
            style={{
              background: 'none',
              border: '1px solid var(--border-sand-gray)',
              color: 'var(--text-secondary)',
              padding: '0.45rem 0.75rem',
              borderRadius: '5px',
              fontSize: '0.78rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.3rem',
            }}
          >
            <RotateCcw size={13} />
            Reset
          </button>

          <div style={{ fontSize: '0.78rem', color: 'var(--navy-dark)', fontFamily: 'var(--font-mono)' }}>
            Frame <strong>{Math.floor(startIndex / 3) + 1}</strong> / {Math.floor(currentDataset.length / 3)} • Time: <strong>{latestTelemetry?.timestamp_utc.replace('T', ' ').substring(0, 16)} UTC</strong>
          </div>
        </div>

        {/* Drift Scenario Selector */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.78rem' }}>
          <span style={{ fontWeight: 600, color: 'var(--navy-dark)' }}>Active Drift Target Scenario:</span>
          <select
            value={driftScenario}
            onChange={(e) => onChangeDriftScenario(e.target.value as DriftType)}
            style={{
              padding: '0.4rem 0.75rem',
              borderRadius: '5px',
              border: '1.5px solid var(--mustard-amber-drift)',
              background: 'var(--mustard-amber-light)',
              color: 'var(--navy-dark)',
              fontWeight: 700,
              fontSize: '0.78rem',
              fontFamily: 'var(--font-heading)',
              cursor: 'pointer',
            }}
          >
            <option value="gradual">Gradual Aging Drift (+0.130 m³/m³)</option>
            <option value="offset">Step Bias Offset (+0.095 m³/m³)</option>
            <option value="stuck">Stuck / Invariant Probe Value</option>
            <option value="noise">High Electronic Signal Noise</option>
            <option value="none">Baseline Nominal (No Injected Drift)</option>
          </select>
        </div>
      </section>

      {/* High Visibility Alert Banner if manual verification is triggered */}
      <DriftAlertBanner
        telemetryList={currentRecords}
        onInspectNode={(nodeId) => onSelectNode(nodeId)}
      />

      {/* Field-Grid Mesh Topology Map */}
      <ZigbeeMeshField
        telemetryByNode={telemetryByNode}
        selectedNodeId={selectedNodeId}
        onSelectNode={onSelectNode}
      />

      {/* 3 Node Telemetry Cards */}
      <section aria-label="3-node telemetry cards" style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
        gap: '1.25rem',
      }}>
        {NODES_METADATA.map(meta => (
          <NodeCard
            key={meta.id}
            metadata={meta}
            telemetry={telemetryByNode[meta.id]}
            isSelected={selectedNodeId === meta.id}
            onSelect={() => onSelectNode(meta.id)}
          />
        ))}
      </section>

      {/* External Weather & Geospatial Context Snapshot */}
      {latestTelemetry && (
        <section className="card" style={{ padding: '1.25rem', background: '#F8FAF8', border: '1px solid var(--border-sand-gray)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Satellite size={18} color="var(--sky-blue-smap)" />
              <h4 style={{ fontSize: '0.95rem', color: 'var(--navy-dark)', margin: 0 }}>
                Synchronized Geospatial Context (NASA SMAP & NASA POWER API)
              </h4>
            </div>
            <span className="badge badge-smap">
              3-Hourly Regional Boundary Reference
            </span>
          </div>

          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: '1rem',
            fontSize: '0.78rem',
            fontFamily: 'var(--font-mono)',
          }}>
            <div style={{ background: 'var(--bg-card)', padding: '0.65rem 0.85rem', borderRadius: '6px', border: '1px solid var(--border-sand-gray)' }}>
              <div style={{ color: 'var(--text-muted)', fontSize: '0.7rem', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Satellite size={13} color="var(--sky-blue-smap)" /> SMAP SURFACE VWC
              </div>
              <div style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--navy-dark)', marginTop: '2px' }}>
                {latestTelemetry.smap_surface_vwc !== null ? `${latestTelemetry.smap_surface_vwc.toFixed(3)} m³/m³` : 'Sampling Gap'}
              </div>
              <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>0-5cm Assimilated 9km</div>
            </div>

            <div style={{ background: 'var(--bg-card)', padding: '0.65rem 0.85rem', borderRadius: '6px', border: '1px solid var(--border-sand-gray)' }}>
              <div style={{ color: 'var(--text-muted)', fontSize: '0.7rem', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Thermometer size={13} color="var(--terracotta-raw)" /> AIR TEMPERATURE
              </div>
              <div style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--navy-dark)', marginTop: '2px' }}>
                {latestTelemetry.air_temperature_c.toFixed(1)} °C
              </div>
              <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>RH: {latestTelemetry.relative_humidity_pct.toFixed(0)}%</div>
            </div>

            <div style={{ background: 'var(--bg-card)', padding: '0.65rem 0.85rem', borderRadius: '6px', border: '1px solid var(--border-sand-gray)' }}>
              <div style={{ color: 'var(--text-muted)', fontSize: '0.7rem', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <CloudRain size={13} color="var(--sky-blue-smap)" /> PRECIPITATION
              </div>
              <div style={{ fontSize: '1.1rem', fontWeight: 700, color: latestTelemetry.precipitation_mm > 0 ? 'var(--sky-blue-smap)' : 'var(--navy-dark)', marginTop: '2px' }}>
                {latestTelemetry.precipitation_mm.toFixed(1)} mm
              </div>
              <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>Past 1-hr Accumulation</div>
            </div>

            <div style={{ background: 'var(--bg-card)', padding: '0.65rem 0.85rem', borderRadius: '6px', border: '1px solid var(--border-sand-gray)' }}>
              <div style={{ color: 'var(--text-muted)', fontSize: '0.7rem', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Sun size={13} color="var(--mustard-amber-drift)" /> SOLAR IRRADIANCE
              </div>
              <div style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--navy-dark)', marginTop: '2px' }}>
                {latestTelemetry.solar_radiation.toFixed(0)} W/m²
              </div>
              <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>Wind: {latestTelemetry.wind_speed_mps.toFixed(1)} m/s</div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
