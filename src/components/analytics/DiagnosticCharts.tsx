import React, { useEffect, useRef } from 'react';
import type { CanonicalTelemetry } from '../../types/telemetry';

interface DiagnosticChartsProps {
  data: CanonicalTelemetry[];
  targetNodeId: string;
}

export const DiagnosticCharts: React.FC<DiagnosticChartsProps> = ({ data, targetNodeId }) => {
  const driftCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const weatherCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const nodeRecords = data.filter(r => r.node_id === targetNodeId);

  // 1. Render Drift Score & Confidence Chart
  useEffect(() => {
    const canvas = driftCanvasRef.current;
    if (!canvas || nodeRecords.length === 0) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const width = rect.width;
    const height = rect.height;
    const padL = 45, padR = 20, padT = 20, padB = 30;
    const cW = width - padL - padR;
    const cH = height - padT - padB;

    const computed = getComputedStyle(canvas);
    const gridColor = computed.getPropertyValue('--border-sand-gray').trim() || '#DDD5C8';
    const textColor = computed.getPropertyValue('--text-secondary').trim() || '#586E80';
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';

    ctx.clearRect(0, 0, width, height);

    // Y Axis (0.0 to 1.0)
    ctx.strokeStyle = gridColor;
    ctx.fillStyle = textColor;
    ctx.font = '10px "IBM Plex Mono", monospace';
    ctx.textAlign = 'right';

    for (let i = 0; i <= 4; i++) {
      const val = i * 0.25;
      const y = padT + cH - (i / 4) * cH;
      ctx.beginPath();
      ctx.setLineDash(i === 0 ? [] : [2, 2]);
      ctx.moveTo(padL, y);
      ctx.lineTo(width - padR, y);
      ctx.stroke();
      ctx.fillText(val.toFixed(2), padL - 6, y + 3);
    }
    ctx.setLineDash([]);

    const getX = (idx: number) => padL + (idx / Math.max(1, nodeRecords.length - 1)) * cW;
    const getY = (val: number) => padT + cH - Math.max(0, Math.min(1, val)) * cH;

    // Draw Drift Score (Mustard Amber)
    ctx.strokeStyle = isDark ? '#F5B838' : '#D99A18';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    nodeRecords.forEach((rec, idx) => {
      const x = getX(idx);
      const y = getY(rec.drift_score);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Draw Confidence Score (Leaf Green)
    ctx.strokeStyle = isDark ? '#45BA82' : '#2F6B4F';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    nodeRecords.forEach((rec, idx) => {
      const x = getX(idx);
      const y = getY(rec.confidence_score);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Draw 70% Confidence Threshold Alert Line
    const y70 = getY(0.70);
    ctx.strokeStyle = isDark ? '#F05B5B' : '#B33A3A';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(padL, y70);
    ctx.lineTo(width - padR, y70);
    ctx.stroke();
    ctx.fillStyle = isDark ? '#F05B5B' : '#B33A3A';
    ctx.textAlign = 'left';
    ctx.fillText('Manual Review Threshold (70%)', padL + 6, y70 - 4);
    ctx.setLineDash([]);

  }, [nodeRecords]);

  // 2. Render Meteorological Context & Precipitation Chart (NASA POWER)
  useEffect(() => {
    const canvas = weatherCanvasRef.current;
    if (!canvas || nodeRecords.length === 0) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const width = rect.width;
    const height = rect.height;
    const padL = 45, padR = 45, padT = 20, padB = 30;
    const cW = width - padL - padR;
    const cH = height - padT - padB;

    const computed = getComputedStyle(canvas);
    const gridColor = computed.getPropertyValue('--border-sand-gray').trim() || '#DDD5C8';
    const textColor = computed.getPropertyValue('--text-secondary').trim() || '#586E80';
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';

    ctx.clearRect(0, 0, width, height);

    // Temperature Axis Left: 15 to 40 °C
    const minTemp = 15, maxTemp = 40;
    const getYTemp = (temp: number) => padT + cH - ((temp - minTemp) / (maxTemp - minTemp)) * cH;

    // Precipitation Axis Right: 0 to 5 mm
    const maxPrecip = 5;
    const getYPrecip = (precip: number) => padT + cH - (precip / maxPrecip) * cH;

    const getX = (idx: number) => padL + (idx / Math.max(1, nodeRecords.length - 1)) * cW;

    // Draw Grid
    ctx.strokeStyle = gridColor;
    ctx.fillStyle = textColor;
    ctx.font = '10px "IBM Plex Mono", monospace';
    ctx.textAlign = 'right';

    for (let i = 0; i <= 4; i++) {
      const tempVal = minTemp + (i / 4) * (maxTemp - minTemp);
      const y = getYTemp(tempVal);
      ctx.beginPath();
      ctx.setLineDash(i === 0 ? [] : [2, 2]);
      ctx.moveTo(padL, y);
      ctx.lineTo(width - padR, y);
      ctx.stroke();

      ctx.fillText(`${tempVal.toFixed(0)}°C`, padL - 6, y + 3);

      // Right axis (precip mm)
      const precipVal = (i / 4) * maxPrecip;
      ctx.textAlign = 'left';
      ctx.fillStyle = isDark ? '#4DBCEB' : '#3A91B8';
      ctx.fillText(`${precipVal.toFixed(1)}mm`, width - padR + 6, y + 3);
      ctx.fillStyle = textColor;
      ctx.textAlign = 'right';
    }
    ctx.setLineDash([]);

    // Draw Precipitation Bars (Blue)
    const barW = Math.max(2, cW / nodeRecords.length - 1);
    ctx.fillStyle = isDark ? 'rgba(77, 188, 235, 0.7)' : 'rgba(58, 145, 184, 0.7)';
    nodeRecords.forEach((rec, idx) => {
      if (rec.precipitation_mm > 0) {
        const x = getX(idx) - barW / 2;
        const y = getYPrecip(rec.precipitation_mm);
        const barH = padT + cH - y;
        ctx.fillRect(x, y, barW, barH);
      }
    });

    // Draw Air Temperature Line (Orange)
    ctx.strokeStyle = isDark ? '#E57D54' : '#B65F3A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    nodeRecords.forEach((rec, idx) => {
      const x = getX(idx);
      const y = getYTemp(rec.air_temperature_c);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

  }, [nodeRecords]);

  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))',
      gap: '1.25rem',
      marginTop: '1.25rem',
    }}>
      {/* Drift vs Confidence Chart */}
      <div className="card" style={{
        background: 'var(--bg-card)',
        border: '1px solid var(--border-sand-gray)',
        borderRadius: '20px',
        padding: '1.5rem',
        boxShadow: 'var(--shadow-sm)',
        display: 'flex',
        flexDirection: 'column'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div>
            <h4 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.05rem', fontWeight: 800, color: 'var(--navy-dark)', margin: 0 }}>
              Drift Diagnostic Score vs Confidence Index
            </h4>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', margin: '4px 0 0 0' }}>
              Normalized indices (0.0 to 1.0) • Injected drift lowers confidence
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.6rem', fontSize: '0.75rem', alignItems: 'center' }}>
            <span style={{ color: 'var(--mustard-amber-drift)', fontWeight: 700, background: 'var(--bg-card-subtle)', padding: '3px 8px', borderRadius: '6px' }}>● Drift Score</span>
            <span style={{ color: 'var(--leaf-green-calibrated)', fontWeight: 700, background: 'var(--bg-card-subtle)', padding: '3px 8px', borderRadius: '6px' }}>● Confidence</span>
          </div>
        </div>

        <div style={{ width: '100%', height: '180px' }}>
          <canvas ref={driftCanvasRef} style={{ width: '100%', height: '100%', display: 'block' }} />
        </div>
      </div>

      {/* NASA POWER Meteorological Context */}
      <div className="card" style={{
        background: 'var(--bg-card)',
        border: '1px solid var(--border-sand-gray)',
        borderRadius: '20px',
        padding: '1.5rem',
        boxShadow: 'var(--shadow-sm)',
        display: 'flex',
        flexDirection: 'column'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div>
            <h4 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.05rem', fontWeight: 800, color: 'var(--navy-dark)', margin: 0 }}>
              Meteorological Context (NASA POWER API)
            </h4>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', margin: '4px 0 0 0' }}>
              Surface Temp (°C) & Rainfall (mm) to cross-verify physical soil wetting
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.6rem', fontSize: '0.75rem', alignItems: 'center' }}>
            <span style={{ color: 'var(--terracotta-raw)', fontWeight: 700, background: 'var(--bg-card-subtle)', padding: '3px 8px', borderRadius: '6px' }}>― Temp (°C)</span>
            <span style={{ color: 'var(--sky-blue-smap)', fontWeight: 700, background: 'var(--bg-card-subtle)', padding: '3px 8px', borderRadius: '6px' }}>■ Rain (mm)</span>
          </div>
        </div>

        <div style={{ width: '100%', height: '180px' }}>
          <canvas ref={weatherCanvasRef} style={{ width: '100%', height: '100%', display: 'block' }} />
        </div>
      </div>
    </div>
  );
};
