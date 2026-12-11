import { DriftEngine, type EngineReading, type EngineResult } from '../../server/drift_engine.js';
import { FAULTY_NODE, NODES } from './nodes';

export type Fault = 'offset' | 'gradual' | 'noise' | 'stuck' | 'rain';

export interface SimReading {
  id: string;
  voltage: number;
  adc: number;
  result: EngineResult;
}

export interface SimFrame {
  /** Hours since the run began. */
  hour: number;
  /** The moisture actually in the soil around the faulty probe. */
  truth: number;
  raining: boolean;
  readings: SimReading[];
}

export const SIM_STEPS = 97;
export const HOURS_PER_STEP = 0.5;
export const FAULT_STEP = 30;

/** Small, fixed differences between the soil at each node, in m³/m³. */
const BIAS = [0, 0.008, 0.003, -0.004, 0.005, -0.002];

/** Repeatable noise in -1..1, so a scenario plays out the same way every time. */
function noise(step: number, channel: number): number {
  const value = Math.sin(step * 127.1 + channel * 311.7) * 43758.5453;
  return (value - Math.floor(value)) * 2 - 1;
}

/** Inverse of the engine's own voltage-to-moisture line. */
const toVoltage = (vwc: number) => (0.725 - vwc) / 0.25;

/**
 * Runs the same drift engine the gateway uses over 48 simulated hours.
 * Only the soil and the fault are simulated; every detection and correction is the engine's own.
 */
export function runSimulation(fault: Fault): SimFrame[] {
  const engine = new DriftEngine({
    experimentCase: fault === 'rain' ? 'outdoor_similar' : 'lab_same_soil',
    // This rule counts events per hour on the wall clock, but a 48-hour run takes milliseconds here.
    variabilityMaxEvents: Number.POSITIVE_INFINITY,
    maxFreshnessMs: 60_000,
  });
  const history: Record<string, EngineReading[]> = {};
  for (const node of NODES) history[node.backendId] = [];

  const frames: SimFrame[] = [];
  let stuckAt = 0;

  for (let step = 0; step < SIM_STEPS; step++) {
    const active = step >= FAULT_STEP;
    const since = step - FAULT_STEP;
    const raining = fault === 'rain' && active && since < 8;
    const soak = fault === 'rain' && active ? 0.09 * (1 - Math.exp(-since / 3)) * Math.exp(-since / 60) : 0;
    const daily = Math.sin((step / 48) * Math.PI * 2) * 0.008;
    const soil = 0.262 - step * 0.0003 + daily + soak;

    let truth = 0;
    const measured = NODES.map((node, channel) => {
      const actual = soil + BIAS[channel % BIAS.length];
      let vwc = actual + noise(step, channel) * 0.0015;
      if (node.id === FAULTY_NODE) {
        truth = actual;
        if (step === FAULT_STEP) stuckAt = vwc;
        if (active && fault === 'offset') vwc += 0.09;
        if (active && fault === 'gradual') vwc += Math.min(0.12, since * 0.0025);
        if (active && fault === 'noise') vwc += noise(step, 99) * 0.075;
        if (active && fault === 'stuck') vwc = stuckAt;
      }
      const voltage = toVoltage(vwc);
      const reading: EngineReading = {
        node_id: node.backendId,
        sensor_voltage_v: voltage,
        raw_adc: Math.round((voltage / 3.3) * 4095),
      };
      return { node, reading };
    });

    const seen = new Date().toISOString();
    const latest: Record<string, { latest_telemetry: EngineReading; last_seen_utc: string }> = {};
    for (const { node, reading } of measured) {
      latest[node.backendId] = { latest_telemetry: reading, last_seen_utc: seen };
      history[node.backendId].push(reading);
    }
    const weather = fault === 'rain' ? { precipitation_mm: raining ? 4 : 0 } : null;

    frames.push({
      hour: step * HOURS_PER_STEP,
      truth,
      raining,
      readings: measured.map(({ node, reading }) => ({
        id: node.id,
        voltage: reading.sensor_voltage_v,
        adc: reading.raw_adc,
        result: engine.evaluateNode(node.backendId, reading, latest, history, weather),
      })),
    });
  }
  return frames;
}

/** Root-mean-square distance from the true moisture after the fault begins, in m³/m³. */
export function errorAfterFault(frames: SimFrame[], upTo: number): { raw: number; corrected: number } | null {
  const window = frames.slice(FAULT_STEP, upTo + 1);
  if (window.length < 2) return null;
  let raw = 0;
  let corrected = 0;
  for (const frame of window) {
    const faulty = frame.readings.find((reading) => reading.id === FAULTY_NODE);
    if (!faulty) continue;
    raw += (faulty.result.initial_moisture_vwc - frame.truth) ** 2;
    corrected += (faulty.result.corrected_moisture_vwc - frame.truth) ** 2;
  }
  return { raw: Math.sqrt(raw / window.length), corrected: Math.sqrt(corrected / window.length) };
}
