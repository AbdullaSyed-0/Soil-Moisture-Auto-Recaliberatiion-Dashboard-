import type { Reading } from '../data/telemetry';
import type { ChartSeries } from './LineChart';

/** Raw, corrected and neighbour lines, styled the same on every chart. */
export function moistureSeries(readings: Reading[]): ChartSeries[] {
  return [
    { key: 'raw', label: 'Raw reading', color: 'var(--chart-raw)', values: readings.map((r) => r.raw), dashed: true },
    { key: 'peer', label: 'Neighbours', color: 'var(--chart-peer)', values: readings.map((r) => r.peer) },
    { key: 'corrected', label: 'After correction', color: 'var(--chart-corrected)', values: readings.map((r) => r.corrected) },
  ];
}
