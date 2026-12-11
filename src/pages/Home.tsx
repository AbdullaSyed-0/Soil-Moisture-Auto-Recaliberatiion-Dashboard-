import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronDown } from 'lucide-react';
import type { NasaContext } from '../data/telemetry';
import { HomeStage } from '../three/HomeStage';
import type { HomeWorld } from '../three/homeWorld';
import { DraftCircle, Loader } from '../ui/Loader';
import type { Page } from '../ui/SiteHeader';

/** Thresholds and weights on this page are the defaults in server/drift_engine.js. */
const WEIGHTS = [
  { label: 'Neighbours agree', value: 35 },
  { label: 'Gap persists', value: 25 },
  { label: 'NASA trend matches', value: 20 },
  { label: 'Signal quality', value: 20 },
];

const STEPS: { title: string; body: React.ReactNode }[] = [
  { title: 'Convert', body: <>Probe voltage becomes volumetric water content through a <em>linear calibration</em>.</> },
  { title: 'Compare', body: <>Each probe is checked against the <em>median</em> of its neighbours.</> },
  { title: 'Wait', body: <>The gap has to last <em>five readings</em> before it counts as drift.</> },
  { title: 'Rule out weather', body: <>If it’s raining, or every probe gets wetter together, calibration is <em>locked</em>.</> },
  { title: 'Score the evidence', body: <>Four signals make one score. Below <em>80%</em>, SoilSync alerts but changes nothing.</> },
  { title: 'Correct', body: <>The offset moves a <em>quarter</em> of the way per step, up to a fixed limit.</> },
];

const PANELS: { tone: string; title: string; note: string; lines: string[]; image?: string }[] = [
  { tone: 'rust', title: 'Zero Hunger', note: 'SDG 2', lines: ['Trustworthy moisture readings support better irrigation decisions.'], image: '/plant_sensor_light.jpg' },
  { tone: 'clay', title: 'Working', note: 'Today', lines: ['Wi-Fi gateway that adds nodes as they report in', 'Rule-based drift engine', 'NASA weather and soil moisture feed', 'Simulator running the real engine'] },
  { tone: 'olive', title: 'Industry', note: 'SDG 9', lines: ['Software correction keeps low-cost sensors useful for longer.'], image: '/plant_sensor_rootzone.jpg' },
  { tone: 'cream', title: 'To do', note: 'Next', lines: ['Calibrate each probe against oven-dried soil samples', 'Train a drift model on Cook Agronomy Farm data', 'Publish measured accuracy'] },
  { tone: 'green', title: 'Climate', note: 'SDG 13', lines: ['Knowing when soil is really dry helps avoid wasting fresh water.'], image: '/plant_sensor_dark.jpg' },
];

const PAYLOAD = `POST /api/telemetry

{
  "node_id": "NODE_01",
  "timestamp_ms": 1765432800000,
  "raw_adc": 2140,
  "filtered_adc": 2138,
  "sensor_voltage_v": 1.723
}`;

const clamp = (value: number) => Math.min(Math.max(value, 0), 1);

/** Text that slides up line by line when its section becomes active. */
const Lines: React.FC<{ text: string[] }> = ({ text }) => (
  <>
    {text.map((line, i) => (
      <span key={line} className="line" style={{ '--n': i } as React.CSSProperties}><span>{line} </span></span>
    ))}
  </>
);

const ScrollCue = () => (
  <p className="cue" aria-hidden="true"><i><ChevronDown size={12} /></i>Scroll to continue</p>
);

/** Small line drawing for each step. */
const StepArt: React.FC<{ step: number }> = ({ step }) => (
  <svg className="steps__art" viewBox="0 0 320 240" aria-hidden="true">
    {step === 0 && <><path d="M40 200V40M40 200h240" /><path className="hot" d="M40 190 270 60" /><circle className="dot" cx="155" cy="125" r="7" /></>}
    {step === 1 && <><path d="M40 90h240M40 112h240" /><path className="hot" d="M40 100c60 0 90 10 120 50s80 40 120 40" /></>}
    {step === 2 && [0, 1, 2, 3, 4].map((i) => <circle key={i} className={i === 4 ? 'dot' : undefined} cx={60 + i * 50} cy="120" r="15" />)}
    {step === 3 && <>{[0, 1, 2, 3, 4, 5].map((i) => <path key={i} d={`M${64 + i * 40} ${38 + (i % 2) * 18}l-16 48`} />)}<rect x="125" y="144" width="70" height="54" rx="6" className="hot" /><path className="hot" d="M140 144v-10a20 20 0 0 1 40 0v10" /></>}
    {step === 4 && <><path d="M60 180a100 100 0 0 1 200 0" /><path className="hot" d="M60 180a100 100 0 0 1 181-59" /><path d="M160 180 226 112" /></>}
    {step === 5 && <><path d="M40 70h240" strokeDasharray="3 6" /><path className="hot" d="M40 190h50v-48h50v-30h50v-20h50v-14h40" /></>}
  </svg>
);

