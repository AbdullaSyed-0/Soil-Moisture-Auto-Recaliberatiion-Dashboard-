import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { FAULTY_NODE, STATUS_TEXT } from '../data/nodes';
import { formatVwc, statusOf, toProbes, type NodeView, type Telemetry } from '../data/telemetry';
import { timeFormatter } from '../lib/time';
import { SoilField } from '../three/SoilField';
import { LineChart } from '../ui/LineChart';
import { moistureSeries } from '../ui/moistureSeries';
import { NodeReadings } from '../ui/NodeReadings';

const list = (nodes: NodeView[]) => new Intl.ListFormat('en-GB').format(nodes.map((node) => node.label));

/** One sentence that answers "is the field OK?" */
function summarise(nodes: NodeView[]): string {
  const offline = nodes.filter((node) => statusOf(node) === 'offline');
  const problems = nodes.filter((node) => ['drifting', 'review'].includes(statusOf(node)));
  if (offline.length === nodes.length) return 'No probes are online.';
  if (problems.length > 0) {
    const names = list(problems);
    return `${names} ${problems.length === 1 ? 'disagrees' : 'disagree'} with the rest of the field.`;
  }
  if (offline.length > 0) return `${list(offline)} offline. The rest agree.`;
  return 'All probes agree.';
}

export const Field: React.FC<{ telemetry: Telemetry }> = ({ telemetry }) => {
  const { nodes, nasa, mode } = telemetry;
  const [openId, setOpenId] = useState<string | null>(null);
  const [trendId, setTrendId] = useState(FAULTY_NODE);

  const probes = useMemo(() => toProbes(nodes), [nodes]);
  const open = nodes.find((node) => node.id === openId) ?? null;
  const trend = nodes.find((node) => node.id === trendId) ?? nodes[0];
  const times = trend?.history.map((reading) => reading.time) ?? [];

  const select = (id: string) => {
    setOpenId(id);
    setTrendId(id);
  };

  return (
    <>
      <SoilField view="farm" className="field__stage" probes={probes} focusedId={openId} onSelect={select}>
        <div className="field__intro" data-quiet={open !== null}>
          <h1>The field</h1>
          <p>{summarise(nodes)}</p>
        </div>

        {nasa && !open && (
          <dl className="field__weather" aria-label={`NASA data for ${nasa.place}`}>
            <div><dt>NASA surface moisture</dt><dd>{formatVwc(nasa.surfaceMoisture)}</dd></div>
            <div><dt>Air temperature</dt><dd>{nasa.temperature === null ? 'No data' : `${nasa.temperature.toFixed(1)} °C`}</dd></div>
            <div><dt>Rain</dt><dd>{nasa.rain === null ? 'No data' : `${nasa.rain} mm/day`}</dd></div>
            <div><dt>Observed</dt><dd>{nasa.observed}</dd></div>
          </dl>
        )}

        {open && (
          <aside className="probe-panel" aria-label={`${open.label} readings`} data-status={statusOf(open)}>
            <header>
              <div>
                <h2>{open.label}</h2>
                <span className="status">{STATUS_TEXT[statusOf(open)]}</span>
              </div>
              <button type="button" className="icon-button" aria-label="Close readings" onClick={() => setOpenId(null)}>
                <X size={20} />
              </button>
            </header>
            <NodeReadings key={open.id} node={open} mode={mode} />
          </aside>
        )}
      </SoilField>

      <div className="field__nodes" role="group" aria-label="Probes">
        {nodes.map((node) => (
          <button key={node.id} type="button" data-status={statusOf(node)} aria-pressed={node.id === trend?.id} onClick={() => select(node.id)}>
            <span className="field__node-name">{node.label}<small>{node.place}</small></span>
            <span className="field__node-value">{node.online && node.latest ? node.latest.corrected.toFixed(3) : '–'}</span>
            <span className="status">{STATUS_TEXT[statusOf(node)]}</span>
          </button>
        ))}
      </div>

      {trend && (
        <div className="page page--after-stage">
          <section className="panel">
            <LineChart
              key={trend.id}
              title={`${trend.label} moisture`}
              x={times}
              series={moistureSeries(trend.history)}
              formatX={timeFormatter(times)}
              height={340}
            />
          </section>
        </div>
      )}
    </>
  );
};
