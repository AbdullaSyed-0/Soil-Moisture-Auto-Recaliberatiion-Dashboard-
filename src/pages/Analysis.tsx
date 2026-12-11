import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, LocateFixed, Upload } from 'lucide-react';
import { FAULTY_NODE } from '../data/nodes';
import { api, describeReason, parseNasa, type NasaContext, type NodeView, type Reading, type Telemetry } from '../data/telemetry';
import type { BackendCalibrationRecord } from '../services/apiAdapter';
import { parseCanonicalCsv } from '../services/csvParser';
import type { CanonicalTelemetry } from '../types/telemetry';
import { timeFormatter } from '../lib/time';
import { GatewaySettings } from '../ui/GatewaySettings';
import { LineChart } from '../ui/LineChart';
import { moistureSeries } from '../ui/moistureSeries';

const WINDOWS = [
  { id: 'all', label: 'All readings', share: 1 },
  { id: 'half', label: 'Latest half', share: 0.5 },
  { id: 'quarter', label: 'Latest quarter', share: 0.25 },
];

const AREAS = [
  { label: 'Pune Central (Shivajinagar)', lat: 18.5204, lon: 73.8567 },
  { label: 'Bibwewadi (VIT campus)', lat: 18.4636, lon: 73.8682 },
  { label: 'Kothrud', lat: 18.5074, lon: 73.8077 },
  { label: 'Hinjewadi and Wakad', lat: 18.5913, lon: 73.7389 },
  { label: 'Hadapsar and Magarpatta', lat: 18.5089, lon: 73.9259 },
  { label: 'Viman Nagar and Lohegaon', lat: 18.5679, lon: 73.9143 },
];

/** The gap at which the engine starts counting a reading as a disagreement. */
const GAP_LIMIT = 0.05;
const MAX_EVENTS = 30;

function nodesFromCsv(rows: CanonicalTelemetry[]): NodeView[] {
  const groups = new Map<string, Reading[]>();
  for (const row of rows) {
    const readings = groups.get(row.node_id) ?? [];
    readings.push({
      time: Date.parse(row.timestamp_utc),
      raw: row.initial_moisture_vwc,
      corrected: row.corrected_moisture_vwc,
      peer: row.peer_median_vwc || null,
      voltage: row.sensor_voltage_v,
      adc: row.raw_adc,
      offset: row.initial_moisture_vwc - row.corrected_moisture_vwc,
      confidence: row.confidence_score <= 1 ? row.confidence_score * 100 : row.confidence_score,
      status: row.manual_review_flag ? 'review' : row.drift_score > 0.5 ? 'drifting' : 'calibrated',
      reason: row.reason_code,
    });
    groups.set(row.node_id, readings);
  }
  return [...groups].map(([id, readings]) => {
    const history = readings.sort((a, b) => a.time - b.time);
    const latest = history.at(-1) ?? null;
    return { id, label: id.replace(/^node[-_]0*/i, 'Node '), place: '', online: true, lastSeen: latest?.time ?? null, latest, history };
  });
}

/** Every time any node's diagnosis changed, newest first. */
function findEvents(nodes: NodeView[]) {
  return nodes
    .flatMap((node) =>
      node.history
        .filter((reading, i) => i > 0 && reading.reason !== node.history[i - 1].reason)
        .map((reading) => ({ node: node.label, ...reading })),
    )
    .sort((a, b) => b.time - a.time)
    .slice(0, MAX_EVENTS);
}

