import React, { useState } from 'react';
import type { CanonicalTelemetry } from '../types/telemetry';
import { ZigbeeMeshField } from '../components/visual/ZigbeeMeshField';
import { NODES_METADATA } from '../services/mockDataGenerator';
import { Radio, Compass, Signal, Thermometer, Droplets } from 'lucide-react';

interface VisualsViewProps {
  telemetryDataset: CanonicalTelemetry[];
  selectedNodeId: string;
  onSelectNode: (nodeId: string) => void;
}

export const VisualsView: React.FC<VisualsViewProps> = ({
  telemetryDataset,
  selectedNodeId,
  onSelectNode,
}) => {
  const [activeLayer, setActiveLayer] = useState<'all' | 'topsoil' | 'rootzone'>('all');

  // Grab latest readings for each node
  const latestByNode: Record<string, CanonicalTelemetry> = {};
  for (let i = telemetryDataset.length - 1; i >= 0; i--) {
    const rec = telemetryDataset[i];
    if (!latestByNode[rec.node_id]) {
      latestByNode[rec.node_id] = rec;
    }
  }

  return (
    <div style={{ maxWidth: '1350px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      
      {/* Header Section */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        flexWrap: 'wrap',
        gap: '1rem',
        background: 'var(--bg-card)',
        padding: '1.5rem 2rem',
        borderRadius: '16px',
        border: '1px solid var(--border-sand-gray)',
        boxShadow: 'var(--shadow-sm)',
      }}>
        <div>
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            background: 'var(--indigo-peer-light)',
            color: 'var(--indigo-peer)',
            padding: '0.25rem 0.65rem',
            borderRadius: '6px',
            fontSize: '0.72rem',
            fontWeight: 700,
            fontFamily: 'var(--font-mono)',
            marginBottom: '0.5rem',
          }}>
            <Compass size={14} />
            <span>FIELD GRID TOPOLOGY</span>
          </div>
          <h2 style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--navy-dark)', fontFamily: 'var(--font-heading)', margin: 0 }}>
            Spatial Node Arrangement & RF Link Quality
          </h2>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '0.35rem', margin: 0 }}>
            Visual map of sensor probes across experimental agriculture test plots, depth layer stratification, and Zigbee/LoRa mesh connectivity.
          </p>
        </div>

        {/* Filter / Layer Toggles */}
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          {(['all', 'topsoil', 'rootzone'] as const).map(layer => (
            <button
              key={layer}
              onClick={() => setActiveLayer(layer)}
              style={{
                padding: '0.45rem 0.9rem',
                borderRadius: '8px',
                border: '1px solid',
                borderColor: activeLayer === layer ? 'var(--indigo-peer)' : 'var(--border-sand-gray)',
                background: activeLayer === layer ? 'var(--indigo-peer)' : 'var(--bg-card-subtle)',
                color: activeLayer === layer ? '#FFFDF8' : 'var(--navy-dark)',
                fontSize: '0.78rem',
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'all 0.2s ease',
              }}
            >
              {layer.toUpperCase()} DEPTH
            </button>
          ))}
        </div>
      </div>

      {/* Main Interactive Visual Mesh Canvas */}
      <ZigbeeMeshField 
        telemetryByNode={latestByNode}
        selectedNodeId={selectedNodeId}
        onSelectNode={onSelectNode}
      />

      {/* Detailed Spatial Cards for the 3 Nodes */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))',
        gap: '1.5rem',
      }}>
        {NODES_METADATA.map((node) => {
          const telem = latestByNode[node.id];
          const isSelected = node.id === selectedNodeId;
          const isDrifting = telem && telem.drift_score > 0.4;

          return (
            <div
              key={node.id}
              onClick={() => onSelectNode(node.id)}
              style={{
                background: 'var(--bg-card)',
                border: `2px solid ${isSelected ? 'var(--indigo-peer)' : isDrifting ? 'var(--mustard-amber-drift)' : 'var(--border-sand-gray)'}`,
                borderRadius: '16px',
                padding: '1.5rem',
                boxShadow: isSelected ? 'var(--shadow-md)' : 'var(--shadow-sm)',
                cursor: 'pointer',
                transition: 'all 0.22s ease',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  <div style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '10px',
                    background: isSelected ? 'var(--indigo-peer)' : 'var(--bg-card-subtle)',
                    color: isSelected ? '#FFFDF8' : 'var(--navy-dark)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                    <Radio size={18} />
                  </div>
                  <div>
                    <h4 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--navy-dark)', margin: 0 }}>
                      {node.name}
                    </h4>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                      ID: {node.id} • {node.role}
                    </span>
                  </div>
                </div>

                <span style={{
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  padding: '3px 8px',
                  borderRadius: '6px',
                  background: isDrifting ? 'var(--mustard-amber-light)' : 'var(--leaf-green-light)',
                  color: isDrifting ? 'var(--mustard-amber-drift)' : 'var(--leaf-green-calibrated)',
                }}>
                  {isDrifting ? 'DRIFT ALERT' : 'OPTIMAL'}
                </span>
              </div>

              {/* Spatial Coordinates & Depth Specs */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '0.75rem',
                background: 'var(--bg-card-subtle)',
                padding: '0.85rem',
                borderRadius: '10px',
                marginBottom: '1rem',
                fontSize: '0.76rem',
              }}>
                <div>
                  <span style={{ color: 'var(--text-muted)' }}>Location:</span>
                  <div style={{ fontWeight: 600, color: 'var(--navy-dark)' }}>{node.lat.toFixed(4)}°N, {node.lon.toFixed(4)}°E</div>
                </div>
                <div>
                  <span style={{ color: 'var(--text-muted)' }}>Probe Depth:</span>
                  <div style={{ fontWeight: 600, color: 'var(--navy-dark)' }}>{node.depthCm} cm ({node.soilLayer})</div>
                </div>
                <div>
                  <span style={{ color: 'var(--text-muted)' }}>Layer Type:</span>
                  <div style={{ fontWeight: 600, color: 'var(--navy-dark)' }}>{node.soilLayer} Horizon</div>
                </div>
                <div>
                  <span style={{ color: 'var(--text-muted)' }}>Protocol:</span>
                  <div style={{ fontWeight: 600, color: 'var(--navy-dark)' }}>ESP-NOW / Zigbee Mesh</div>
                </div>
              </div>

              {/* Live Moisture & Temperature Metrics */}
              {telem && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '0.5rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <Droplets size={16} color="var(--leaf-green-calibrated)" />
                    <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--leaf-green-calibrated)', fontFamily: 'var(--font-mono)' }}>
                      {(telem.corrected_moisture_vwc * 100).toFixed(1)}% VWC
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <Thermometer size={16} color="var(--terracotta-raw)" />
                    <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--navy-dark)', fontFamily: 'var(--font-mono)' }}>
                      {telem.air_temperature_c.toFixed(1)} °C
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <Signal size={14} color="var(--indigo-peer)" />
                    <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                      {telem.rssi_dbm} dBm
                    </span>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

    </div>
  );
};
