import React, { useState, useEffect, useRef } from 'react';
import { 
  Layers, 
  Moon, 
  Sun, 
  Bell, 
  CheckCheck, 
  AlertTriangle, 
  RefreshCw, 
  Satellite, 
  CheckCircle2, 
  Radio,
  Home,
  LineChart,
  Network,
  Cpu
} from 'lucide-react';

export type NavPage = 'home' | 'nodes' | 'simulations' | 'analysis' | 'visuals';

interface HeaderProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  activePage?: NavPage;
  onNavigate?: (page: NavPage) => void;
}

interface NotificationItem {
  id: string;
  title: string;
  description: string;
  time: string;
  type: 'drift' | 'calibration' | 'sync' | 'info';
  unread: boolean;
}

const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: '1',
    title: 'Drift Detected on Node 3',
    description: 'ADC drift rate exceeded 0.04% / hr baseline. Cross-node consensus alert triggered.',
    time: '2 mins ago',
    type: 'drift',
    unread: true,
  },
  {
    id: '2',
    title: 'Autonomous Calibration Applied',
    description: 'Drift compensation curve recalibrated Node-1 & Node-3 to 32.4% calibrated VWC.',
    time: '14 mins ago',
    type: 'calibration',
    unread: true,
  },
  {
    id: '3',
    title: 'NASA SMAP Data Synced',
    description: 'Satellite broad-area moisture baseline (0.31 cm³/cm³) aligned with mesh region.',
    time: '1 hour ago',
    type: 'sync',
    unread: false,
  },
  {
    id: '4',
    title: 'Mesh Telemetry Optimal',
    description: 'All 3 sensor nodes communicating at 868 MHz LoRa with 99.8% packet reliability.',
    time: '3 hours ago',
    type: 'info',
    unread: false,
  },
];

