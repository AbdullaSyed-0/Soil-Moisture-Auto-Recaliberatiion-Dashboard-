import React, { useEffect, useMemo, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import {
  errorAfterFault,
  FAULT_STEP,
  runSimulation,
  SIM_STEPS,
  type Fault,
  type SimFrame,
} from '../data/simulate';
import { describeReason, toStatus } from '../data/telemetry';
import { FAULTY_NODE, NODES } from '../data/nodes';
import { prefersReducedMotion } from '../lib/motion';
import { SoilField } from '../three/SoilField';
import { LineChart } from '../ui/LineChart';

const FAULTS: { id: Fault; label: string; detail: string; marker: string }[] = [
  { id: 'gradual', label: 'Slow drift', detail: 'Node 3 creeps upwards over a day, the way salt build-up or ageing would shift it.', marker: 'Drift begins' },
  { id: 'offset', label: 'Sudden jump', detail: 'Node 3 jumps by 0.090 m³/m³, as if the probe was knocked or lost contact with the soil.', marker: 'Jump' },
  { id: 'noise', label: 'Noisy signal', detail: 'Node 3 swings around the true value, like a loose wire.', marker: 'Noise begins' },
  { id: 'stuck', label: 'Stuck probe', detail: 'Node 3 freezes on one value while the soil keeps changing.', marker: 'Freezes' },
  { id: 'rain', label: 'Rain, no fault', detail: 'Every probe gets wetter together. The engine should leave them all alone.', marker: 'Rain begins' },
];

const STEP_MS = 160;
const formatHour = (hour: number) => `${hour.toFixed(hour % 1 ? 1 : 0)} h`;

const faultyReading = (frame: SimFrame) => {
  const reading = frame.readings.find(({ id }) => id === FAULTY_NODE);
  if (!reading) throw new Error(`Simulation frame has no ${FAULTY_NODE}`);
  return reading.result;
};

/** The moments when the engine changed its mind about the faulty probe, newest first. */
function decisions(frames: SimFrame[], step: number) {
  const log: { hour: number; reason: string; status: ReturnType<typeof toStatus> }[] = [];
  for (const frame of frames.slice(0, step + 1)) {
    const result = faultyReading(frame);
    if (log.at(-1)?.reason === result.reason_code) continue;
    log.push({ hour: frame.hour, reason: result.reason_code, status: toStatus(result.drift_status) });
  }
  return log.reverse();
}

export const Simulator: React.FC = () => {
  const [fault, setFault] = useState<Fault>('gradual');
  const [step, setStep] = useState(FAULT_STEP - 12);
  const [playing, setPlaying] = useState(() => !prefersReducedMotion());
  const [focusedId, setFocusedId] = useState<string | null>(null);

  const frames = useMemo(() => runSimulation(fault), [fault]);
  const scenario = FAULTS.find(({ id }) => id === fault) ?? FAULTS[0];
  const frame = frames[step];
  const atEnd = step === SIM_STEPS - 1;

  useEffect(() => {
    if (!playing || atEnd) return;
    const timer = window.setTimeout(() => setStep(step + 1), STEP_MS);
    return () => window.clearTimeout(timer);
  }, [playing, atEnd, step]);

  const choose = (next: Fault) => {
    setFault(next);
    setStep(FAULT_STEP - 12);
    setPlaying(true);
  };
  const seek = (next: number) => {
    setPlaying(false);
    setStep(next);
  };
  const togglePlay = () => {
    if (atEnd) setStep(0);
    setPlaying(atEnd || !playing);
  };

  const probes = useMemo(
    () =>
      frame.readings.map(({ id, result }, i) => ({
        id,
        label: NODES[i].label,
        vwc: result.corrected_moisture_vwc,
        status: toStatus(result.drift_status),
      })),
    [frame],
  );
  const series = useMemo(
    () => [
      { key: 'truth', label: 'True moisture', color: 'var(--ink)', values: frames.map((f) => f.truth), dashed: true },
      { key: 'raw', label: 'Raw reading', color: 'var(--chart-raw)', values: frames.map((f) => faultyReading(f).initial_moisture_vwc), dashed: true },
      { key: 'corrected', label: 'After correction', color: 'var(--chart-corrected)', values: frames.map((f) => faultyReading(f).corrected_moisture_vwc) },
    ],
    [frames],
  );
  const hours = useMemo(() => frames.map((f) => f.hour), [frames]);
  const log = useMemo(() => decisions(frames, step), [frames, step]);

  const error = errorAfterFault(frames, step);
  const now = faultyReading(frame);
  const running = playing && !atEnd;

  return (
    <div className="page">
      <div className="page__head">
        <div>
          <h1>Break a sensor</h1>
          <p>
            Pick a fault for Node 3 and watch the drift engine respond. The soil is simulated, but
            every decision comes from the same engine the gateway runs.
          </p>
        </div>
      </div>

      <div className="segmented sim__faults" role="group" aria-label="Fault">
        {FAULTS.map(({ id, label }) => (
          <button key={id} type="button" aria-pressed={id === fault} onClick={() => choose(id)}>{label}</button>
        ))}
      </div>
      <p className="sim__detail">{scenario.detail}</p>

      <SoilField
        view="section"
        className="sim__stage"
        probes={probes}
        focusedId={focusedId}
        raining={frame.raining}
        onSelect={(id) => setFocusedId(id === focusedId ? null : id)}
      >
        <div className="sim__transport">
          <button type="button" className="icon-button" aria-label={running ? 'Pause' : 'Play'} onClick={togglePlay}>
            {running ? <Pause size={20} /> : <Play size={20} />}
          </button>
          <button type="button" className="icon-button" aria-label="Back to start" onClick={() => seek(0)}>
            <RotateCcw size={18} />
          </button>
          <input
            type="range"
            min={0}
            max={SIM_STEPS - 1}
            value={step}
            aria-label="Simulated time"
            aria-valuetext={`${formatHour(frame.hour)}, ${describeReason(now.reason_code)}`}
            style={{ '--fill': `${(step / (SIM_STEPS - 1)) * 100}%`, '--fault': `${(FAULT_STEP / (SIM_STEPS - 1)) * 100}%` } as React.CSSProperties}
            onChange={(event) => seek(Number(event.target.value))}
          />
          <output>{formatHour(frame.hour)}</output>
        </div>
      </SoilField>

      <div className="sim__results">
        <section className="panel">
          <LineChart
            title="Node 3 against the truth"
            x={hours}
            series={series}
            formatX={formatHour}
            cursor={step}
            onSeek={seek}
            marker={{ index: FAULT_STEP, label: scenario.marker }}
            height={360}
          />
          <dl className="numbers">
            <div><dt>Raw error since {fault === 'rain' ? 'rain' : 'fault'}</dt><dd>{error ? error.raw.toFixed(3) : '–'}</dd></div>
            <div><dt>Error after correction</dt><dd>{error ? error.corrected.toFixed(3) : '–'}</dd></div>
            <div><dt>Correction applied</dt><dd>{(now.corrected_moisture_vwc - now.initial_moisture_vwc).toFixed(3)}</dd></div>
            <div><dt>Evidence score</dt><dd>{Math.round(now.recalibration_confidence * 100)}%</dd></div>
          </dl>
          <p className="footnote">Errors are root-mean-square distance from the true moisture, in m³/m³.</p>
        </section>

        <section className="panel sim__log">
          <h2>What the engine decided</h2>
          <ol aria-live={running ? 'off' : 'polite'}>
            {log.map((entry) => (
              <li key={`${entry.hour}-${entry.reason}`} data-status={entry.status}>
                <time>{formatHour(entry.hour)}</time>
                <span className="status">{describeReason(entry.reason)}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
};