export const Analysis: React.FC<{ telemetry: Telemetry }> = ({ telemetry }) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [csv, setCsv] = useState<{ name: string; nodes: NodeView[] } | null>(null);
  const [csvError, setCsvError] = useState('');
  const [nodeId, setNodeId] = useState(FAULTY_NODE);
  const [windowId, setWindowId] = useState('all');
  const [area, setArea] = useState('');
  const [areaNasa, setAreaNasa] = useState<NasaContext | null>(null);
  const [areaState, setAreaState] = useState<'idle' | 'loading' | 'error'>('idle');
  const [lab, setLab] = useState<BackendCalibrationRecord[] | null>(null);

  useEffect(() => {
    let active = true;
    void api.fetchCalibrationRecords().then((result) => {
      if (active) setLab(result.records ?? []);
    });
    return () => {
      active = false;
    };
  }, []);

  const nodes = csv?.nodes ?? telemetry.nodes;
  const node = nodes.find(({ id }) => id === nodeId) ?? nodes[0];
  const share = WINDOWS.find(({ id }) => id === windowId)?.share ?? 1;
  const readings = useMemo(() => {
    const history = node?.history ?? [];
    return history.slice(-Math.max(2, Math.ceil(history.length * share)));
  }, [node, share]);
  const times = readings.map((reading) => reading.time);
  const formatTime = timeFormatter(times);
  const latest = readings.at(-1);
  const gaps = readings.map(({ raw, peer }) => (peer === null ? null : Math.abs(raw - peer)));
  const correctedGaps = readings.map(({ corrected, peer }) => (peer === null ? null : Math.abs(corrected - peer)));
  const knownGaps = gaps.filter((gap) => gap !== null);
  const events = useMemo(() => findEvents(nodes), [nodes]);
  const formatEventTime = timeFormatter(events.map((event) => event.time));
  const nasa = areaNasa ?? telemetry.nasa;

  const importCsv = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const result = parseCanonicalCsv(await file.text());
    if (!result.success || result.data.length === 0) {
      setCsvError(result.error ?? 'That file has no readable rows.');
      return;
    }
    const imported = nodesFromCsv(result.data);
    setCsvError('');
    setCsv({ name: file.name, nodes: imported });
    setNodeId(imported[0].id);
  };

  const exportCsv = () => {
    const header = 'timestamp_utc,node_id,raw_adc,sensor_voltage_v,raw_vwc,corrected_vwc,peer_vwc,confidence,reason_code,data_source';
    const source = csv ? 'imported' : telemetry.mode;
    const rows = readings.map((r) =>
      [new Date(r.time).toISOString(), node?.id, r.adc, r.voltage.toFixed(4), r.raw, r.corrected, r.peer ?? '', r.confidence, r.reason, source].join(','),
    );
    const url = URL.createObjectURL(new Blob([[header, ...rows].join('\n')], { type: 'text/csv' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `soilsync-${source}-${node?.id ?? 'probe'}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const locate = () => {
    setAreaState('loading');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => void loadArea({ label: 'Your location', lat: coords.latitude, lon: coords.longitude }),
      () => setAreaState('error'),
      { timeout: 10_000 },
    );
  };

  const loadArea = async (next: { label: string; lat: number; lon: number }) => {
    setArea(next.label);
    setAreaState('loading');
    const result = await api.setNasaLocation(next.lat, next.lon, next.label);
    const parsed = result.success ? parseNasa(result.data) : null;
    if (parsed) setAreaNasa(parsed);
    setAreaState(parsed ? 'idle' : 'error');
  };

  return (
    <div className="page">
      <div className="page__head">
        <div>
          <h1>Analysis</h1>
          <p>How far each probe strays from its neighbours, and what the engine did about it.</p>
        </div>
      </div>

      <div className="filters">
        <label className="field-control">
          Probe
          <select value={node?.id} onChange={(event) => setNodeId(event.target.value)}>
            {nodes.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <label className="field-control">
          Range
          <select value={windowId} onChange={(event) => setWindowId(event.target.value)}>
            {WINDOWS.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={importCsv} />
        <button type="button" className="button" onClick={() => fileRef.current?.click()}>
          <Upload size={17} aria-hidden="true" /> Import CSV
        </button>
        <button type="button" className="button" onClick={exportCsv} disabled={readings.length === 0}>
          <Download size={17} aria-hidden="true" /> Export CSV
        </button>
        {csv && (
          <p className="filters__source">
            Showing {csv.name}. <button type="button" onClick={() => setCsv(null)}>Back to {telemetry.mode === 'live' ? 'live' : 'demo'} data</button>
          </p>
        )}
        {csvError && <p className="filters__error" role="alert">{csvError}</p>}
      </div>

      <dl className="numbers numbers--lead">
        <div><dt>Corrected moisture</dt><dd>{latest ? latest.corrected.toFixed(3) : '–'}</dd></div>
        <div><dt>Gap to neighbours now</dt><dd>{gaps.at(-1)?.toFixed(3) ?? '–'}</dd></div>
        <div><dt>Largest gap</dt><dd>{knownGaps.length ? Math.max(...knownGaps).toFixed(3) : '–'}</dd></div>
        <div><dt>Correction in use</dt><dd>{latest ? (latest.corrected - latest.raw).toFixed(3) : '–'}</dd></div>
        <div><dt>Confidence</dt><dd>{latest ? `${Math.round(latest.confidence)}%` : '–'}</dd></div>
      </dl>
      <p className="footnote">Moisture values are in m³/m³. Gaps use the raw reading.</p>

      <div className="stack">
        <section className="panel">
          <LineChart title={`${node?.label ?? 'Probe'} moisture`} x={times} series={moistureSeries(readings)} formatX={formatTime} height={380} />
        </section>

        <section className="panel">
          <LineChart
            title="Gap to neighbours"
            x={times}
            series={[
              { key: 'raw', label: 'Before correction', color: 'var(--chart-raw)', values: gaps, dashed: true },
              { key: 'corrected', label: 'After correction', color: 'var(--chart-corrected)', values: correctedGaps },
            ]}
            formatX={formatTime}
            limit={{ value: GAP_LIMIT, label: 'Drift limit' }}
            height={260}
          />
        </section>

        <section className="panel">
          <h2>Engine decisions</h2>
          <p>Each time the engine changed its diagnosis of a probe.</p>
          {events.length === 0 ? (
            <p className="empty">No changes yet. Every probe has kept the same diagnosis.</p>
          ) : (
            <div className="table-scroll table-scroll--events" tabIndex={0} role="region" aria-label="Engine decisions">
              <table>
                <thead>
                  <tr><th scope="col">Time</th><th scope="col">Probe</th><th scope="col">Diagnosis</th><th scope="col">Raw</th><th scope="col">Corrected</th></tr>
                </thead>
                <tbody>
                  {events.map((event) => (
                    <tr key={`${event.node}-${event.time}`} data-status={event.status}>
                      <td>{formatEventTime(event.time)}</td>
                      <td>{event.node}</td>
                      <td><span className="status">{describeReason(event.reason)}</span></td>
                      <td>{event.raw.toFixed(3)}</td>
                      <td>{event.corrected.toFixed(3)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="panel">
          <div className="panel__row">
            <div>
              <h2>NASA regional moisture</h2>
              <p>Satellite and weather model estimates{nasa ? ` for ${nasa.place.replace(' • ', ', ')}` : ''}. Context for the region, not a measurement of this plot.</p>
            </div>
            <div className="field-control">
              <label htmlFor="nasa-area">Area</label>
              <select id="nasa-area" value={area} disabled={areaState === 'loading'} onChange={(event) => {
                const next = AREAS.find(({ label }) => label === event.target.value);
                if (next) void loadArea(next);
              }}>
                <option value="" disabled>Choose an area</option>
                {AREAS.map(({ label }) => <option key={label}>{label}</option>)}
                {area === 'Your location' && <option>Your location</option>}
              </select>
              <button type="button" className="text-button" disabled={areaState === 'loading'} onClick={locate}>
                <LocateFixed size={15} aria-hidden="true" /> Use my location
              </button>
            </div>
          </div>
          {areaState === 'error' && <p className="filters__error" role="alert">Couldn’t load that area. Check that the gateway is running.</p>}
          {nasa && nasa.series.length > 1 ? (
            <div data-loading={areaState === 'loading'}>
              <LineChart
                title="Last few weeks"
                x={nasa.series.map((point) => point.time)}
                series={[
                  { key: 'surface', label: 'Surface', color: 'var(--nasa)', values: nasa.series.map((point) => point.surface) },
                  { key: 'root', label: 'Root zone', color: 'var(--ink-2)', values: nasa.series.map((point) => point.root), dashed: true },
                ]}
                formatX={(time) => new Date(time).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
                height={240}
              />
            </div>
          ) : (
            <p className="empty">NASA data loads from the gateway. Check that the gateway is running.</p>
          )}
        </section>

        <section className="panel">
          <h2>Lab calibration</h2>
          <p>Readings paired with oven-dried soil samples. These will show how accurate the corrections really are.</p>
          {lab && lab.length > 0 ? (
            <div className="table-scroll table-scroll--events" tabIndex={0} role="region" aria-label="Lab calibration samples">
              <table>
                <thead>
                  <tr><th scope="col">Sample</th><th scope="col">Probe</th><th scope="col">Voltage</th><th scope="col">ADC</th><th scope="col">Lab moisture</th></tr>
                </thead>
                <tbody>
                  {lab.map((record) => (
                    <tr key={record.id ?? `${record.node_id}-${record.sample_id}`}>
                      <td>{record.sample_id}</td>
                      <td>{record.node_id.replace(/^NODE_0*/, 'Node ')}</td>
                      <td>{record.sensor_voltage_v.toFixed(3)} V</td>
                      <td>{record.raw_adc}</td>
                      <td>{record.reference_vwc_m3_m3?.toFixed(3) ?? '–'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="empty">{lab === null ? 'Loading samples' : 'No lab samples recorded yet.'}</p>
          )}
        </section>

        <GatewaySettings />
      </div>
    </div>
  );
};