export const Header: React.FC<HeaderProps> = ({ 
  theme, 
  onToggleTheme, 
  activePage = 'home',
  onNavigate = () => {} 
}) => {
  const [isScrolled, setIsScrolled] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);
  const notifRef = useRef<HTMLDivElement>(null);

  // Detect scroll position to apply transparency on scroll
  useEffect(() => {
    const handleScroll = () => {
      if (window.scrollY > 15) {
        setIsScrolled(true);
      } else {
        setIsScrolled(false);
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Close notifications on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setShowNotifications(false);
      }
    };

    if (showNotifications) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showNotifications]);

  const unreadCount = notifications.filter(n => n.unread).length;

  const markAllAsRead = () => {
    setNotifications(prev => prev.map(n => ({ ...n, unread: false })));
  };

  const navItems: { id: NavPage; label: string; icon: React.ReactNode }[] = [
    { id: 'home', label: 'Home', icon: <Home size={17} /> },
    { id: 'nodes', label: 'Nodes', icon: <Radio size={17} /> },
    { id: 'simulations', label: 'Simulations', icon: <Cpu size={17} /> },
    { id: 'analysis', label: 'Analysis', icon: <LineChart size={17} /> },
    { id: 'visuals', label: 'Visuals', icon: <Network size={17} /> },
  ];

  return (
    <header 
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 1000,
        width: '100%',
        padding: isScrolled ? '0.85rem 3.5rem' : '1.25rem 4rem',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
        // Transparent on scrolling with blur, solid non-transparent when static at top
        background: isScrolled 
          ? (theme === 'dark' ? 'rgba(16, 22, 29, 0.78)' : 'rgba(255, 253, 248, 0.82)')
          : 'var(--bg-card)',
        backdropFilter: isScrolled ? 'blur(18px) saturate(180%)' : 'none',
        WebkitBackdropFilter: isScrolled ? 'blur(18px) saturate(180%)' : 'none',
        borderBottom: isScrolled 
          ? '1px solid rgba(199, 189, 174, 0.35)' 
          : '1px solid var(--border-sand-gray)',
        boxShadow: isScrolled ? '0 8px 30px rgba(0,0,0,0.06)' : 'none',
      }}
    >
      {/* Leftmost Part: Logo and Name ONLY (Acts as redirecting button to Home) */}
      <div 
        onClick={() => onNavigate('home')}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onNavigate('home'); }}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.85rem',
          cursor: 'pointer',
          userSelect: 'none',
          padding: '0.35rem 0.6rem',
          borderRadius: '12px',
          transition: 'all 0.2s ease',
        }}
        title="SoilSync Home"
      >
        <div style={{
          width: '42px',
          height: '42px',
          borderRadius: '12px',
          background: 'linear-gradient(135deg, var(--leaf-green-calibrated) 0%, var(--navy-dark) 100%)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#FFFDF8',
          boxShadow: '0 4px 14px rgba(47, 107, 79, 0.28)',
          transition: 'transform 0.25s ease',
        }}>
          <Layers size={24} />
        </div>
        <span style={{
          fontSize: '1.5rem',
          fontWeight: 800,
          fontFamily: 'var(--font-heading)',
          color: 'var(--navy-dark)',
          letterSpacing: '-0.035em',
          display: 'inline-block',
        }}>
          SoilSync
        </span>
      </div>

      {/* Center Navigation Links - Relaxed, Spacious, Premium Layout */}
      <nav style={{
        display: 'flex',
        alignItems: 'center',
        gap: '1.25rem',
      }}>
        {navItems.map((item) => {
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.6rem',
                padding: '0.65rem 1.35rem',
                borderRadius: '12px',
                border: 'none',
                background: isActive 
                  ? 'var(--bg-card-subtle)' 
                  : 'transparent',
                color: isActive 
                  ? 'var(--navy-dark)' 
                  : 'var(--text-secondary)',
                fontSize: '0.94rem',
                fontWeight: isActive ? 700 : 500,
                fontFamily: 'var(--font-heading)',
                letterSpacing: '-0.01em',
                cursor: 'pointer',
                position: 'relative',
                transition: 'all 0.22s cubic-bezier(0.4, 0, 0.2, 1)',
                boxShadow: isActive ? 'inset 0 0 0 1px var(--border-sand-dark), 0 2px 8px rgba(0,0,0,0.04)' : 'none',
              }}
              onMouseEnter={(e) => {
                if (!isActive) {
                  e.currentTarget.style.color = 'var(--navy-dark)';
                  e.currentTarget.style.background = 'var(--bg-accent-light)';
                }
              }}
              onMouseLeave={(e) => {
                if (!isActive) {
                  e.currentTarget.style.color = 'var(--text-secondary)';
                  e.currentTarget.style.background = 'transparent';
                }
              }}
            >
              <span style={{ 
                color: isActive ? 'var(--leaf-green-calibrated)' : 'inherit',
                opacity: isActive ? 1 : 0.7,
                display: 'flex',
                alignItems: 'center',
                transition: 'color 0.2s ease, opacity 0.2s ease',
              }}>
                {item.icon}
              </span>
              <span>{item.label}</span>

              {/* Active Bottom Glow Accent Line */}
              {isActive && (
                <span style={{
                  position: 'absolute',
                  bottom: '3px',
                  left: '20%',
                  right: '20%',
                  height: '2px',
                  borderRadius: '2px',
                  background: 'linear-gradient(90deg, transparent, var(--leaf-green-calibrated), transparent)',
                }} />
              )}
            </button>
          );
        })}
      </nav>

      {/* Right Controls: Notification Bell + Circular Theme Toggle */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', position: 'relative' }}>
        
        {/* Notification Bell with Dropdown */}
        <div ref={notifRef} style={{ position: 'relative' }}>
          <button
            onClick={() => setShowNotifications(prev => !prev)}
            title="Notifications & System Alerts"
            aria-label="Notifications"
            style={{
              width: '44px',
              height: '44px',
              borderRadius: '50%',
              border: '1px solid var(--border-sand-gray)',
              background: showNotifications 
                ? 'var(--bg-accent-light)' 
                : 'var(--bg-card-subtle)',
              color: 'var(--navy-dark)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              position: 'relative',
              transition: 'all 0.22s cubic-bezier(0.4, 0, 0.2, 1)',
              boxShadow: 'var(--shadow-sm)',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.transform = 'translateY(-2px)';
              e.currentTarget.style.borderColor = 'var(--border-sand-dark)';
              e.currentTarget.style.boxShadow = 'var(--shadow-md)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.transform = 'translateY(0)';
              e.currentTarget.style.borderColor = 'var(--border-sand-gray)';
              e.currentTarget.style.boxShadow = 'var(--shadow-sm)';
            }}
          >
            <Bell size={20} />
            {unreadCount > 0 && (
              <span style={{
                position: 'absolute',
                top: '-1px',
                right: '-1px',
                width: '20px',
                height: '20px',
                borderRadius: '50%',
                background: 'var(--terracotta-raw)',
                color: '#ffffff',
                fontSize: '0.7rem',
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: '2px solid var(--bg-card)',
                boxShadow: '0 2px 6px rgba(182, 95, 58, 0.45)',
                fontFamily: 'var(--font-mono)',
              }}>
                {unreadCount}
              </span>
            )}
          </button>

          {/* Notification Dropdown Panel */}
          {showNotifications && (
            <div style={{
              position: 'absolute',
              top: 'calc(100% + 14px)',
              right: 0,
              width: '380px',
              maxWidth: '92vw',
              background: 'var(--bg-card)',
              borderRadius: '16px',
              border: '1px solid var(--border-sand-gray)',
              boxShadow: '0 12px 36px rgba(0, 0, 0, 0.14)',
              overflow: 'hidden',
              zIndex: 1100,
              animation: 'fadeInSlideDown 0.2s ease-out',
            }}>
              {/* Panel Header */}
              <div style={{
                padding: '1rem 1.25rem',
                borderBottom: '1px solid var(--border-sand-gray)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: 'var(--bg-card-subtle)',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  <Bell size={18} color="var(--indigo-peer)" />
                  <span style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--navy-dark)' }}>
                    System Notifications
                  </span>
                  {unreadCount > 0 && (
                    <span style={{
                      fontSize: '0.7rem',
                      background: 'var(--terracotta-raw)',
                      color: '#FFF',
                      padding: '2px 7px',
                      borderRadius: '12px',
                      fontWeight: 700,
                    }}>
                      {unreadCount} new
                    </span>
                  )}
                </div>

                {unreadCount > 0 && (
                  <button
                    onClick={markAllAsRead}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--indigo-peer)',
                      fontSize: '0.76rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.3rem',
                      padding: '3px 8px',
                      borderRadius: '6px',
                    }}
                    title="Mark all as read"
                  >
                    <CheckCheck size={14} />
                    Mark all read
                  </button>
                )}
              </div>

              {/* Notification List */}
              <div style={{ maxHeight: '360px', overflowY: 'auto' }}>
                {notifications.length === 0 ? (
                  <div style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                    No notifications at this time
                  </div>
                ) : (
                  notifications.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => {
                        setNotifications(prev => prev.map(n => n.id === item.id ? { ...n, unread: false } : n));
                      }}
                      style={{
                        padding: '1rem 1.25rem',
                        borderBottom: '1px solid var(--border-sand-gray)',
                        background: item.unread ? 'var(--bg-accent-light)' : 'transparent',
                        cursor: 'pointer',
                        transition: 'background 0.15s ease',
                        display: 'flex',
                        gap: '0.85rem',
                        alignItems: 'flex-start',
                      }}
                      onMouseEnter={(e) => {
                        if (!item.unread) e.currentTarget.style.background = 'var(--bg-card-subtle)';
                      }}
                      onMouseLeave={(e) => {
                        if (!item.unread) e.currentTarget.style.background = 'transparent';
                      }}
                    >
                      {/* Icon */}
                      <div style={{
                        marginTop: '2px',
                        width: '32px',
                        height: '32px',
                        borderRadius: '8px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        background: 
                          item.type === 'drift' ? 'var(--mustard-amber-light)' :
                          item.type === 'calibration' ? 'var(--leaf-green-light)' :
                          item.type === 'sync' ? 'var(--sky-blue-light)' : 'var(--indigo-peer-light)',
                        color: 
                          item.type === 'drift' ? 'var(--mustard-amber-drift)' :
                          item.type === 'calibration' ? 'var(--leaf-green-calibrated)' :
                          item.type === 'sync' ? 'var(--sky-blue-smap)' : 'var(--indigo-peer)',
                      }}>
                        {item.type === 'drift' && <AlertTriangle size={16} />}
                        {item.type === 'calibration' && <RefreshCw size={16} />}
                        {item.type === 'sync' && <Satellite size={16} />}
                        {item.type === 'info' && <Radio size={16} />}
                      </div>

                      {/* Content */}
                      <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '3px' }}>
                          <span style={{ 
                            fontSize: '0.86rem', 
                            fontWeight: item.unread ? 700 : 600, 
                            color: 'var(--navy-dark)' 
                          }}>
                            {item.title}
                          </span>
                          <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                            {item.time}
                          </span>
                        </div>
                        <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: 1.4, margin: 0 }}>
                          {item.description}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Panel Footer */}
              <div style={{
                padding: '0.65rem 1.25rem',
                textAlign: 'center',
                background: 'var(--bg-card-subtle)',
                fontSize: '0.75rem',
                color: 'var(--text-muted)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.4rem'
              }}>
                <CheckCircle2 size={13} color="var(--leaf-green-calibrated)" />
                Telemetry Auto-Recalibration Active
              </div>
            </div>
          )}
        </div>

        {/* Theme Toggle: Single Circular Sun / Moon Button */}
        <button
          onClick={onToggleTheme}
          title={theme === 'light' ? 'Switch to Dark Console' : 'Switch to Light Theme'}
          aria-label="Toggle Theme"
          style={{
            width: '44px',
            height: '44px',
            borderRadius: '50%',
            border: '1px solid var(--border-sand-gray)',
            background: 'var(--bg-card-subtle)',
            color: 'var(--navy-dark)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
            boxShadow: 'var(--shadow-sm)',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.transform = 'translateY(-2px) rotate(15deg)';
            e.currentTarget.style.borderColor = 'var(--border-sand-dark)';
            e.currentTarget.style.boxShadow = 'var(--shadow-md)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.transform = 'translateY(0) rotate(0deg)';
            e.currentTarget.style.borderColor = 'var(--border-sand-gray)';
            e.currentTarget.style.boxShadow = 'var(--shadow-sm)';
          }}
        >
          {theme === 'light' ? (
            <Moon size={20} color="var(--indigo-peer)" />
          ) : (
            <Sun size={20} color="var(--mustard-amber-drift)" />
          )}
        </button>

      </div>
    </header>
  );
};
