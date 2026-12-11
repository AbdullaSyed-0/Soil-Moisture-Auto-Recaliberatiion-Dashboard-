import React, { useEffect, useRef, useState } from 'react';
import { prefersReducedMotion, supportsWebGL } from '../lib/motion';
import type { HomeWorld } from './homeWorld';

interface HomeStageProps {
  /** Position in the page, updated on scroll without re-rendering. */
  progressRef: React.RefObject<{ shot: number; hold: number }>;
  worldRef: React.RefObject<HomeWorld | null>;
  /** The scene is drawn, or can't be. Either way the page can open. */
  onReady: () => void;
}

/** The fixed 3D canvas behind the whole Home page. */
export const HomeStage: React.FC<HomeStageProps> = ({ progressRef, worldRef, onReady }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!supportsWebGL()) {
      onReady();
      return;
    }
    let cancelled = false;
    const start = async () => {
      try {
        const { createHomeWorld } = await import('./homeWorld');
        if (cancelled) return;
        const world = createHomeWorld(canvas, { reducedMotion: prefersReducedMotion() });
        world.setProgress(progressRef.current.shot, progressRef.current.hold);
        worldRef.current = world;
        setReady(true);
      } catch (error) {
        // The page still reads as text over the dark background.
        console.error('[HomeStage] 3D scene failed to start:', error);
      }
      if (!cancelled) onReady();
    };
    void start();
    return () => {
      cancelled = true;
      worldRef.current?.dispose();
      worldRef.current = null;
    };
  }, [progressRef, worldRef, onReady]);

  return (
    <div className="home-stage" data-ready={ready} aria-hidden="true">
      <canvas ref={canvasRef} />
    </div>
  );
};
