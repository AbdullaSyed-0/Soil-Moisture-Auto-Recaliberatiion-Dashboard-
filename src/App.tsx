import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { useTelemetry } from './data/telemetry';
import { prefersReducedMotion } from './lib/motion';
import { Home } from './pages/Home';
import { PageWipe, type PageWipeHandle } from './ui/PageWipe';
import { PAGES, SiteHeader, type Page } from './ui/SiteHeader';

gsap.registerPlugin(ScrollTrigger);

const loadField = () => import('./pages/Field');
const loadNodes = () => import('./pages/Nodes');
const loadSimulator = () => import('./pages/Simulator');
const loadAnalysis = () => import('./pages/Analysis');
const Field = lazy(() => loadField().then((module) => ({ default: module.Field })));
const Nodes = lazy(() => loadNodes().then((module) => ({ default: module.Nodes })));
const Simulator = lazy(() => loadSimulator().then((module) => ({ default: module.Simulator })));
const Analysis = lazy(() => loadAnalysis().then((module) => ({ default: module.Analysis })));

/** The page lives in the URL hash, so refresh, back and shared links all work. */
function pageFromHash(): Page {
  const hash = window.location.hash.slice(1);
  return PAGES.find(({ id }) => id === hash)?.id ?? 'home';
}

export const App: React.FC = () => {
  const telemetry = useTelemetry();
  const [page, setPage] = useState<Page>(pageFromHash);
  const wipe = useRef<PageWipeHandle>(null);
  const lenis = useRef<Lenis | null>(null);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const scroller = new Lenis({ allowNestedScroll: true });
    lenis.current = scroller;
    scroller.on('scroll', ScrollTrigger.update);
    const tick = (time: number) => scroller.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    return () => {
      gsap.ticker.remove(tick);
      scroller.destroy();
      lenis.current = null;
    };
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      setPage(pageFromHash());
      lenis.current?.scrollTo(0, { immediate: true, force: true });
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    const label = PAGES.find(({ id }) => id === page)?.label;
    document.title = page === 'home' ? 'SoilSync: soil sensors that correct themselves' : `${label} | SoilSync`;
  }, [page]);

  // Fetch the other pages early so the wipe never opens onto an empty screen.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void Promise.allSettled([loadField(), loadNodes(), loadSimulator(), loadAnalysis()]);
    }, 1500);
    return () => window.clearTimeout(timer);
  }, []);

  const navigate = useCallback((next: Page) => {
    if (next === pageFromHash()) {
      lenis.current?.scrollTo(0);
      return;
    }
    wipe.current?.play(() => {
      window.location.hash = next;
    });
  }, []);

  return (
    <div data-home={page === 'home' || undefined}>
      <SiteHeader page={page} mode={telemetry.mode} onNavigate={navigate} />
      <main>
        <Suspense fallback={<p className="page-loading">Loading</p>}>
          {page === 'home' && <Home nasa={telemetry.nasa} onNavigate={navigate} />}
          {page === 'field' && <Field telemetry={telemetry} />}
          {page === 'nodes' && <Nodes telemetry={telemetry} />}
          {page === 'simulator' && <Simulator />}
          {page === 'analysis' && <Analysis telemetry={telemetry} />}
        </Suspense>
      </main>
      {page !== 'home' && <footer className="site-footer">
        <p>SoilSync, an Engineering Design and Innovation project at VIT Pune.</p>
        <p>NASA data covers areas about 9 km wide, so it gives regional context rather than plot-level truth.</p>
      </footer>}
      <PageWipe ref={wipe} />
    </div>
  );
};
