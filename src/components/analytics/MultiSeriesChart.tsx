import React, { useEffect, useRef, useState } from 'react';
import type { CanonicalTelemetry } from '../../types/telemetry';

interface MultiSeriesChartProps {
  data: CanonicalTelemetry[];
  targetNodeId: string;
}

export const MultiSeriesChart: React.FC<MultiSeriesChartProps> = ({ data, targetNodeId }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Series visibility toggles
  const [showRaw, setShowRaw] = useState(true);
  const [showPeer, setShowPeer] = useState(true);
  const [showSmap, setShowSmap] = useState(true);
  const [showCorrected, setShowCorrected] = useState(true);
  const [showGravimetric, setShowGravimetric] = useState(true);

  // Hover state for tooltip
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [mousePos, setMousePos] = useState<{ x: number; y: number } | null>(null);

  // Filter records for the target node
  const nodeRecords = data.filter(r => r.node_id === targetNodeId);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || nodeRecords.length === 0) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Handle high DPI displays
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const width = rect.width;
    const height = rect.height;

    // Fetch theme colors dynamically from CSS variables
    const computed = getComputedStyle(canvas);
    const gridColor = computed.getPropertyValue('--border-sand-gray').trim() || '#DDD5C8';
    const textColor = computed.getPropertyValue('--text-secondary').trim() || '#586E80';
    const headingColor = computed.getPropertyValue('--navy-dark').trim() || '#1F3445';
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';

    // Margins
    const padLeft = 60;
    const padRight = 30;
    const padTop = 30;
    const padBottom = 40;
    const chartW = width - padLeft - padRight;
    const chartH = height - padTop - padBottom;

    ctx.clearRect(0, 0, width, height);

    // Calculate dynamic Y-axis bounds (VWC m³/m³) so low dry-air readings (0.02) also plot cleanly
    const minObserved = Math.min(
      ...nodeRecords.flatMap(r => [r.initial_moisture_vwc, r.corrected_moisture_vwc, r.peer_median_vwc])
    );
    const maxObserved = Math.max(
      ...nodeRecords.flatMap(r => [r.initial_moisture_vwc, r.corrected_moisture_vwc, r.peer_median_vwc])
    );
    const minY = minObserved < 0.15 ? 0.00 : 0.15;
    const maxY = maxObserved > 0.45 ? 0.50 : 0.45;
    const yRange = maxY - minY;

    const getY = (val: number) => {
      const clamped = Math.max(minY, Math.min(maxY, val));
      return padTop + chartH - ((clamped - minY) / yRange) * chartH;
    };

    const getX = (idx: number) => {
      if (nodeRecords.length <= 1) return padLeft + chartW / 2;
      return padLeft + (idx / (nodeRecords.length - 1)) * chartW;
    };

    // 1. Draw Faint Soil Moisture Background Bands
    ctx.fillStyle = isDark ? 'rgba(212, 178, 140, 0.07)' : 'rgba(235, 228, 213, 0.4)';
    ctx.fillRect(padLeft, getY(0.20), chartW, getY(minY) - getY(0.20));

    ctx.fillStyle = isDark ? 'rgba(69, 186, 130, 0.06)' : 'rgba(227, 239, 233, 0.35)';
    ctx.fillRect(padLeft, getY(0.32), chartW, getY(0.20) - getY(0.32));

    ctx.fillStyle = isDark ? 'rgba(77, 188, 235, 0.06)' : 'rgba(228, 243, 250, 0.35)';
    ctx.fillRect(padLeft, getY(maxY), chartW, getY(0.32) - getY(maxY));

    // 2. Draw Grid Lines & Y-Axis Labels
    ctx.strokeStyle = gridColor;
    ctx.lineWidth = 1;
    ctx.fillStyle = textColor;
    ctx.font = '11px "IBM Plex Mono", monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';

    const ySteps = 6;
    for (let i = 0; i <= ySteps; i++) {
      const vwcVal = minY + (i / ySteps) * yRange;
      const y = getY(vwcVal);
      
      ctx.beginPath();
      ctx.setLineDash(i === 0 ? [] : [3, 3]);
      ctx.moveTo(padLeft, y);
      ctx.lineTo(width - padRight, y);
      ctx.stroke();

      ctx.fillText(`${vwcVal.toFixed(2)}`, padLeft - 8, y);
    }
    ctx.setLineDash([]);

    // Y-Axis Unit Title
    ctx.save();
    ctx.translate(16, height / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.font = '600 11px Inter, sans-serif';
    ctx.fillStyle = headingColor;
    ctx.fillText('Soil Moisture VWC (m³/m³)', 0, 0);
    ctx.restore();

    // 3. Draw X-Axis Ticks & Timestamps
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const xTickInterval = Math.max(1, Math.floor(nodeRecords.length / 8));
    for (let i = 0; i < nodeRecords.length; i += xTickInterval) {
      const x = getX(i);
      const rec = nodeRecords[i];
      const timeStr = rec.timestamp_utc.split('T')[1]?.substring(0, 5) || '';

      ctx.beginPath();
      ctx.moveTo(x, padTop + chartH);
      ctx.lineTo(x, padTop + chartH + 5);
      ctx.stroke();

      ctx.fillText(timeStr, x, padTop + chartH + 8);
    }

    // 4. Plot Series 1: SMAP 9km External Reference (Sky Blue - Dashed Line)
    if (showSmap) {
      ctx.save();
      ctx.strokeStyle = isDark ? '#4DBCEB' : '#3A91B8';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);

      let inSegment = false;
      for (let i = 0; i < nodeRecords.length; i++) {
        const val = nodeRecords[i].smap_surface_vwc;
        const x = getX(i);
        if (val !== null && val !== undefined) {
          const y = getY(val);
          if (!inSegment) {
            ctx.beginPath();
            ctx.moveTo(x, y);
            inSegment = true;
          } else {
            ctx.lineTo(x, y);
          }
          ctx.fillStyle = isDark ? '#4DBCEB' : '#3A91B8';
          ctx.fillRect(x - 3, y - 3, 6, 6);
        } else {
          if (inSegment) {
            ctx.stroke();
            inSegment = false;
          }
        }
      }
      if (inSegment) ctx.stroke();
      ctx.restore();
    }

    // 5. Plot Series 2: Peer Median VWC (Indigo - Solid Line)
    if (showPeer) {
      ctx.save();
      ctx.strokeStyle = isDark ? '#6E91DA' : '#405B8C';
      ctx.lineWidth = 2;
      ctx.beginPath();
      nodeRecords.forEach((rec, idx) => {
        const x = getX(idx);
        const y = getY(rec.peer_median_vwc);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.restore();
    }

    // 6. Plot Series 3: Raw Initial Moisture (Terracotta - Solid Line)
    if (showRaw) {
      ctx.save();
      ctx.strokeStyle = isDark ? '#E57D54' : '#B65F3A';
      ctx.fillStyle = isDark ? '#E57D54' : '#B65F3A';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      nodeRecords.forEach((rec, idx) => {
        const x = getX(idx);
        const y = getY(rec.initial_moisture_vwc);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      if (nodeRecords.length <= 20) {
        nodeRecords.forEach((rec, idx) => {
          ctx.beginPath();
          ctx.arc(getX(idx), getY(rec.initial_moisture_vwc), 3.5, 0, Math.PI * 2);
          ctx.fill();
        });
      }
      ctx.restore();
    }

    // 7. Plot Series 4: Corrected Moisture Estimate (Leaf Green - Bold Line)
    if (showCorrected) {
      ctx.save();
      ctx.strokeStyle = isDark ? '#45BA82' : '#2F6B4F';
      ctx.fillStyle = isDark ? '#45BA82' : '#2F6B4F';
      ctx.lineWidth = 3;
      ctx.beginPath();
      nodeRecords.forEach((rec, idx) => {
        const x = getX(idx);
        const y = getY(rec.corrected_moisture_vwc);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      if (nodeRecords.length <= 20) {
        nodeRecords.forEach((rec, idx) => {
          ctx.beginPath();
          ctx.arc(getX(idx), getY(rec.corrected_moisture_vwc), 4, 0, Math.PI * 2);
          ctx.fill();
        });
      }
      ctx.restore();
    }

    // 8. Plot Series 5: Gravimetric Lab Ground Truth
    if (showGravimetric) {
      ctx.save();
      nodeRecords.forEach((rec, idx) => {
        if (rec.gravimetric_moisture !== null && rec.gravimetric_moisture !== undefined) {
          const x = getX(idx);
          const y = getY(rec.gravimetric_moisture);

          ctx.beginPath();
          ctx.arc(x, y, 5, 0, Math.PI * 2);
          ctx.fillStyle = isDark ? '#FFF' : '#1F3445';
          ctx.fill();
          ctx.strokeStyle = isDark ? '#182029' : '#FFFDF8';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          const yErrTop = getY(rec.gravimetric_moisture + 0.005);
          const yErrBot = getY(rec.gravimetric_moisture - 0.005);
          ctx.beginPath();
          ctx.strokeStyle = isDark ? '#FFF' : '#1F3445';
          ctx.lineWidth = 1;
          ctx.moveTo(x, yErrTop);
          ctx.lineTo(x, yErrBot);
          ctx.moveTo(x - 3, yErrTop);
          ctx.lineTo(x + 3, yErrTop);
          ctx.moveTo(x - 3, yErrBot);
          ctx.lineTo(x + 3, yErrBot);
          ctx.stroke();
        }
      });
      ctx.restore();
    }

    // 9. Draw Hover Cursor & Vertical Scrub Line
    if (hoverIndex !== null && hoverIndex >= 0 && hoverIndex < nodeRecords.length) {
      const x = getX(hoverIndex);
      ctx.save();
      ctx.strokeStyle = isDark ? 'rgba(235, 242, 248, 0.6)' : 'rgba(31, 52, 69, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(x, padTop);
      ctx.lineTo(x, padTop + chartH);
      ctx.stroke();
      ctx.restore();
    }

  }, [nodeRecords, showRaw, showPeer, showSmap, showCorrected, showGravimetric, hoverIndex]);

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || nodeRecords.length === 0) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;

    const padLeft = 60;
    const padRight = 30;
    const chartW = rect.width - padLeft - padRight;

    if (x >= padLeft && x <= rect.width - padRight) {
      const ratio = (x - padLeft) / chartW;
      const index = Math.round(ratio * (nodeRecords.length - 1));
      const clampedIndex = Math.max(0, Math.min(nodeRecords.length - 1, index));
      setHoverIndex(clampedIndex);
      setMousePos({ x: e.clientX, y: e.clientY });
    } else {
      setHoverIndex(null);
      setMousePos(null);
    }
  };

  const handleMouseLeave = () => {
    setHoverIndex(null);
    setMousePos(null);
  };

  const activeRecord = hoverIndex !== null && nodeRecords[hoverIndex] ? nodeRecords[hoverIndex] : null;

  return (
    <div className="card" ref={containerRef} style={{
      background: 'var(--bg-card)',
      border: '1px solid var(--border-sand-gray)',
      borderRadius: '20px',
      padding: '1.5rem 1.75rem',
      boxShadow: 'var(--shadow-sm)',
      position: 'relative',
    }}>
      {/* Header & Series Toggles */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
        <div>
          <h3 style={{ fontSize: '1.2rem', fontWeight: 800, fontFamily: 'var(--font-heading)', color: 'var(--navy-dark)', margin: 0 }}>
            Soil Moisture Time-Series: Multi-Source Comparison & Drift Correction
          </h3>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.25rem', margin: 0 }}>
            Target: <strong>{targetNodeId.toUpperCase()}</strong> • {nodeRecords.length} samples plotted • Values in Volumetric Water Content (m³/m³)
          </p>
        </div>

        {/* Legend / Toggle Buttons */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', fontSize: '0.76rem', fontFamily: 'var(--font-heading)' }}>
          <button
            onClick={() => setShowRaw(!showRaw)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
              padding: '4px 8px',
              borderRadius: '4px',
              border: '1px solid var(--terracotta-raw)',
              background: showRaw ? 'var(--terracotta-raw)' : 'transparent',
              color: showRaw ? '#fff' : 'var(--terracotta-raw)',
              cursor: 'pointer',
              fontWeight: 600,
            }}
          >
            <span style={{ width: '8px', height: '8px', background: showRaw ? '#fff' : 'var(--terracotta-raw)', borderRadius: '50%' }} />
            Raw Sensor (Terracotta)
          </button>

          <button
            onClick={() => setShowPeer(!showPeer)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
              padding: '4px 8px',
              borderRadius: '4px',
              border: '1px solid var(--indigo-peer)',
              background: showPeer ? 'var(--indigo-peer)' : 'transparent',
              color: showPeer ? '#fff' : 'var(--indigo-peer)',
              cursor: 'pointer',
              fontWeight: 600,
            }}
          >
            <span style={{ width: '8px', height: '8px', background: showPeer ? '#fff' : 'var(--indigo-peer)', borderRadius: '50%' }} />
            Peer Median (Indigo)
          </button>

          <button
            onClick={() => setShowSmap(!showSmap)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
              padding: '4px 8px',
              borderRadius: '4px',
              border: '1px solid var(--sky-blue-smap)',
              background: showSmap ? 'var(--sky-blue-smap)' : 'transparent',
              color: showSmap ? '#fff' : 'var(--sky-blue-smap)',
              cursor: 'pointer',
              fontWeight: 600,
            }}
          >
            <span style={{ width: '8px', height: '8px', background: showSmap ? '#fff' : 'var(--sky-blue-smap)', borderRadius: '1px' }} />
            NASA SMAP 9km (Sky Blue)
          </button>

          <button
            onClick={() => setShowCorrected(!showCorrected)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
              padding: '4px 8px',
              borderRadius: '4px',
              border: '1px solid var(--leaf-green-calibrated)',
              background: showCorrected ? 'var(--leaf-green-calibrated)' : 'transparent',
              color: showCorrected ? '#fff' : 'var(--leaf-green-calibrated)',
              cursor: 'pointer',
              fontWeight: 700,
            }}
          >
            <span style={{ width: '8px', height: '8px', background: showCorrected ? '#fff' : 'var(--leaf-green-calibrated)', borderRadius: '50%' }} />
            Calibrated VWC (Green)
          </button>

          <button
            onClick={() => setShowGravimetric(!showGravimetric)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
              padding: '4px 8px',
              borderRadius: '8px',
              border: '1px solid var(--border-sand-dark)',
              background: showGravimetric ? 'var(--bg-accent-light)' : 'transparent',
              color: showGravimetric ? 'var(--navy-dark)' : 'var(--text-secondary)',
              cursor: 'pointer',
              fontWeight: 600,
            }}
          >
            <span style={{ width: '8px', height: '8px', background: showGravimetric ? 'var(--leaf-green-calibrated)' : 'var(--text-muted)', borderRadius: '50%' }} />
            Gravimetric Truth (Dots)
          </button>
        </div>
      </div>

      {/* Canvas Area */}
      <div style={{ width: '100%', height: '340px', position: 'relative' }}>
        <canvas
          ref={canvasRef}
          style={{ width: '100%', height: '100%', display: 'block', cursor: 'crosshair' }}
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
        />
      </div>

      {/* Synchronized Precision Floating Tooltip */}
      {activeRecord && mousePos && (
        <div style={{
          position: 'fixed',
          left: Math.min(window.innerWidth - 300, mousePos.x + 15),
          top: Math.max(20, mousePos.y - 120),
          background: 'rgba(24, 32, 41, 0.95)',
          color: '#FFFDF8',
          padding: '0.75rem 1rem',
          borderRadius: '8px',
          boxShadow: 'var(--shadow-lg)',
          fontSize: '0.75rem',
          pointerEvents: 'none',
          zIndex: 9999,
          minWidth: '240px',
          backdropFilter: 'blur(4px)',
          border: '1px solid rgba(255,255,255,0.2)',
        }}>
          <div style={{ borderBottom: '1px solid rgba(255,255,255,0.2)', paddingBottom: '4px', marginBottom: '6px', display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ fontWeight: 700, color: '#A2DEFA' }}>
              {activeRecord.node_id.toUpperCase()} Frame
            </span>
            <span style={{ fontFamily: 'var(--font-mono)', color: '#C2D1DE' }}>
              {activeRecord.timestamp_utc.replace('T', ' ').replace('Z', ' UTC')}
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '4px', fontFamily: 'var(--font-mono)' }}>
            <span style={{ color: '#F7A785' }}>● Raw Reading:</span>
            <strong>{activeRecord.initial_moisture_vwc.toFixed(3)} m³/m³</strong>

            <span style={{ color: '#97BAF5' }}>● Peer Median:</span>
            <strong>{activeRecord.peer_median_vwc.toFixed(3)} m³/m³</strong>

            <span style={{ color: '#A2DEFA' }}>◆ NASA SMAP 9km:</span>
            <strong>{activeRecord.smap_surface_vwc !== null ? `${activeRecord.smap_surface_vwc.toFixed(3)} m³/m³` : 'Gap / Missing'}</strong>

            <span style={{ color: '#8CE0A8' }}>● Calibrated Output:</span>
            <strong style={{ color: '#8CE0A8' }}>{activeRecord.corrected_moisture_vwc.toFixed(3)} m³/m³</strong>

            {activeRecord.gravimetric_moisture !== null && (
              <>
                <span style={{ color: '#FFF' }}>● Gravimetric Truth:</span>
                <strong style={{ color: '#FFF' }}>{activeRecord.gravimetric_moisture.toFixed(3)} m³/m³</strong>
              </>
            )}

            <div style={{ gridColumn: 'span 2', borderTop: '1px dashed rgba(255,255,255,0.2)', marginTop: '4px', paddingTop: '4px', display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: '#C2D1DE' }}>Drift Score / Confidence:</span>
              <span style={{ color: activeRecord.drift_score > 0.4 ? '#FAD87F' : '#8CE0A8' }}>
                {activeRecord.drift_score.toFixed(2)} | {(activeRecord.confidence_score * 100).toFixed(0)}%
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Explanatory Scientific Caption */}
      <div style={{
        marginTop: '1rem',
        padding: '0.65rem 1rem',
        background: 'var(--bg-card-subtle)',
        border: '1px solid var(--border-sand-gray)',
        borderRadius: '10px',
        fontSize: '0.74rem',
        color: 'var(--text-secondary)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '0.6rem',
      }}>
        <span>
          <strong>Scientific Note:</strong> NASA SMAP (Sky Blue) is regional assimilated data (~9 km pixel grid). Discrepancies between SMAP and plot probes are expected; SMAP serves as bound verification during precipitation events.
        </span>
        <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
          Ground truth: Gravimetric Lab Oven (105°C 24h)
        </span>
      </div>
    </div>
  );
};