interface HomeProps {
  nasa: NasaContext | null;
  onNavigate: (page: Page) => void;
}

export const Home: React.FC<HomeProps> = ({ nasa, onNavigate }) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const tabRef = useRef<HTMLButtonElement>(null);
  const progressRef = useRef({ shot: 0, hold: 0 });
  const worldRef = useRef<HomeWorld | null>(null);
  const [ready, setReady] = useState(false);
  const [score, setScore] = useState(62);
  const [copied, setCopied] = useState(false);
  const onReady = useCallback(() => setReady(true), []);

  // One scroll handler drives everything: the 3D camera, the pinned sections and the header.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const page = document.documentElement;
    const pinned = [...root.querySelectorAll<HTMLElement>('[data-pin]')];
    const light = root.querySelector<HTMLElement>('.facts');
    let spans: { top: number; end: number; shot: boolean }[] = [];
    let height = window.innerHeight;

    const update = () => {
      const y = window.scrollY;
      pinned.forEach((section, i) => {
        const { top, end } = spans[i];
        section.style.setProperty('--p', clamp((y - top) / Math.max(end - top, 1)).toFixed(4));
        section.toggleAttribute('data-active', y > top - height * 0.45 && y < end + height * 0.45);
      });

      // Between two sections the camera travels from one shot to the next.
      const shots = spans.filter((span) => span.shot);
      shots.forEach(({ top, end }, i) => {
        if (y < top) return;
        const next = shots[i + 1];
        const leave = next ? Math.max(end, next.top - height) : end;
        progressRef.current = {
          shot: i + (next ? clamp((y - leave) / Math.max(next.top - leave, 1)) : 0),
          hold: clamp((y - top) / Math.max(end - top, 1)),
        };
      });
      worldRef.current?.setProgress(progressRef.current.shot, progressRef.current.hold);

      // The big wordmark shrinks into the header.
      const small = window.innerWidth < 861;
      const full = (window.innerWidth * (small ? 0.135 : 0.083)) / 27;
      const open = 1 - clamp(y / (height * 0.75)) ** 0.7;
      page.style.setProperty('--brand-scale', String(1 + (full - 1) * open));
      page.style.setProperty('--brand-y', `${open * (small ? 70 : 34)}px`);

      if (light) {
        const box = light.getBoundingClientRect();
        page.toggleAttribute('data-ink', box.top < 40 && box.bottom > 40);
        page.toggleAttribute('data-veil', box.bottom <= 40);
      }
      if (tabRef.current) {
        const through = y / Math.max(page.scrollHeight - height, 1);
        tabRef.current.style.setProperty('--y', `${through * (height - tabRef.current.offsetHeight)}px`);
        tabRef.current.toggleAttribute('data-tucked', y > 120);
      }
    };
    const measure = () => {
      height = window.innerHeight;
      spans = pinned.map((section) => {
        const top = section.getBoundingClientRect().top + window.scrollY;
        return { top, end: top + Math.max(section.offsetHeight - height, 0), shot: section.dataset.shot !== undefined };
      });
      update();
    };
    measure();
    const resizes = new ResizeObserver(measure);
    resizes.observe(root);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', update, { passive: true });
    return () => {
      resizes.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', update);
      page.style.removeProperty('--brand-scale');
      page.style.removeProperty('--brand-y');
      page.removeAttribute('data-ink');
      page.removeAttribute('data-veil');
    };
  }, []);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const go = (page: Page) => (event: React.MouseEvent) => {
    event.preventDefault();
    onNavigate(page);
  };

  const level = score >= 80 ? 'high' : score >= 50 ? 'mid' : 'low';
  const verdict = { high: 'Correct it', mid: 'Alert only', low: 'Log only' }[level];

  return (
    <div ref={rootRef} className="home" data-ready={ready}>
      <Loader ready={ready} />
      <HomeStage progressRef={progressRef} worldRef={worldRef} onReady={onReady} />

      <button ref={tabRef} type="button" className="side-tab" onClick={() => onNavigate('simulator')}>
        <span>Sensor simulator</span>
      </button>

      <section className="pin hero" data-pin data-shot style={{ height: '190svh' }}>
        <div className="pin__stage">
          <h1 className="sr-only">SoilSync: soil sensors that correct themselves</h1>
          <p className="hero__tag"><Lines text={['Buried once. Corrected in place.']} /></p>
          <p className="hero__copy"><Lines text={['Buried probes slowly stop telling', 'the truth. SoilSync checks each one', 'and corrects it in software.']} /></p>
          <div className="hero__card">
            <h2><Lines text={['Built at', 'VIT Pune,', 'for soil that', 'can’t speak up.']} /></h2>
            <p><Lines text={['The crop grows.', 'The probes stay', 'where you put them.']} /></p>
          </div>
          <button type="button" className="hero__thumb" onClick={() => onNavigate('field')}>
            <img src="/plant_sensor_dark.jpg" alt="" />
            <span>Open field</span>
          </button>
          <ScrollCue />
        </div>
      </section>

      <section className="pin split" data-pin data-shot style={{ height: '170svh' }}>
        <div className="pin__stage">
          <h2 className="split__title"><Lines text={['More than', 'a sensor.']} /></h2>
          <p className="split__copy"><Lines text={['It’s a small network', 'that notices when one', 'of its own is wrong*']} /></p>
          <small className="aside">* and says so</small>
        </div>
      </section>

      <section className="pin consensus" data-pin data-shot style={{ height: '260svh' }}>
        <div className="pin__stage">
          <div className="aura" aria-hidden="true" />
          <h2 className="consensus__title"><Lines text={['Powered by peers*']} /></h2>
          <p className="consensus__tag">Six probes, one field</p>
          <p className="consensus__left">Spread out between<br />the crop rows</p>
          <p className="consensus__right"><Lines text={['Every probe is checked', 'against the others.', 'Nobody marks their', 'own homework.']} /></p>
          <small className="aside">* ESP32-C6 nodes over Wi-Fi</small>
        </div>
      </section>

      <section className="pin drifting" data-pin data-shot style={{ height: '230svh' }}>
        <div className="pin__stage">
          <h2 className="drifting__title"><small>So slowly,</small><span>it’s drifting</span></h2>
          <ScrollCue />
        </div>
      </section>

      <section className="pin thermal" data-pin data-shot style={{ height: '230svh' }}>
        <div className="pin__stage">
          <div className="thermal__panel">
            <i className="thermal__icon" aria-hidden="true" />
            <h3>Sees what the eye can’t</h3>
            <p>From outside, a drifting probe looks exactly like a healthy one. The gap only shows up when you compare it.</p>
            <h2><Lines text={['Drift', 'detection']} /></h2>
          </div>
          <ol className="thermal__scale" aria-label="What each confidence score does">
            <li>Correct<small>80 to 100%</small></li>
            <li>Alert<small>50 to 80%</small></li>
            <li>Log<small>Under 50%</small></li>
          </ol>
          <div className="thermal__formula">
            <p>Confidence score<small>The colours are an effect, not a heat reading</small></p>
            <p className="formula"><i>C</i> = .35<i>P</i> + .25<i>T</i> + .20<i>N</i> + .20<i>Q</i></p>
          </div>
        </div>
      </section>

      <section className="pin rings" data-pin data-shot style={{ height: '210svh' }}>
        <div className="pin__stage">
          <svg viewBox="-460 -300 920 600" aria-hidden="true">
            <DraftCircle r={230} handle={100} />
            <DraftCircle r={150} handle={64} />
            {[0, 60, 120, 180, 240, 300].map((angle) => (
              <g key={angle} transform={`rotate(${angle + 30}) translate(150 0)`} className="rings__node"><circle r="15" /><circle r="5" /></g>
            ))}
          </svg>
          <div className="rings__text">
            <h2><Lines text={['One answer', 'from all six']} /></h2>
            <p>The median wins, so one bad probe can’t drag the field with it.</p>
          </div>
          <ScrollCue />
        </div>
      </section>

      <section className="pin locked" data-pin data-shot style={{ height: '220svh' }}>
        <div className="pin__stage">
          <p className="locked__tag">Strong evidence or nothing</p>
          <h2><Lines text={['Locked when', 'it rains']} /></h2>
          <p className="locked__copy">If it’s raining, or every probe gets wetter together, that isn’t drift. Calibration waits until the weather has passed.</p>
          <div className="meter" data-level={level} style={{ '--score': score / 100 } as React.CSSProperties}>
            <p><span>Confidence (try it)</span><output>{score}%</output></p>
            <div className="meter__view"><b>{verdict}</b></div>
            <input type="range" min={0} max={100} value={score} aria-label="Try a confidence score" aria-valuetext={`${score}%, ${verdict}`} onChange={(event) => setScore(Number(event.target.value))} />
          </div>
          <ScrollCue />
        </div>
      </section>

      <section className="pin below" data-pin data-shot style={{ height: '210svh' }}>
        <div className="pin__stage">
          <p className="below__top">Nobody digs the probe up</p>
          <h2 className="below__title"><small>Fixed while</small><span>underground</span></h2>
          <p className="below__copy">Salt, temperature swings and settling soil change what a probe reports. The soil hasn’t changed, but the reading has.</p>
          <ScrollCue />
        </div>
      </section>

      <section className="facts">
        <article className="facts__green">
          <h3>Readings before it counts as drift</h3>
          <p>One odd reading can’t trigger anything. The gap has to keep going in the same direction.</p>
          <b aria-hidden="true">5</b>
        </article>
        <article>
          <h3>Largest correction allowed</h3>
          <svg viewBox="0 0 320 200" aria-hidden="true">
            <path d="M20 30h280M20 170h280" strokeDasharray="4 7" />
            <path d="M20 100h280" />
            <path className="facts__curve" d="M20 100C80 100 80 48 130 40s40 92 80 118 60-34 90-58" />
          </svg>
          <p>±0.18 m³/m³. The offset can never go past it.</p>
        </article>
        <article>
          <h3>What makes up the confidence score</h3>
          <ul>{WEIGHTS.map((weight) => <li key={weight.label}><b>{weight.value}%</b> {weight.label}</li>)}</ul>
          <p>Four signals, weighted by how much each one counts.</p>
        </article>
      </section>

      <section className="steps" data-pin data-shot>
        <h2 className="sr-only">How a correction is decided</h2>
        <ol>
          {STEPS.map((step, i) => (
            <li key={step.title}>
              <div>
                <p className="steps__count">Step {i + 1} <span>/ {STEPS.length}</span></p>
                <h3>{step.body}</h3>
                <p className="steps__name">{step.title}</p>
              </div>
              <StepArt step={i} />
            </li>
          ))}
        </ol>
      </section>

      <section className="pin panels" data-pin style={{ height: '480svh' }}>
        <div className="pin__stage">
          <h2 className="sr-only">Where the project stands and why it matters</h2>
          <ul>
            {PANELS.map((panel) => (
              <li key={panel.title} data-tone={panel.tone} data-plain={!panel.image}>
                {panel.image && <img src={panel.image} alt="" />}
                <p className="panels__note">{panel.note}</p>
                <h3>{panel.title}</h3>
                <div>{panel.lines.map((line) => <p key={line}>{line}</p>)}</div>
              </li>
            ))}
          </ul>
          <ScrollCue />
        </div>
      </section>

      <section className="payload" data-pin data-shot>
        <div>
          <h2>One small message</h2>
          <p>This is all a probe has to send. The gateway does the rest.</p>
          <pre tabIndex={0} aria-label="Example request"><code>{PAYLOAD}</code></pre>
          {nasa && (
            <p className="payload__nasa">
              NASA, {nasa.place}: {nasa.temperature !== null && <>{nasa.temperature.toFixed(1)} °C, </>}
              {nasa.humidity !== null && <>{Math.round(nasa.humidity)}% humidity, </>}observed {nasa.observed}
            </p>
          )}
        </div>
      </section>

      <section className="finale" data-pin data-shot>
        <div className="finale__pitch">
          <h2>The soil never lied.<br />The sensor did.</h2>
          <h2>Go and see which probe<br />is drifting.</h2>
          <button type="button" className="button" onClick={() => onNavigate('field')}>Open the field <ArrowRight size={16} aria-hidden="true" /></button>
        </div>
        <div className="finale__foot">
          <div className="finale__share">
            <p><em>Built at VIT Pune</em><br />Show it to someone<br />who owns a field</p>
            <button type="button" onClick={copyLink}>{copied ? 'Copied' : 'Copy link'}</button>
          </div>
          <nav aria-label="Pages">
            <a href="#field" onClick={go('field')}>Field</a>
            <a href="#nodes" onClick={go('nodes')}>Nodes</a>
            <a href="#simulator" onClick={go('simulator')}>Simulator</a>
            <a href="#analysis" onClick={go('analysis')}>Analysis</a>
          </nav>
          <p className="finale__note">SoilSync is an Engineering Design and Innovation project at VIT Pune. NASA data covers areas about 9 km wide, so it gives regional context rather than plot-level truth.</p>
        </div>
      </section>
    </div>
  );
};
