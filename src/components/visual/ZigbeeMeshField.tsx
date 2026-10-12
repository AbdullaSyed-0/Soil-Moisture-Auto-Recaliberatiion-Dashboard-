import React from 'react';
import type { CanonicalTelemetry } from '../../types/telemetry';

interface ZigbeeMeshFieldProps {
  telemetryByNode: Record<string, CanonicalTelemetry>;
  selectedNodeId: string;
  onSelectNode: (nodeId: string) => void;
}

export const ZigbeeMeshField: React.FC<ZigbeeMeshFieldProps> = ({
  telemetryByNode,
  selectedNodeId,
  onSelectNode,
}) => {
  const n1 = telemetryByNode['node-1'];
  const n2 = telemetryByNode['node-2'];
  const n3 = telemetryByNode['node-3'];

  // Canvas positions for layout
  const pos1 = { x: 140, y: 160 }; // Node 1 (Coordinator)
  const pos2 = { x: 420, y: 110 }; // Node 2 (Router)
  const pos3 = { x: 680, y: 180 }; // Node 3 (End Device)

  const n3IsDrifting = n3 && (n3.drift_score > 0.4 || n3.manual_review_flag);

  return (
    <div className="card" style={{ padding: '1.25rem', position: 'relative', overflow: 'hidden' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
        <div>
          <h3 style={{ fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ display: 'inline-block', width: '8px', height: '8px', borderRadius: '50%', background: 'var(--indigo-peer)' }} />
            Field-Grid Zigbee Mesh Topology & RF Link Quality
          </h3>
          <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
            Physical soil plot grid (VIT Experimental Plot A) • 2.4 GHz IEEE 802.15.4 • Select node to inspect
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', fontSize: '0.75rem' }}>
          <span className="badge badge-info">Coordinator: Node 1</span>
          <span className="badge badge-info">Router: Node 2</span>
          <span className={`badge ${n3IsDrifting ? 'badge-warning' : 'badge-normal'}`}>
            End Device: Node 3 {n3IsDrifting ? '(Drifting)' : ''}
          </span>
        </div>
      </div>

      {/* SVG Canvas */}
      <div style={{ width: '100%', height: '260px', background: 'var(--bg-sand)', borderRadius: '8px', border: '1px solid var(--border-sand-gray)', position: 'relative' }}>
        <svg width="100%" height="100%" viewBox="0 0 820 260" preserveAspectRatio="xMidYMid meet">
          <defs>
            {/* Grid Pattern */}
            <pattern id="soilGrid" width="30" height="30" patternUnits="userSpaceOnUse">
              <path d="M 30 0 L 0 0 0 30" fill="none" stroke="var(--border-sand-gray)" strokeWidth="0.75" strokeDasharray="2,2" />
            </pattern>
            {/* Arrow Marker */}
            <marker id="arrowHead" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
              <polygon points="0 0, 6 3, 0 6" fill="var(--indigo-peer)" />
            </marker>
          </defs>

          {/* Background Grid */}
          <rect width="100%" height="100%" fill="url(#soilGrid)" opacity="0.6" />

          {/* Contour / Field Zones */}
          <ellipse cx="400" cy="140" rx="360" ry="100" fill="var(--bg-card-subtle)" opacity="0.35" stroke="var(--border-sand-gray)" strokeDasharray="4,4" />

          {/* Link 2 -> 1 (Router to Coordinator) */}
          <line
            x1={pos2.x}
            y1={pos2.y}
            x2={pos1.x}
            y2={pos1.y}
            stroke="var(--indigo-peer)"
            strokeWidth="2.5"
            strokeDasharray="6,4"
          />
          {/* Link 3 -> 2 (End Device to Router) */}
          <line
            x1={pos3.x}
            y1={pos3.y}
            x2={pos2.x}
            y2={pos2.y}
            stroke="var(--indigo-peer)"
            strokeWidth="2.5"
            strokeDasharray="6,4"
          />

          {/* RF Link Badges */}
          <g transform={`translate(${(pos1.x + pos2.x) / 2 - 45}, ${(pos1.y + pos2.y) / 2 - 12})`}>
            <rect width="90" height="22" rx="4" fill="var(--bg-card)" stroke="var(--indigo-peer)" strokeWidth="1" />
            <text x="45" y="15" textAnchor="middle" fontSize="10" fontFamily="var(--font-mono)" fill="var(--navy-dark)">
              {n1 ? `${n1.rssi_dbm} dBm | LQI ${n1.lqi}` : '-62 dBm'}
            </text>
          </g>

          <g transform={`translate(${(pos2.x + pos3.x) / 2 - 45}, ${(pos2.y + pos3.y) / 2 - 12})`}>
            <rect width="90" height="22" rx="4" fill="var(--bg-card)" stroke="var(--indigo-peer)" strokeWidth="1" />
            <text x="45" y="15" textAnchor="middle" fontSize="10" fontFamily="var(--font-mono)" fill="var(--navy-dark)">
              {n3 ? `${n3.rssi_dbm} dBm | LQI ${n3.lqi}` : '-78 dBm'}
            </text>
          </g>

          {/* NODE 1 (Coordinator) */}
          <g
            transform={`translate(${pos1.x}, ${pos1.y})`}
            onClick={() => onSelectNode('node-1')}
            style={{ cursor: 'pointer' }}
          >
            <circle r="26" fill={selectedNodeId === 'node-1' ? 'var(--bg-accent-light)' : 'var(--bg-card)'} stroke="var(--navy-dark)" strokeWidth="3" />
            <circle r="18" fill="var(--leaf-green-calibrated)" opacity="0.9" />
            <text x="0" y="4" textAnchor="middle" fontSize="11" fontWeight="bold" fill="#fff" fontFamily="var(--font-heading)">
              N1
            </text>
            {/* Label box */}
            <rect x="-65" y="32" width="130" height="34" rx="4" fill="var(--bg-card)" stroke="var(--border-sand-dark)" strokeWidth="1" />
            <text x="0" y="46" textAnchor="middle" fontSize="10" fontWeight="bold" fill="var(--navy-dark)">
              Node 1 (Coordinator)
            </text>
            <text x="0" y="59" textAnchor="middle" fontSize="9" fontFamily="var(--font-mono)" fill="var(--leaf-green-calibrated)">
              {n1 ? `${n1.initial_moisture_vwc.toFixed(3)} m³/m³ (10cm)` : '0.245 m³/m³'}
            </text>
          </g>

          {/* NODE 2 (Router) */}
          <g
            transform={`translate(${pos2.x}, ${pos2.y})`}
            onClick={() => onSelectNode('node-2')}
            style={{ cursor: 'pointer' }}
          >
            <circle r="26" fill={selectedNodeId === 'node-2' ? 'var(--bg-accent-light)' : 'var(--bg-card)'} stroke="var(--indigo-peer)" strokeWidth="3" />
            <circle r="18" fill="var(--indigo-peer)" opacity="0.9" />
            <text x="0" y="4" textAnchor="middle" fontSize="11" fontWeight="bold" fill="#fff" fontFamily="var(--font-heading)">
              N2
            </text>
            {/* Label box */}
            <rect x="-60" y="32" width="120" height="34" rx="4" fill="var(--bg-card)" stroke="var(--border-sand-dark)" strokeWidth="1" />
            <text x="0" y="46" textAnchor="middle" fontSize="10" fontWeight="bold" fill="var(--navy-dark)">
              Node 2 (Router)
            </text>
            <text x="0" y="59" textAnchor="middle" fontSize="9" fontFamily="var(--font-mono)" fill="var(--indigo-peer)">
              {n2 ? `${n2.initial_moisture_vwc.toFixed(3)} m³/m³ (20cm)` : '0.252 m³/m³'}
            </text>
          </g>

          {/* NODE 3 (End Device / Drift Target) */}
          <g
            transform={`translate(${pos3.x}, ${pos3.y})`}
            onClick={() => onSelectNode('node-3')}
            style={{ cursor: 'pointer' }}
          >
            {/* Halo pulse if drifting */}
            {n3IsDrifting && (
              <circle r="36" fill="none" stroke="var(--mustard-amber-drift)" strokeWidth="3" opacity="0.8">
                <animate attributeName="r" values="26;42;26" dur="2s" repeatCount="indefinite" />
                <animate attributeName="opacity" values="0.9;0.1;0.9" dur="2s" repeatCount="indefinite" />
              </circle>
            )}
            <circle
              r="26"
              fill={selectedNodeId === 'node-3' ? 'var(--bg-accent-light)' : 'var(--bg-card)'}
              stroke={n3IsDrifting ? 'var(--mustard-amber-drift)' : 'var(--navy-dark)'}
              strokeWidth="3"
            />
            <circle r="18" fill={n3IsDrifting ? 'var(--terracotta-raw)' : 'var(--leaf-green-calibrated)'} opacity="0.9" />
            <text x="0" y="4" textAnchor="middle" fontSize="11" fontWeight="bold" fill="#fff" fontFamily="var(--font-heading)">
              N3
            </text>
            {/* Label box */}
            <rect
              x="-65"
              y="32"
              width="130"
              height="34"
              rx="4"
              fill={n3IsDrifting ? 'var(--mustard-amber-light)' : 'var(--bg-card)'}
              stroke={n3IsDrifting ? 'var(--mustard-amber-drift)' : 'var(--border-sand-dark)'}
              strokeWidth="1"
            />
            <text x="0" y="46" textAnchor="middle" fontSize="10" fontWeight="bold" fill={n3IsDrifting ? '#946508' : 'var(--navy-dark)'}>
              Node 3 {n3IsDrifting ? '⚠ Drift Target' : '(End Device)'}
            </text>
            <text x="0" y="59" textAnchor="middle" fontSize="9" fontFamily="var(--font-mono)" fill={n3IsDrifting ? 'var(--terracotta-raw)' : 'var(--leaf-green-calibrated)'}>
              {n3 ? `Raw: ${n3.initial_moisture_vwc.toFixed(3)} | Cal: ${n3.corrected_moisture_vwc.toFixed(3)}` : '0.258 m³/m³'}
            </text>
          </g>
        </svg>

        {/* Note on sleep vs relay */}
        <div style={{
          position: 'absolute',
          bottom: '8px',
          left: '12px',
          fontSize: '0.68rem',
          color: 'var(--text-muted)',
          background: 'rgba(255,253,248,0.85)',
          padding: '2px 6px',
          borderRadius: '4px',
          border: '1px solid var(--border-sand-gray)'
        }}>
          *Node 2 (Router) operates with awake RX to relay mesh frames from Node 3 to Coordinator Node 1.
        </div>
      </div>
    </div>
  );
};
