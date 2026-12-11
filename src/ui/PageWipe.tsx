import React, { useImperativeHandle, useRef } from 'react';
import gsap from 'gsap';
import { prefersReducedMotion } from '../lib/motion';

export interface PageWipeHandle {
  /** Covers the screen with soil layers, runs `swap`, then uncovers the new page. */
  play(swap: () => void): void;
}

export const PageWipe: React.FC<{ ref?: React.Ref<PageWipeHandle> }> = ({ ref }) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const timeline = useRef<gsap.core.Timeline | null>(null);

  useImperativeHandle(ref, () => ({
    play(swap) {
      const root = rootRef.current;
      if (!root || prefersReducedMotion()) {
        swap();
        return;
      }
      timeline.current?.kill();
      const layers = root.children;
      timeline.current = gsap
        .timeline()
        // y: 0 clears the pixel offset GSAP reads from the CSS starting position.
        .set(layers, { y: 0, yPercent: 100 })
        .to(layers, { yPercent: 0, duration: 0.45, ease: 'power3.inOut', stagger: 0.06 })
        .add(swap)
        .to(layers, {
          yPercent: -100,
          duration: 0.55,
          ease: 'power3.inOut',
          stagger: { each: 0.06, from: 'end' },
          delay: 0.1,
        });
    },
  }));

  return (
    <div ref={rootRef} className="page-wipe" aria-hidden="true">
      <span />
      <span />
      <span />
    </div>
  );
};
