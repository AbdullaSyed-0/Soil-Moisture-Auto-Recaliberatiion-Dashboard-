export type ProbeStatus = 'calibrated' | 'drifting' | 'review' | 'offline';

/** What the 3D field needs to know about a node. `vwc` is null when there is no reading. */
export interface ProbeState {
  id: string;
  label: string;
  vwc: number | null;
  status: ProbeStatus;
}

export interface ProbeScreenPosition {
  id: string;
  x: number;
  y: number;
  visible: boolean;
}

export interface FieldWorldOptions {
  /** The whole farm plot, or a cross-section with the probes side by side. */
  view: 'farm' | 'section';
  reducedMotion: boolean;
  onSelect?: (id: string) => void;
  onFrame?: (positions: ProbeScreenPosition[]) => void;
}

export interface FieldWorld {
  setProbes(probes: ProbeState[]): void;
  setRain(raining: boolean): void;
  focusProbe(id: string | null): void;
  dispose(): void;
}
