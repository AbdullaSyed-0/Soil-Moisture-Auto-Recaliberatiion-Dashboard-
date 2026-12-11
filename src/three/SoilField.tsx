import React, { useEffect, useRef, useState } from 'react';
import { prefersReducedMotion, supportsWebGL } from '../lib/motion';
import { STATUS_TEXT } from '../data/nodes';
import type { ProbeState, FieldWorld, FieldWorldOptions } from './types';

interface SoilFieldProps {
  view: FieldWorldOptions['view'];
  probes: ProbeState[];
  raining?: boolean;
  focusedId?: string | null;
  onSelect?: (id: string) => void;
  className?: string;
  children?: React.ReactNode;
}

/** Space kept clear between labels, in pixels. */
const LABEL_GAP = 8;

/** The live 3D field. Labels are real buttons, so probes can also be reached by keyboard. */
export const SoilField: React.FC<SoilFieldProps> = ({
  view,
  probes,
  raining = false,
  focusedId = null,
  onSelect,
  className = '',
  children,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelRefs = useRef(new Map<string, HTMLButtonElement>());
  const worldRef = useRef<FieldWorld | null>(null);
  const latest = useRef({ probes, raining, focusedId, onSelect });
  const [state, setState] = useState<'loading' | 'ready' | 'unavailable'>('loading');

  useEffect(() => {
    latest.current = { probes, raining, focusedId, onSelect };
  });

  useEffect(() => {
    let cancelled = false;
    const lifts = new Map<string, number>();

    const start = async () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      if (!supportsWebGL()) {
        setState('unavailable');
        return;
      }
      try {
        const { createFieldWorld } = await import('./fieldWorld');
        if (cancelled) return;
        const world = createFieldWorld(canvas, {
          view,
          reducedMotion: prefersReducedMotion(),
          onSelect: (id) => latest.current.onSelect?.(id),
          onFrame: (positions) => {
            const placed: { x: number; y: number }[] = [];
            // Lowest first, so a label that would cover another one moves up, away from the probes.
            for (const { id, x, y, visible } of [...positions].sort((a, b) => b.y - a.y)) {
              const label = labelRefs.current.get(id);
              if (!label) continue;
              const focused = latest.current.focusedId;
              const shown = visible && (focused === null || focused === id);
              label.style.visibility = shown ? 'visible' : 'hidden';
              if (!shown) continue;
              const width = label.offsetWidth + LABEL_GAP;
              const height = label.offsetHeight + LABEL_GAP;
              let goal = 0;
              for (const other of placed) {
                if (Math.abs(other.x - x) < width) goal = Math.max(goal, y - other.y + height);
              }
              const lift = (lifts.get(id) ?? goal) + (goal - (lifts.get(id) ?? goal)) * 0.15;
              lifts.set(id, lift);
              placed.push({ x, y: y - goal });
              label.style.transform = `translate(-50%, -100%) translate(${x.toFixed(1)}px, ${(y - lift).toFixed(1)}px)`;
            }
          },
        });
        worldRef.current = world;
        world.setProbes(latest.current.probes);
        world.setRain(latest.current.raining);
        if (latest.current.focusedId) world.focusProbe(latest.current.focusedId);
        setState('ready');
      } catch (error) {
        console.error('[SoilField] 3D scene failed to start:', error);
        if (!cancelled) setState('unavailable');
      }
    };
    void start();

    return () => {
      cancelled = true;
      worldRef.current?.dispose();
      worldRef.current = null;
    };
  }, [view]);

  useEffect(() => worldRef.current?.setProbes(probes), [probes]);
  useEffect(() => worldRef.current?.setRain(raining), [raining]);
  useEffect(() => worldRef.current?.focusProbe(focusedId), [focusedId]);

  return (
    <div className={`stage ${className}`} data-state={state}>
      <canvas ref={canvasRef} className="stage__canvas" aria-hidden="true" />
      {state === 'loading' && <div className="stage__notice">Loading the soil field</div>}
      {state === 'unavailable' && (
        <div className="stage__notice">
          The 3D view isn't available in this browser. All readings are still shown on this page.
        </div>
      )}
      {state === 'ready' &&
        probes.map((probe) => (
          <button
            key={probe.id}
            type="button"
            ref={(element) => {
              if (element) labelRefs.current.set(probe.id, element);
              else labelRefs.current.delete(probe.id);
            }}
            className="probe-label"
            data-status={probe.status}
            aria-pressed={probe.id === focusedId}
            onClick={() => onSelect?.(probe.id)}
          >
            <span className="probe-label__name">{probe.label}</span>
            <span className="probe-label__value">
              {probe.vwc === null ? STATUS_TEXT[probe.status] : `${probe.vwc.toFixed(3)} m³/m³`}
            </span>
          </button>
        ))}
      {children}
    </div>
  );
};
