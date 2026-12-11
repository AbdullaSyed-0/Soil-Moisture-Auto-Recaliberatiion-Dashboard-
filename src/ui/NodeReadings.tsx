import React, { useState } from 'react';
import { api, describeReason, formatVwc, type NodeView, type Telemetry } from '../data/telemetry';
import { toBackendNodeId } from '../services/apiAdapter';

interface NodeReadingsProps {
  node: NodeView;
  mode: Telemetry['mode'];
}

/** One node's current readings, with correction controls when it is a real, live node. */
export const NodeReadings: React.FC<NodeReadingsProps> = ({ node, mode }) => {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const { latest } = node;

  const run = async (kind: 'recalibrate' | 'reset') => {
    setBusy(true);
    setMessage('');
    const id = toBackendNodeId(node.id);
    const result = kind === 'recalibrate' ? await api.recalibrateLiveNodes(id) : await api.resetLiveRecalibration(id);
    const done = kind === 'recalibrate' ? 'Recalibrated. New readings will show it.' : 'Correction removed.';
    setMessage(result.success ? done : `That didn’t work: ${result.error ?? 'unknown error'}`);
    setBusy(false);
  };

  if (!latest) return <p className="readings__reason">This node hasn’t sent a reading yet.</p>;
  return (
    <div className="readings">
      <p className="readings__value">{latest.corrected.toFixed(3)} <span>m³/m³ corrected</span></p>
      <p className="readings__reason">{describeReason(latest.reason)}</p>
      <dl>
        <div><dt>Raw reading</dt><dd>{formatVwc(latest.raw)}</dd></div>
        <div><dt>Neighbours’ median</dt><dd>{formatVwc(latest.peer)}</dd></div>
        <div><dt>Correction</dt><dd>{(latest.corrected - latest.raw).toFixed(3)} m³/m³</dd></div>
        <div><dt>Voltage</dt><dd>{latest.voltage.toFixed(3)} V</dd></div>
        <div><dt>ADC</dt><dd>{latest.adc}</dd></div>
        <div><dt>Confidence</dt><dd>{Math.round(latest.confidence)}%</dd></div>
      </dl>
      {mode === 'live' && (
        <div className="readings__actions">
          <button type="button" className="button button--primary" disabled={busy || !node.online} onClick={() => run('recalibrate')}>Recalibrate</button>
          <button type="button" className="button" disabled={busy} onClick={() => run('reset')}>Remove correction</button>
          <p role="status">{message}</p>
        </div>
      )}
    </div>
  );
};
