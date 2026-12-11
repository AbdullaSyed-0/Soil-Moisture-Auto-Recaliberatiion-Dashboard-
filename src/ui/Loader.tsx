import React, { useEffect, useState } from 'react';
import { prefersReducedMotion } from '../lib/motion';

const OUTER = 182;
const INNER = 66;
const HANDLES = [0, 90, 180, 270];

/** A dashed circle with drawing-tool handles on its four sides. */
export const DraftCircle: React.FC<{ r: number; handle: number }> = ({ r, handle }) => (
  <g className="draft">
    <circle r={r} className="draft__line" />
    {HANDLES.map((angle) => (
      <g key={angle} transform={`rotate(${angle}) translate(0 ${-r})`} className="draft__handle">
        <line x1={-handle} x2={handle} />
        <rect x="-4" y="-4" width="8" height="8" />
        <circle cx={-handle} r="4" />
        <circle cx={handle} r="4" />
      </g>
    ))}
  </g>
);

/** Green drafting screen that draws the pot from above, fills up, then opens onto the page. */
export const Loader: React.FC<{ ready: boolean }> = ({ ready }) => {
  const [progress, setProgress] = useState(0);
  const [gone, setGone] = useState(prefersReducedMotion);

  useEffect(() => {
    if (gone) return;
    let frame = 0;
    let finishing = 0;
    const started = performance.now();
    const tick = () => {
      // Creeps towards 80% while loading, then runs to the end.
      const waiting = 0.8 * (1 - Math.exp(-(performance.now() - started) / 900));
      if (ready) finishing += 0.02;
      const value = Math.min(1, waiting + finishing);
      setProgress(value);
      if (value < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [ready, gone]);

  const done = progress >= 1;
  useEffect(() => {
    if (!done) return;
    const timer = window.setTimeout(() => setGone(true), 1200);
    return () => window.clearTimeout(timer);
  }, [done]);

  if (gone) return null;
  return (
    <div className="loader" data-done={done} role="status" aria-label="Loading">
      <svg viewBox="-460 -300 920 600" aria-hidden="true">
        {[-OUTER, -INNER, INNER, OUTER].map((at) => (
          <g key={at} className="loader__guide">
            <line x1={at} x2={at} y1="-290" y2="290" />
            <line x1="-400" x2="400" y1={at} y2={at} />
          </g>
        ))}
        <circle
          r={(OUTER + INNER) / 2}
          className="loader__fill"
          strokeWidth={OUTER - INNER}
          pathLength={1}
          strokeDasharray="1 1"
          strokeDashoffset={1 - progress}
          transform="rotate(-90)"
        />
        <DraftCircle r={OUTER} handle={100} />
        <DraftCircle r={INNER} handle={38} />
      </svg>
    </div>
  );
};
