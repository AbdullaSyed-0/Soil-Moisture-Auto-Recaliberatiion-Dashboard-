import { useEffect, useMemo, useState } from 'react';
import {
  TelemetryApiClient,
  toFrontendNodeId,
  type BackendNodeStatus,
  type BackendTelemetryRecord,
} from '../services/apiAdapter';
import type { ProbeState, ProbeStatus } from '../three/types';
import { NODES } from './nodes';
import { FAULT_STEP, HOURS_PER_STEP, runSimulation, SIM_STEPS, type SimFrame } from './simulate';

export interface Reading {
  /** Milliseconds since the epoch. */
  time: number;
  raw: number;
  corrected: number;
  peer: number | null;
  voltage: number;
  adc: number;
  offset: number;
  /** 0-100 */
  confidence: number;
  status: ProbeStatus;
  reason: string;
}

export interface NodeView {
  id: string;
  label: string;
  place: string;
  online: boolean;
  lastSeen: number | null;
  latest: Reading | null;
  /** Oldest first. */
  history: Reading[];
}

export interface NasaContext {
  place: string;
  observed: string;
  temperature: number | null;
  rain: number | null;
  humidity: number | null;
  surfaceMoisture: number | null;
  series: { time: number; surface: number; root: number }[];
}

export interface Telemetry {
  mode: 'demo' | 'live';
  gateway: 'connecting' | 'connected' | 'unreachable';
  nodes: NodeView[];
  nasa: NasaContext | null;
}

export const api = new TelemetryApiClient();

const POLL_MS = 2000;
const DEMO_STEP_MS = 3000;
const HISTORY_LIMIT = 120;

const REASONS: Record<string, string> = {
  NOMINAL_OPERATION: 'Agrees with its neighbours',
  ERR_HIGH_VARIABILITY_500M_1HR_MANUAL_CHECKUP: 'Drift keeps reversing, so it needs a manual check',
  WARN_STATIC_NODE_PEERS_CHANGING_CHECK_PROBE: 'Reading is frozen while its neighbours change',
  ERR_SENSOR_INVARIANT_VALUE_STUCK: 'Stuck on one value',
  ERR_HIGH_FREQUENCY_ELECTRONIC_NOISE: 'Signal is too noisy to correct',
  INFO_BIMODAL_MOIST_DRY_RATIO_BALANCED: 'Plot has wet and dry areas, which isn’t drift',
  INFO_SIMULTANEOUS_MOISTURE_SURGE_DETECTED: 'All probes got wetter together, so this isn’t drift',
  INFO_RAIN_EVENT_CALIBRATION_LOCKED: 'Rain detected, so calibration is paused',
  AMBIGUOUS_TWO_NODE_DISCREPANCY_VERIFICATION_REQUIRED: 'Two probes disagree and there is no third to decide',
  WARN_TRANSIENT_TWO_NODE_DISCREPANCY: 'Two probes briefly disagree',
  ERR_PEER_DIVERGENCE_PERSISTENT_ELIGIBLE: 'Drift confirmed and ready to correct',
  ERR_PEER_DIVERGENCE_PERSISTENT_NO_PRECIP: 'Drift confirmed with no rain to explain it',
  WARN_MODERATE_PEER_DEVIATION: 'Moving away from its neighbours',
  USER_TRIGGERED_CONSENSUS_NASA_RECALIBRATED: 'Recalibrated by an operator',
  ERR_OFFSET_LIMIT_BMAX_REACHED: 'Correction hit its safety limit',
  AUTONOMOUS_PEER_CONSENSUS_COMPENSATED: 'Correction applied',
  WARN_CALIBRATION_ROLLED_BACK_ERROR_INCREASED: 'Last step made agreement worse, so it was rolled back',
};

/** Turns the engine's reason code into a sentence. Unknown codes are shown as they are. */
export function describeReason(code: string): string {
  return REASONS[code] ?? code.replaceAll('_', ' ').toLowerCase();
}

export function toStatus(status: BackendTelemetryRecord['drift_status']): ProbeStatus {
  if (status === 'manual_review') return 'review';
  if (status === 'suspected_drift') return 'drifting';
  return 'calibrated';
}

/** A node with no current reading counts as offline. */
export const statusOf = (node: NodeView): ProbeStatus => (node.online && node.latest ? node.latest.status : 'offline');

export function toProbes(nodes: NodeView[]): ProbeState[] {
  return nodes.map((node) => ({
    id: node.id,
    label: node.label,
    vwc: node.online && node.latest ? node.latest.corrected : null,
    status: statusOf(node),
  }));
}

export function formatVwc(value: number | null | undefined): string {
  return value === null || value === undefined ? 'No reading' : `${value.toFixed(3)} m³/m³`;
}

