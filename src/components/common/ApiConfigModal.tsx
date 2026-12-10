import React, { useState } from 'react';
import type { ApiConfig } from '../../services/apiAdapter';
import { RefreshCw, Settings, X } from 'lucide-react';

interface ApiConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentConfig: ApiConfig;
  onSaveConfig: (config: ApiConfig) => void;
}

export const ApiConfigModal: React.FC<ApiConfigModalProps> = ({
  isOpen,
  onClose,
  currentConfig,
  onSaveConfig,
}) => {
  const [baseUrl, setBaseUrl] = useState(currentConfig.baseUrl);
  const [pollingSec, setPollingSec] = useState(currentConfig.pollingIntervalMs / 1000);
  const [testStatus, setTestStatus] = useState<string | null>(null);
  const [isTesting, setIsTesting] = useState(false);

  if (!isOpen) return null;

  const handleTestConnection = async () => {
    setIsTesting(true);
    setTestStatus(null);
    try {
      const res = await fetch(`${baseUrl}/latest`, { method: 'GET', signal: AbortSignal.timeout(3000) });
      if (res.ok) {
        setTestStatus('✓ Gateway Connection Successful! Telemetry stream verified.');
      } else {
        setTestStatus(`⚠ Gateway returned HTTP ${res.status}: ${res.statusText}`);
      }
    } catch {
      setTestStatus('⚠ Could not connect to endpoint. Please ensure the ESP32 Serial-to-REST bridge server is running on the local host.');
    } finally {
      setIsTesting(false);
    }
  };

  const handleSave = () => {
    onSaveConfig({
      baseUrl,
      pollingIntervalMs: pollingSec * 1000,
      useLiveStream: true,
    });
    onClose();
  };

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      width: '100vw',
      height: '100vh',
      background: 'rgba(31, 52, 69, 0.6)',
      backdropFilter: 'blur(3px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 10000,
      padding: '1rem',
    }}>
      <div className="card" style={{
        maxWidth: '520px',
        width: '100%',
        padding: '1.75rem',
        background: 'var(--bg-card)',
        border: '1px solid var(--border-sand-gray)',
        borderRadius: '20px',
        boxShadow: 'var(--shadow-lg)',
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', borderBottom: '1px solid var(--border-sand-gray)', paddingBottom: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Settings size={20} color="var(--navy-dark)" />
            <h3 style={{ fontSize: '1.1rem', color: 'var(--navy-dark)', margin: 0 }}>
              REST API & Hardware Gateway Settings
            </h3>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}>
            <X size={20} />
          </button>
        </div>

        <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '1rem', lineHeight: 1.4 }}>
          Connect directly to a live ESP32-C6 USB/Serial gateway bridge publishing telemetry in the canonical JSON schema.
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '1.25rem' }}>
          <div>
            <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--navy-dark)', display: 'block', marginBottom: '4px' }}>
              Gateway Endpoint URL:
            </label>
            <input
              type="text"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="http://localhost:8000/api/telemetry"
              style={{
                width: '100%',
                padding: '0.5rem',
                borderRadius: '6px',
                border: '1px solid var(--border-sand-gray)',
                fontFamily: 'var(--font-mono)',
                fontSize: '0.8rem',
                background: 'var(--bg-sand)',
              }}
            />
          </div>

          <div>
            <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--navy-dark)', display: 'block', marginBottom: '4px' }}>
              Telemetry Polling Frequency: {pollingSec} seconds
            </label>
            <input
              type="range"
              min="2"
              max="60"
              step="1"
              value={pollingSec}
              onChange={(e) => setPollingSec(parseInt(e.target.value))}
              style={{ width: '100%', accentColor: 'var(--leaf-green-calibrated)' }}
            />
          </div>

          <div>
            <button
              onClick={handleTestConnection}
              disabled={isTesting}
              style={{
                background: 'var(--bg-card-subtle)',
                border: '1px solid var(--border-sand-dark)',
                color: 'var(--navy-dark)',
                padding: '0.4rem 0.8rem',
                borderRadius: '5px',
                fontSize: '0.75rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
              }}
            >
              <RefreshCw size={14} className={isTesting ? 'pulse-alert' : ''} />
              {isTesting ? 'Testing Gateway...' : 'Ping REST Endpoint'}
            </button>
            {testStatus && (
              <div style={{
                marginTop: '0.5rem',
                fontSize: '0.72rem',
                color: testStatus.startsWith('✓') ? 'var(--leaf-green-calibrated)' : 'var(--mustard-amber-drift)',
                background: 'var(--bg-sand)',
                padding: '0.4rem 0.6rem',
                borderRadius: '4px',
              }}>
                {testStatus}
              </div>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', borderTop: '1px solid var(--border-sand-gray)', paddingTop: '1rem' }}>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: '1px solid var(--border-sand-gray)',
              padding: '0.45rem 0.9rem',
              borderRadius: '5px',
              fontSize: '0.8rem',
              cursor: 'pointer',
              color: 'var(--text-secondary)',
            }}
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            style={{
              background: 'var(--leaf-green-calibrated)',
              color: '#fff',
              border: 'none',
              padding: '0.45rem 1.25rem',
              borderRadius: '5px',
              fontSize: '0.8rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Save & Connect
          </button>
        </div>
      </div>
    </div>
  );
};
