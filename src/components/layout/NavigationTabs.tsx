import React from 'react';
import { BookOpen, FileText, LayoutDashboard, LineChart, ShieldAlert } from 'lucide-react';

export type TabId = 'overview' | 'live' | 'analytics' | 'events' | 'methodology';

interface NavigationTabsProps {
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
  driftAlertCount: number;
  manualReviewCount: number;
}

export const NavigationTabs: React.FC<NavigationTabsProps> = ({
  activeTab,
  onTabChange,
  driftAlertCount,
  manualReviewCount,
}) => {
  const tabs = [
    { id: 'overview' as TabId, label: '1. Project Overview', icon: BookOpen },
    { id: 'live' as TabId, label: '2. Live Telemetry & Mesh', icon: LayoutDashboard },
    { id: 'analytics' as TabId, label: '3. Time-Series Analytics', icon: LineChart },
    { id: 'events' as TabId, label: '4. Drift Diagnostic Events', icon: ShieldAlert, badge: manualReviewCount > 0 ? `${manualReviewCount} Req` : (driftAlertCount > 0 ? `${driftAlertCount}` : undefined) },
    { id: 'methodology' as TabId, label: '5. Methodology & Datasets', icon: FileText },
  ];

  return (
    <nav style={{
      background: 'var(--bg-card)',
      borderBottom: '1px solid var(--border-sand-gray)',
      padding: '0 1.5rem',
      display: 'flex',
      gap: '0.25rem',
      overflowX: 'auto',
    }}>
      {tabs.map(tab => {
        const Icon = tab.icon;
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            onClick={() => onTabChange(tab.id)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.75rem 1rem',
              background: 'none',
              border: 'none',
              borderBottom: isActive ? '3px solid var(--leaf-green-calibrated)' : '3px solid transparent',
              color: isActive ? 'var(--navy-dark)' : 'var(--text-secondary)',
              fontWeight: isActive ? 700 : 500,
              fontSize: '0.85rem',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              transition: 'all 0.15s ease',
            }}
          >
            <Icon size={16} color={isActive ? 'var(--leaf-green-calibrated)' : 'var(--text-muted)'} />
            <span>{tab.label}</span>
            {tab.badge && (
              <span style={{
                background: manualReviewCount > 0 ? 'var(--earth-red-alert)' : 'var(--mustard-amber-drift)',
                color: '#fff',
                fontSize: '0.65rem',
                fontFamily: 'var(--font-mono)',
                padding: '1px 5px',
                borderRadius: '10px',
                fontWeight: 700,
              }}>
                {tab.badge}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
};
