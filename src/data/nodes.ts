import type { ProbeStatus } from '../three/types';

export interface NodeInfo {
  id: string;
  /** The name the gateway and the drift engine use. */
  backendId: string;
  label: string;
  place: string;
  /** Where it stands on the 3D plot: x and z. Illustrative, not surveyed. */
  spot: [number, number];
}

/** The six nodes the drift engine has field coordinates for. Every page reads this list. */
export const NODES: NodeInfo[] = [
  { id: 'node-1', backendId: 'NODE_01', label: 'Node 1', place: 'North corner', spot: [-4.6, 1.9] },
  { id: 'node-2', backendId: 'NODE_02', label: 'Node 2', place: 'Central zone', spot: [-1.3, 2.85] },
  { id: 'node-3', backendId: 'NODE_03', label: 'Node 3', place: 'South incline', spot: [2.3, 1.9] },
  { id: 'node-4', backendId: 'NODE_04', label: 'Node 4', place: 'East rows', spot: [5.1, 0] },
  { id: 'node-5', backendId: 'NODE_05', label: 'Node 5', place: 'Far field', spot: [2.9, -2.85] },
  { id: 'node-6', backendId: 'NODE_06', label: 'Node 6', place: 'Middle rows', spot: [-0.6, -0.95] },
];

/** The probe that goes wrong in the demo and the simulator. */
export const FAULTY_NODE = 'node-3';

export const STATUS_TEXT: Record<ProbeStatus, string> = {
  calibrated: 'Calibrated',
  drifting: 'Drifting',
  review: 'Needs review',
  offline: 'Offline',
};
