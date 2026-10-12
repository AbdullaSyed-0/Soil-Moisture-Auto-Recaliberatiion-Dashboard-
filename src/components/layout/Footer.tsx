import React from 'react';
import { AlertCircle, ShieldCheck, ArrowRight, Layers } from 'lucide-react';
import type { NavPage } from './Header';

interface FooterProps {
  onNavigate?: (page: NavPage) => void;
  activePage?: NavPage;
  theme?: 'light' | 'dark';
}

export const Footer: React.FC<FooterProps> = ({ 
  onNavigate = () => {}, 
  activePage = 'home',
  theme = 'light' 
}) => {
  const isDark = theme === 'dark';

  const navLinks: { id: NavPage; label: string }[] = [
    { id: 'home', label: 'Home' },
    { id: 'nodes', label: 'Nodes' },
    { id: 'simulations', label: 'Simulations' },
    { id: 'analysis', label: 'Analysis' },
    { id: 'visuals', label: 'Visuals' },
  ];

  return (
    <footer style={{
      // High-contrast footer background separating it distinctly from the body
      background: isDark ? '#0A0F15' : '#182633',
      color: isDark ? '#C4D4E3' : '#E2EAF2',
      borderTop: isDark ? '1px solid #223243' : '1px solid #2D4155',
      padding: '3.5rem 3.5rem 2rem',
      marginTop: '5rem',
      fontSize: '0.84rem',
      boxShadow: '0 -10px 30px rgba(0,0,0,0.1)',
    }}>
      <div style={{
        maxWidth: '1400px',
        margin: '0 auto',
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
        gap: '3rem',
        marginBottom: '3rem',
      }}>
        {/* Platform Context & Branding */}
        <div>
          <div 
            onClick={() => onNavigate('home')}
            style={{ 
              display: 'flex', 
              alignItems: 'center', 
              gap: '0.65rem', 
              marginBottom: '1rem', 
              cursor: 'pointer' 
            }}
          >
            <div style={{
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              background: 'linear-gradient(135deg, #45BA82 0%, #1F3445 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#FFFDF8',
              boxShadow: '0 2px 8px rgba(69, 186, 130, 0.4)',
            }}>
              <Layers size={18} />
            </div>
            <span style={{ fontSize: '1.3rem', fontWeight: 800, fontFamily: 'var(--font-heading)', color: '#FFFFFF' }}>
              SoilSync
            </span>
          </div>
          <p style={{ lineHeight: 1.6, fontSize: '0.8rem', color: isDark ? '#8EA4B8' : '#B0C2D4' }}>
            Autonomous multi-source telemetry and soil-to-sensor drift self-calibration platform maintaining high-precision volumetric water content data across agricultural deployments.
          </p>
        </div>

        {/* Quick Navigation Links */}
        <div>
          <h4 style={{ 
            fontSize: '0.92rem', 
            fontWeight: 700,
            color: '#FFFFFF', 
            marginBottom: '1rem', 
            fontFamily: 'var(--font-heading)',
            letterSpacing: '-0.01em'
          }}>
            Platform Navigation
          </h4>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            {navLinks.map((link) => (
              <li key={link.id}>
                <button
                  onClick={() => {
                    onNavigate(link.id);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    cursor: 'pointer',
                    color: activePage === link.id ? '#45BA82' : (isDark ? '#9EB2C5' : '#C2D3E5'),
                    fontWeight: activePage === link.id ? 700 : 500,
                    fontSize: '0.84rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    transition: 'all 0.18s ease',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.color = '#FFFFFF';
                    e.currentTarget.style.transform = 'translateX(4px)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.color = activePage === link.id ? '#45BA82' : (isDark ? '#9EB2C5' : '#C2D3E5');
                    e.currentTarget.style.transform = 'translateX(0)';
                  }}
                >
                  <ArrowRight size={13} opacity={0.7} />
                  <span>{link.label}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>

        {/* SDG Alignment Badges */}
        <div>
          <h4 style={{ fontSize: '0.92rem', fontWeight: 700, color: '#FFFFFF', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.45rem', fontFamily: 'var(--font-heading)' }}>
            <ShieldCheck size={17} color="#45BA82" />
            UN SDG Alignment
          </h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            <div style={{
              background: 'rgba(69, 186, 130, 0.12)',
              border: '1px solid rgba(69, 186, 130, 0.3)',
              color: '#45BA82',
              padding: '5px 10px',
              borderRadius: '8px',
              fontSize: '0.74rem',
              fontWeight: 600,
            }}>
              SDG 2: Zero Hunger (Food Security & Precision Irrigation)
            </div>
            <div style={{
              background: 'rgba(110, 145, 218, 0.12)',
              border: '1px solid rgba(110, 145, 218, 0.3)',
              color: '#89ABEE',
              padding: '5px 10px',
              borderRadius: '8px',
              fontSize: '0.74rem',
              fontWeight: 600,
            }}>
              SDG 9: Industry & Innovation (Accessible AgTech Sensing)
            </div>
            <div style={{
              background: 'rgba(77, 188, 235, 0.12)',
              border: '1px solid rgba(77, 188, 235, 0.3)',
              color: '#5CC6F2',
              padding: '5px 10px',
              borderRadius: '8px',
              fontSize: '0.74rem',
              fontWeight: 600,
            }}>
              SDG 13: Climate Action (Freshwater Reservoir Conservation)
            </div>
          </div>
        </div>

        {/* Scientific Scope & Limitations */}
        <div>
          <h4 style={{ fontSize: '0.92rem', fontWeight: 700, color: '#FFFFFF', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.45rem', fontFamily: 'var(--font-heading)' }}>
            <AlertCircle size={17} color="#E57D54" />
            Scientific Scope
          </h4>
          <p style={{ lineHeight: 1.55, fontSize: '0.76rem', color: isDark ? '#7E93A6' : '#9EAFBF' }}>
            NASA SMAP (~9 km resolution) serves as a broad-area reference, not plot-level ground truth. Calibration refers strictly to mathematical ADC conversion and peer hysteresis correction. Prototype truth verified against laboratory gravimetric oven drying.
          </p>
        </div>
      </div>

      <div style={{
        textAlign: 'center',
        borderTop: isDark ? '1px solid #1E2B38' : '1px solid #283C4F',
        paddingTop: '1.5rem',
        fontSize: '0.76rem',
        color: isDark ? '#6C8194' : '#8A9DAE',
      }}>
        © 2026 SoilSync • Self-Calibrating Mesh Network Platform • Built with React + TypeScript
      </div>
    </footer>
  );
};
