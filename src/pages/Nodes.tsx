import React, { useState } from 'react';
import { FAULTY_NODE, STATUS_TEXT } from '../data/nodes';
import { describeReason, formatVwc, statusOf, type NodeView, type Telemetry } from '../data/telemetry';
import { timeFormatter } from '../lib/time';
import { LineChart } from '../ui/LineChart';
import { moistureSeries } from '../ui/moistureSeries';
import { NodeReadings } from '../ui/NodeReadings';

const FILTERS = [
  { id: 'all', label: 'All', test: () => true },
  { id: 'attention', label: 'Needs attention', test: (node: NodeView) => ['drifting', 'review'].includes(statusOf(node)) },
  { id: 'offline', label: 'Offline', test: (node: NodeView) => statusOf(node) === 'offline' },
];

/** The engine only corrects a probe by itself at 80% or more. */
const HIGH_CONFIDENCE = 80;
/** Readings at or above this fill the drawing to the top. */
const FULL_VWC = 0.45;

/** A probe in the ground. The soil around it darkens up to its moisture reading. */
const ProbeDrawing: React.FC<{ vwc: number | null }> = ({ vwc }) => {
  const level = 100 * Math.min((vwc ?? 0) / FULL_VWC, 1);
  return (
    <svg className="node-card__drawing" viewBox="0 0 90 170" aria-hidden="true">
      <rect className="ground" y="58" width="90" height="112" />
      <rect className="water" y={170 - level * 1.12} width="90" height={level * 1.12} />
      <path className="line" d="M0 58h90" />
      <path className="line" d="M37 30V8" />
      <rect className="body" x="31" y="28" width="28" height="36" rx="5" />
      <path className="light" d="M31 39h28" />
      <path className="blade" d="M38 64h14v74l-7 10-7-10z" />
      <path className="track" d="M41 76h8M41 86h8M41 96h8M41 106h8M41 116h8M41 126h8" />
    </svg>
  );
};

/** The node's last readings as one small line. */
const Sparkline: React.FC<{ node: NodeView }> = ({ node }) => {
  const values = node.history.slice(-40).map((reading) => reading.corrected);
  if (values.length < 2) return <p className="node-card__spark">No history yet</p>;
  const low = Math.min(...values);
  const range = Math.max(Math.max(...values) - low, 0.01);
  const points = values.map((value, i) => `${(i / (values.length - 1)) * 200},${34 - ((value - low) / range) * 28}`).join(' ');
  return <svg className="node-card__spark" viewBox="0 0 200 40" preserveAspectRatio="none" aria-hidden="true"><polyline points={points} /></svg>;
};

export const Nodes: React.FC<{ telemetry: Telemetry }> = ({ telemetry }) => {
  const { nodes, nasa, mode } = telemetry;
  const [filterId, setFilterId] = useState('all');
  const [selectedId, setSelectedId] = useState(FAULTY_NODE);

  const filter = FILTERS.find(({ id }) => id === filterId) ?? FILTERS[0];
  const shown = nodes.filter(filter.test);
  const selected = nodes.find(({ id }) => id === selectedId) ?? nodes[0];
  const times = selected?.history.map((reading) => reading.time) ?? [];
  const online = nodes.filter((node) => statusOf(node) !== 'offline');
  const confident = online.filter((node) => (node.latest?.confidence ?? 0) >= HIGH_CONFIDENCE);

  const open = (id: string) => {
    setSelectedId(id);
    document.getElementById('node-detail')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="page">
      <div className="page__head">
        <div>
          <h1>Nodes</h1>
          <p>Every sensor in the field, what it reads now, and whether its neighbours agree.</p>
        </div>
        <div className="segmented" role="group" aria-label="Show">
          {FILTERS.map(({ id, label, test }) => (
            <button key={id} type="button" aria-pressed={id === filterId} onClick={() => setFilterId(id)}>
              {label} ({nodes.filter(test).length})
            </button>
          ))}
        </div>
      </div>

      <dl className="numbers numbers--lead">
        <div><dt>Online</dt><dd>{online.length} of {nodes.length}</dd></div>
        <div><dt>Needs attention</dt><dd>{nodes.filter(FILTERS[1].test).length}</dd></div>
        <div><dt>Confidence {HIGH_CONFIDENCE}% or more</dt><dd>{confident.length}</dd></div>
        <div><dt>Air temperature (NASA)</dt><dd>{nasa && nasa.temperature !== null ? `${nasa.temperature.toFixed(1)} °C` : 'No data'}</dd></div>
        <div><dt>Rain (NASA)</dt><dd>{nasa && nasa.rain !== null ? `${nasa.rain} mm` : 'No data'}</dd></div>
      </dl>

      {shown.length === 0 && <p className="empty">No nodes here right now.</p>}
      <div className="node-grid">
        {shown.map((node) => {
          const { latest } = node;
          const status = statusOf(node);
          const live = status !== 'offline' && latest;
          return (
            <button key={node.id} type="button" className="node-card" data-status={status} aria-pressed={node.id === selected?.id} onClick={() => open(node.id)}>
              <span className="node-card__head">
                <span><strong>{node.label}</strong>{node.place}</span>
                <span className="status">{STATUS_TEXT[status]}</span>
              </span>
              <ProbeDrawing vwc={live ? latest.corrected : null} />
              <span className="node-card__body">
                <span className="node-card__value">{live ? latest.corrected.toFixed(3) : '–'}<small>m³/m³</small></span>
                <span className="node-card__row"><span>Raw</span><b>{live ? latest.raw.toFixed(3) : '–'}</b></span>
                <span className="node-card__row"><span>Neighbours</span><b>{live && latest.peer !== null ? latest.peer.toFixed(3) : '–'}</b></span>
                <span className="node-card__row"><span>Confidence</span><b>{live ? `${Math.round(latest.confidence)}%` : '–'}</b></span>
              </span>
              <Sparkline node={node} />
              <span className="node-card__reason">{live ? describeReason(latest.reason) : 'Waiting for a reading'}</span>
            </button>
          );
        })}
      </div>

      {selected && (
        <section id="node-detail" className="node-detail" data-status={statusOf(selected)}>
          <div className="panel">
            <h2>{selected.label}</h2>
            <span className="status">{STATUS_TEXT[statusOf(selected)]}</span>
            <NodeReadings key={selected.id} node={selected} mode={mode} />
          </div>
          <div className="panel">
            <LineChart key={selected.id} title={`${selected.label} moisture`} x={times} series={moistureSeries(selected.history)} formatX={timeFormatter(times)} height={390} />
            {nasa && <p className="footnote">NASA surface moisture for {nasa.place}: {formatVwc(nasa.surfaceMoisture)}, observed {nasa.observed}.</p>}
          </div>
        </section>
      )}
    </div>
  );
};