function fromRecord(record: BackendTelemetryRecord): Reading {
  const raw = record.initial_moisture_vwc ?? 0.725 - 0.25 * record.sensor_voltage_v;
  return {
    time: record.received_at ? Date.parse(record.received_at) : record.timestamp_ms,
    raw,
    corrected: record.corrected_moisture_vwc ?? raw,
    peer: record.peer_reference_vwc ?? null,
    voltage: record.sensor_voltage_v,
    adc: record.raw_adc,
    offset: record.offset_b_hat ?? 0,
    confidence: record.confidence_score ?? 0,
    status: toStatus(record.drift_status),
    reason: record.reason_code ?? 'NOMINAL_OPERATION',
  };
}

export function fromSimulation(frame: SimFrame, nodeId: string, time: number): Reading | null {
  const reading = frame.readings.find((candidate) => candidate.id === nodeId);
  if (!reading) return null;
  const { result } = reading;
  return {
    time,
    raw: result.initial_moisture_vwc,
    corrected: result.corrected_moisture_vwc,
    peer: result.peer_reference_vwc,
    voltage: reading.voltage,
    adc: reading.adc,
    offset: result.offset_b_hat,
    confidence: result.confidence_score,
    status: toStatus(result.drift_status),
    reason: result.reason_code,
  };
}

function demoNodes(frames: SimFrame[], step: number, now: number): NodeView[] {
  return NODES.map(({ id, label, place }) => {
    const history = frames
      .slice(0, step + 1)
      .map((frame, i) => fromSimulation(frame, id, now - (step - i) * HOURS_PER_STEP * 3_600_000))
      .filter((reading) => reading !== null);
    return { id, label, place, online: true, lastSeen: now, latest: history.at(-1) ?? null, history };
  });
}

function liveNodes(statuses: BackendNodeStatus[], histories: Map<string, Reading[]>): NodeView[] {
  return statuses.map((status) => {
    const id = toFrontendNodeId(status.node_id);
    const info = NODES.find((node) => node.id === id);
    return {
      id,
      label: info?.label ?? status.node_id,
      place: info?.place ?? '',
      online: status.is_online,
      lastSeen: status.last_seen ? Date.parse(status.last_seen) : null,
      latest: status.latest_telemetry ? fromRecord(status.latest_telemetry) : null,
      history: histories.get(id) ?? [],
    };
  });
}

/* eslint-disable @typescript-eslint/no-explicit-any -- the API client returns this response untyped */
export function parseNasa(data: any): NasaContext | null {
  const weather = data?.weather;
  if (!weather) return null;
  return {
    place: weather.location_label ?? 'Unknown location',
    observed: weather.observation_date ?? '',
    temperature: weather.temperature_c ?? null,
    rain: weather.precipitation_mm_day ?? null,
    humidity: weather.relative_humidity_pct ?? null,
    surfaceMoisture: data.smap?.latest_surface_vwc ?? weather.nasa_surface_vwc ?? null,
    series: (data.smap_series ?? []).map((point: any) => ({
      time: Date.parse(point.timestamp_utc),
      surface: point.vwc,
      root: point.rootzone_vwc,
    })),
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/**
 * The one telemetry source for every page. Plays demo data until a sensor node comes online, then
 * stays on live data for the rest of the visit, so a dropped node shows as offline rather than as demo.
 */
export function useTelemetry(): Telemetry {
  const [live, setLive] = useState<NodeView[] | null>(null);
  const [gateway, setGateway] = useState<Telemetry['gateway']>('connecting');
  const [nasa, setNasa] = useState<NasaContext | null>(null);
  const [demo, setDemo] = useState(() => ({ step: FAULT_STEP + 4, now: Date.now() }));
  const frames = useMemo(() => runSimulation('gradual'), []);
  const isLive = live !== null;

  useEffect(() => {
    let active = true;
    let timer = 0;
    let wentLive = false;

    const poll = async () => {
      if (!document.hidden) {
        const response = await api.fetchAllNodes();
        if (!active) return;
        setGateway(response.success ? 'connected' : 'unreachable');
        const statuses = response.nodes ?? [];
        wentLive ||= statuses.some((status) => status.is_online);
        if (wentLive && response.success) {
          const histories = new Map<string, Reading[]>();
          await Promise.all(
            statuses.map(async (status) => {
              const result = await api.fetchNodeHistory(status.node_id, HISTORY_LIMIT);
              const readings = (result.history ?? []).map(fromRecord).sort((a, b) => a.time - b.time);
              histories.set(toFrontendNodeId(status.node_id), readings);
            }),
          );
          if (!active) return;
          setLive(liveNodes(statuses, histories));
        }
      }
      if (active) timer = window.setTimeout(poll, POLL_MS);
    };
    void poll();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    let active = true;
    void api.fetchExternalContext().then((response) => {
      if (active && response.success) setNasa(parseNasa(response.data));
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (isLive) return;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      setDemo(({ step }) => ({ step: step + 1 < SIM_STEPS ? step + 1 : FAULT_STEP - 10, now: Date.now() }));
    }, DEMO_STEP_MS);
    return () => window.clearInterval(timer);
  }, [isLive]);

  const nodes = useMemo(() => live ?? demoNodes(frames, demo.step, demo.now), [live, frames, demo]);
  return { mode: isLive ? 'live' : 'demo', gateway, nodes, nasa };
}
