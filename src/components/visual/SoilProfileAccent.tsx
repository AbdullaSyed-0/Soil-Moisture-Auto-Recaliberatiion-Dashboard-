import React from 'react';

interface SoilProfileAccentProps {
  depthCm: number;
  soilLayer: 'topsoil' | 'rootzone' | 'deep';
  className?: string;
}

export const SoilProfileAccent: React.FC<SoilProfileAccentProps> = ({ depthCm, soilLayer, className = '' }) => {
  return (
    <div className={`soil-accent-wrapper ${className}`} style={{ width: '100%' }}>
      <div className="soil-accent-strip">
        <div 
          className="layer-topsoil" 
          title="Topsoil layer (0-15cm): Rapid evapotranspiration"
          style={{ opacity: soilLayer === 'topsoil' ? 1 : 0.4 }} 
        />
        <div 
          className="layer-rootzone" 
          title="Root-zone layer (15-40cm): Crop root water uptake"
          style={{ opacity: soilLayer === 'rootzone' ? 1 : 0.4 }} 
        />
        <div 
          className="layer-deep" 
          title="Deep soil layer (40cm+): Sub-surface percolation"
          style={{ opacity: soilLayer === 'deep' ? 1 : 0.4 }} 
        />
      </div>
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        fontSize: '0.65rem',
        color: 'var(--text-muted)',
        fontFamily: 'var(--font-mono)',
        marginTop: '2px',
        padding: '0 2px'
      }}>
        <span>Depth: {depthCm} cm</span>
        <span style={{ textTransform: 'capitalize' }}>{soilLayer} Layer</span>
      </div>
    </div>
  );
};
