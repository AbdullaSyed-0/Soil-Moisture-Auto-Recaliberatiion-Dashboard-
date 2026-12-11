import React, { useEffect, useId, useRef, useState } from 'react';

export interface ChartSeries {
  key: string;
  label: string;
  color: string;
  values: (number | null)[];
  /** Reference lines are dashed, so series never rely on colour alone. */
  dashed?: boolean;
}

interface LineChartProps {
  title: string;
  x: number[];
  series: ChartSeries[];
  formatX: (value: number) => string;
  unit?: string;
  digits?: number;
  height?: number;
  /** Index of a playhead. Points after it are hidden. */
  cursor?: number;
  onSeek?: (index: number) => void;
  /** Vertical marker, such as the start of a fault. */
  marker?: { index: number; label: string };
  /** Horizontal limit line. */
  limit?: { value: number; label: string };
}

const MARGIN = { top: 26, right: 16, bottom: 30, left: 50 };

/** Round axis steps: 1, 2 or 5 times a power of ten. */
function niceTicks(min: number, max: number, count: number): number[] {
  const rough = (max - min) / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= rough) ?? rough;
  const ticks: number[] = [];
  for (let tick = Math.ceil(min / step) * step; tick <= max + step * 1e-6; tick += step) ticks.push(tick);
  return ticks;
}

