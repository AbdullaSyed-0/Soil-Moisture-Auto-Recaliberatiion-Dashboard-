import React, { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { Telemetry } from '../data/telemetry';

export type Page = 'home' | 'field' | 'nodes' | 'simulator' | 'analysis';

export const PAGES: { id: Page; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'field', label: 'Field' },
  { id: 'nodes', label: 'Nodes' },
  { id: 'simulator', label: 'Simulator' },
  { id: 'analysis', label: 'Analysis' },
];

interface SiteHeaderProps {
  page: Page;
  mode: Telemetry['mode'];
  onNavigate: (page: Page) => void;
}

export const SiteHeader: React.FC<SiteHeaderProps> = ({ page, mode, onNavigate }) => {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    // Home stays clear, because its 3D scene fills the screen.
    const onScroll = () => setScrolled(page !== 'home' && window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [page]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const go = (event: React.MouseEvent, target: Page) => {
    // Leave "open in new tab" clicks to the browser.
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    setOpen(false);
    onNavigate(target);
  };

  return (
    <header className="site-header" data-solid={scrolled || open}>
      <a className="site-header__brand" href="#home" onClick={(event) => go(event, 'home')}>
        SoilSync
      </a>

      <nav id="site-nav" className="site-header__nav" data-open={open} aria-label="Main">
        {PAGES.map(({ id, label }) => (
          <a key={id} href={`#${id}`} aria-current={id === page ? 'page' : undefined} onClick={(event) => go(event, id)}>
            <span>{label}</span>
          </a>
        ))}
      </nav>

      <span
        className="data-tag"
        data-mode={mode}
        title={mode === 'demo' ? 'Simulated readings. The site switches to live data when a sensor node connects.' : 'Readings from connected sensor nodes'}
      >
        {mode === 'demo' ? 'Demo data' : 'Live'}
      </span>

      <button
        type="button"
        className="icon-button site-header__menu"
        aria-expanded={open}
        aria-controls="site-nav"
        aria-label={open ? 'Close menu' : 'Open menu'}
        onClick={() => setOpen(!open)}
      >
        {open ? <X size={22} /> : <Menu size={22} />}
      </button>
    </header>
  );
};
