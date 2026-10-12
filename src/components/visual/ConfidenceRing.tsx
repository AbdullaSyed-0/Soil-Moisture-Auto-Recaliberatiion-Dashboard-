import React from 'react';

interface ConfidenceRingProps {
  score: number; // 0.0 to 1.0 or 0 to 100
  manualReviewFlag?: boolean;
  size?: number;
  showLabel?: boolean;
}

export const ConfidenceRing: React.FC<ConfidenceRingProps> = ({
  score,
  manualReviewFlag = false,
  size = 54,
  showLabel = true,
}) => {
  // Normalize score to 0..100
  const pct = Math.round(score <= 1.0 ? score * 100 : score);
  
  let color = 'var(--leaf-green-calibrated)';
  let label = 'High Confidence';
  let badgeClass = 'badge-normal';

  if (manualReviewFlag || pct < 72) {
    color = 'var(--earth-red-alert)';
    label = 'Manual Review Req.';
    badgeClass = 'badge-danger';
  } else if (pct < 85) {
    color = 'var(--mustard-amber-drift)';
    label = 'Medium Confidence';
    badgeClass = 'badge-warning';
  }

  const strokeWidth = 5;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (pct / 100) * circumference;

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
      <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
        <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
          {/* Background circle */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke="var(--bg-card-subtle)"
            strokeWidth={strokeWidth}
            fill="transparent"
          />
          {/* Progress circle */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={color}
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            fill="transparent"
            style={{ transition: 'stroke-dashoffset 0.4s ease, stroke 0.3s ease' }}
          />
        </svg>
        <div style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontFamily: 'var(--font-mono)',
          fontSize: size < 50 ? '0.7rem' : '0.8rem',
          fontWeight: 700,
          color: 'var(--navy-dark)'
        }}>
          {pct}%
        </div>
      </div>
      {showLabel && (
        <div>
          <span className={`badge ${badgeClass}`} style={{ fontSize: '0.7rem', padding: '0.15rem 0.45rem' }}>
            {label}
          </span>
          <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: '2px', fontFamily: 'var(--font-mono)' }}>
            Uncertainty: ±{(100 - pct) * 0.1} %
          </div>
        </div>
      )}
    </div>
  );
};