export const LineChart: React.FC<LineChartProps> = ({
  title,
  x,
  series,
  formatX,
  unit = 'm³/m³',
  digits = 3,
  height = 300,
  cursor,
  onSeek,
  marker,
  limit,
}) => {
  const plotRef = useRef<HTMLDivElement>(null);
  const clipId = useId();
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);

  useEffect(() => {
    const element = plotRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, [showTable]);

  const numbers = series.flatMap((s) => s.values).filter((v): v is number => v !== null);
  if (limit) numbers.push(limit.value);
  const hasData = x.length >= 2 && numbers.length >= 2;

  const low = Math.min(...numbers);
  const high = Math.max(...numbers);
  const pad = Math.max((high - low) * 0.12, 0.004);
  const yMin = low - pad;
  const yMax = high + pad;
  const innerWidth = Math.max(width - MARGIN.left - MARGIN.right, 1);
  const innerHeight = height - MARGIN.top - MARGIN.bottom;
  const toX = (index: number) => MARGIN.left + (index / Math.max(x.length - 1, 1)) * innerWidth;
  const toY = (value: number) => MARGIN.top + (1 - (value - yMin) / (yMax - yMin)) * innerHeight;

  const path = (values: (number | null)[]) => {
    let d = '';
    let pen = false;
    values.forEach((value, i) => {
      if (value === null) {
        pen = false;
        return;
      }
      d += `${pen ? 'L' : 'M'}${toX(i).toFixed(1)},${toY(value).toFixed(1)}`;
      pen = true;
    });
    return d;
  };

  const indexAt = (event: React.PointerEvent) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - rect.left - MARGIN.left) / innerWidth;
    return Math.round(Math.min(Math.max(ratio, 0), 1) * (x.length - 1));
  };

  const lastVisible = cursor ?? x.length - 1;
  const focus = hover !== null ? Math.min(hover, lastVisible) : (cursor ?? null);
  const xTickCount = Math.max(2, Math.min(7, Math.floor(innerWidth / 100)));

  return (
    <figure className="chart">
      <figcaption>
        <h3>{title}</h3>
        <ul className="chart__legend">
          {series.map((s) => (
            <li key={s.key}>
              <svg width="20" height="8" aria-hidden="true">
                <line x1="0" x2="20" y1="4" y2="4" stroke={s.color} strokeWidth="2.5" strokeDasharray={s.dashed ? '4 3' : undefined} />
              </svg>
              {s.label}
            </li>
          ))}
        </ul>
        <button type="button" className="chart__toggle" onClick={() => setShowTable(!showTable)} disabled={!hasData}>
          {showTable ? 'Show chart' : 'Show table'}
        </button>
      </figcaption>

      {showTable ? (
        <div className="table-scroll" style={{ height }} tabIndex={0} role="region" aria-label={`${title} table`}>
          <table>
            <thead>
              <tr>
                <th scope="col">Time</th>
                {series.map((s) => <th key={s.key} scope="col">{s.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {x.slice(0, lastVisible + 1).map((value, i) => (
                <tr key={value}>
                  <td>{formatX(value)}</td>
                  {series.map((s) => <td key={s.key}>{s.values[i]?.toFixed(digits) ?? '–'}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div ref={plotRef} className="chart__plot" style={{ height }}>
          {!hasData && <p className="empty">The chart starts once there are two readings.</p>}
          {hasData && width > 0 && (
            <svg
              width={width}
              height={height}
              role="img"
              aria-label={`${title}. Use Show table for the values.`}
              data-seekable={onSeek ? true : undefined}
              onPointerMove={(event) => {
                const index = indexAt(event);
                setHover(index);
                if (onSeek && event.buttons === 1) onSeek(index);
              }}
              onPointerDown={(event) => onSeek?.(indexAt(event))}
              onPointerLeave={() => setHover(null)}
            >
              {niceTicks(yMin, yMax, 4).map((tick) => (
                <g key={tick}>
                  <line className="chart__grid" x1={MARGIN.left} x2={width - MARGIN.right} y1={toY(tick)} y2={toY(tick)} />
                  <text className="chart__tick" x={MARGIN.left - 10} y={toY(tick) + 4} textAnchor="end">{tick.toFixed(2)}</text>
                </g>
              ))}
              <text className="chart__tick" x={MARGIN.left - 10} y={13} textAnchor="end">{unit}</text>
              {Array.from({ length: xTickCount }, (_, i) => {
                const index = Math.round((i / (xTickCount - 1)) * (x.length - 1));
                return (
                  <text
                    key={i}
                    className="chart__tick"
                    x={toX(index)}
                    y={height - 8}
                    textAnchor={i === 0 ? 'start' : i === xTickCount - 1 ? 'end' : 'middle'}
                  >
                    {formatX(x[index])}
                  </text>
                );
              })}

              {limit && (
                <g className="chart__limit">
                  <line x1={MARGIN.left} x2={width - MARGIN.right} y1={toY(limit.value)} y2={toY(limit.value)} />
                  <text x={MARGIN.left + 4} y={toY(limit.value) - 6}>{limit.label}</text>
                </g>
              )}
              {marker && (
                <g className="chart__marker">
                  <line x1={toX(marker.index)} x2={toX(marker.index)} y1={MARGIN.top} y2={height - MARGIN.bottom} />
                  <text x={toX(marker.index) + 6} y={MARGIN.top - 8}>{marker.label}</text>
                </g>
              )}

              <clipPath id={clipId}>
                <rect x="0" y="0" width={toX(lastVisible) + 1} height={height} />
              </clipPath>
              <g clipPath={`url(#${clipId})`}>
                {series.map((s) => (
                  <path
                    key={s.key}
                    d={path(s.values)}
                    fill="none"
                    stroke={s.color}
                    strokeWidth="2"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    strokeDasharray={s.dashed ? '5 5' : undefined}
                  />
                ))}
              </g>

              {focus !== null && focus < x.length && (
                <g>
                  <line className="chart__crosshair" x1={toX(focus)} x2={toX(focus)} y1={MARGIN.top} y2={height - MARGIN.bottom} />
                  {series.map((s) => {
                    const value = s.values[focus];
                    if (value === null || value === undefined) return null;
                    return <circle key={s.key} cx={toX(focus)} cy={toY(value)} r="4.5" fill={s.color} stroke="var(--surface)" strokeWidth="2" />;
                  })}
                </g>
              )}
            </svg>
          )}
          {hasData && hover !== null && focus !== null && focus < x.length && (
            <div
              className="chart__tip"
              style={toX(focus) > width / 2 ? { right: width - toX(focus) + 14 } : { left: toX(focus) + 14 }}
            >
              <strong>{formatX(x[focus])}</strong>
              {series.map((s) => (
                <span key={s.key}>
                  <i style={{ background: s.color }} />
                  {s.label}
                  <b>{s.values[focus]?.toFixed(digits) ?? '–'}</b>
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </figure>
  );
};
