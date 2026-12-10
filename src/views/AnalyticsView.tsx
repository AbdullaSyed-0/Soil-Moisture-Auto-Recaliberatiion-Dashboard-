import React, { useState, useMemo, useEffect } from 'react';
import type { CanonicalTelemetry } from '../types/telemetry';
import { MultiSeriesChart } from '../components/analytics/MultiSeriesChart';
import { DiagnosticCharts } from '../components/analytics/DiagnosticCharts';
import { NODES_METADATA } from '../services/mockDataGenerator';
import { TelemetryApiClient, DEFAULT_API_CONFIG } from '../services/apiAdapter';
import { BarChart3, Cpu, Calendar, ShieldCheck, Activity, Zap, AlertTriangle, Satellite, MapPin, Navigation, RefreshCw, CloudRain, Thermometer } from 'lucide-react';

const PUNE_AREAS = [
  { id: 'pune-central', label: 'Pune • Central (Shivajinagar)', lat: 18.5204, lon: 73.8567 },
  { id: 'pune-bibwewadi', label: 'Pune • Bibwewadi / VIT Campus', lat: 18.4636, lon: 73.8682 },
  { id: 'pune-kothrud', label: 'Pune • Kothrud', lat: 18.5074, lon: 73.8077 },
  { id: 'pune-hinjewadi', label: 'Pune • Hinjewadi / Wakad', lat: 18.5913, lon: 73.7389 },
  { id: 'pune-hadapsar', label: 'Pune • Hadapsar / Magarpatta', lat: 18.5089, lon: 73.9259 },
  { id: 'pune-viman', label: 'Pune • Viman Nagar / Lohegaon', lat: 18.5679, lon: 73.9143 },
];

interface AnalyticsViewProps {
  telemetryDataset: CanonicalTelemetry[];
  selectedNodeId: string;
  onSelectNode: (nodeId: string) => void;
  isUsingLiveBackend?: boolean;
  liveOnlineCount?: number;
  dataSourcePreference?: 'auto' | 'live' | 'mock';
  onChangeDataSourcePreference?: (mode: 'auto' | 'live' | 'mock') => void;
  theme?: 'light' | 'dark';
}

function getDiagnosticSummary(latest: CanonicalTelemetry | undefined): {
  title: string;
  detail: string;
  tone: 'healthy' | 'warning' | 'alert';
} {
  if (!latest) {
    return {
      title: 'Awaiting Telemetry Samples',
      detail: 'Connect an ESP32 node or switch to Simulated Benchmark Dataset to analyze sensor outputs.',
      tone: 'warning',
    };
  }
  if (latest.high_variability_500m_1h) {
    return {
      title: 'High Drift Variability Detected (>5 shifts / 500 m / 1 hr)',
      detail: `Rapid drift reversals (${latest.variability_events_1h ?? 0} events) exceed field correlation expectations within 500 m. Inspect probe wiring and soil contact before calibrating.`,
      tone: 'alert',
    };
  }
  if (latest.peers_changing_while_static) {
    return {
      title: 'Static Probe While Neighbors Change',
      detail: `Sensor output held steady (${latest.initial_moisture_vwc.toFixed(3)} m³/m³) while peers shifted. Peer-imputed moisture is ${latest.peer_imputed_vwc?.toFixed(3) ?? latest.peer_median_vwc.toFixed(3)} m³/m³; check physical probe.`,
      tone: 'alert',
    };
  }
  if (latest.weather_gated || latest.reason_code === 'INFO_SIMULTANEOUS_MOISTURE_SURGE_DETECTED') {
    return {
      title: 'Rainfall / Moisture Surge Locked',
      detail: 'Active precipitation or simultaneous multi-node wetting detected. Auto-recalibration is safely locked to prevent false drift correction.',
      tone: 'healthy',
    };
  }
  if (latest.ratio_exception_suppressed) {
    return {
      title: 'Balanced Moist/Dry Plot Distribution',
      detail: `Moist-to-dry ratio (${latest.moist_dry_ratio?.toFixed(2) ?? '--'}) falls within [0.5–1.5]. Plot gradient is treated as natural heterogeneity rather than sensor drift.`,
      tone: 'healthy',
    };
  }
  if (latest.calibration_action === 'applied') {
    return {
      title: 'Autonomous Drift Calibration Active',
      detail: `Persistent drift compensated via 3+ peer consensus (offset b̂ = ${(latest.offset_b_hat ?? 0).toFixed(3)} m³/m³, confidence C = ${(latest.recalibration_confidence ?? latest.confidence_score).toFixed(2)}). Output corrected from ${latest.initial_moisture_vwc.toFixed(3)} to ${latest.corrected_moisture_vwc.toFixed(3)} m³/m³.`,
      tone: 'healthy',
    };
  }
  if (latest.manual_review_flag) {
    return {
      title: 'Manual Verification Recommended',
      detail: `Reason: ${latest.reason_code}. Disagreement vs. peer reference is ${latest.peer_disagreement_score >= 0 ? '+' : ''}${latest.peer_disagreement_score.toFixed(3)} m³/m³.`,
      tone: 'alert',
    };
  }
  if (latest.drift_score > 0.4) {
    return {
      title: 'Moderate Peer Deviation Observed',
      detail: `Sensor diverges from peer reference by ${latest.peer_disagreement_score >= 0 ? '+' : ''}${latest.peer_disagreement_score.toFixed(3)} m³/m³. Monitoring persistence before committing offset.`,
      tone: 'warning',
    };
  }
  return {
    title: 'Nominal Calibrated Sensor Output',
    detail: `Sensor aligns within ${Math.abs(latest.peer_disagreement_score).toFixed(3)} m³/m³ of peer reference at ${latest.sensor_voltage_v.toFixed(3)} V (ADC ${latest.raw_adc}).`,
    tone: 'healthy',
  };
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  telemetryDataset,
  selectedNodeId,
  onSelectNode,
  isUsingLiveBackend = false,
  liveOnlineCount = 0,
  dataSourcePreference = 'auto',
  onChangeDataSourcePreference,
  theme = 'light',
}) => {
  const isDark = theme === 'dark';
  const [timeRange, setTimeRange] = useState<'48h' | '24h' | '12h'>('48h');
  const apiClient = useMemo(() => new TelemetryApiClient(DEFAULT_API_CONFIG), []);

  // Location-based NASA State (Pune Area Presets, Custom Lat/Lon, or GPS)
  const [selectedPuneArea, setSelectedPuneArea] = useState<string>('pune-central');
  const [customLat, setCustomLat] = useState<string>('18.5204');
  const [customLon, setCustomLon] = useState<string>('73.8567');
  const [nasaContext, setNasaContext] = useState<any>(null);
  const [isLoadingNasa, setIsLoadingNasa] = useState<boolean>(false);
  const [nasaError, setNasaError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    setIsLoadingNasa(true);
    apiClient.fetchExternalContext(false).then(res => {
      if (!mounted) return;
      if (res.success && res.data) {
        setNasaContext(res.data);
        if (res.data.coordinates) {
          setCustomLat(String(res.data.coordinates.latitude));
          setCustomLon(String(res.data.coordinates.longitude));
        }
        setNasaError(null);
      } else {
        setNasaError(res.error || 'Could not fetch NASA data.');
      }
      setIsLoadingNasa(false);
    });
    return () => { mounted = false; };
  }, [apiClient]);

  const handleSelectPuneArea = async (areaId: string) => {
    setSelectedPuneArea(areaId);
    const area = PUNE_AREAS.find(a => a.id === areaId);
    if (!area) return;
    setCustomLat(area.lat.toFixed(4));
    setCustomLon(area.lon.toFixed(4));
    setIsLoadingNasa(true);
    setNasaError(null);
    const res = await apiClient.setNasaLocation(area.lat, area.lon, area.label);
    if (res.success && res.data) {
      setNasaContext(res.data);
    } else {
      setNasaError(res.error || 'Failed to update NASA location');
    }
    setIsLoadingNasa(false);
  };

  const handleFetchCustomCoords = async (latVal: number, lonVal: number, labelText?: string) => {
    setIsLoadingNasa(true);
    setNasaError(null);
    const res = await apiClient.setNasaLocation(latVal, lonVal, labelText || `Custom (${latVal.toFixed(4)}°N, ${lonVal.toFixed(4)}°E)`);
    if (res.success && res.data) {
      setNasaContext(res.data);
    } else {
      setNasaError(res.error || 'Failed to fetch NASA data for coordinates');
    }
    setIsLoadingNasa(false);
  };

  const handleDetectGps = () => {
    if (!navigator.geolocation) {
      setNasaError('Geolocation is not supported by this browser.');
      return;
    }
    setIsLoadingNasa(true);
    setNasaError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(4));
        const lon = Number(pos.coords.longitude.toFixed(4));
        setCustomLat(String(lat));
        setCustomLon(String(lon));
        setSelectedPuneArea('custom');
        handleFetchCustomCoords(lat, lon, `Detected Area (${lat}°N, ${lon}°E)`);
      },
      (err) => {
        setIsLoadingNasa(false);
        setNasaError(`GPS permission unavailable (${err.message}). Choose a Pune area preset or enter coordinates.`);
      },
      { timeout: 6000 }
    );
  };

  // Latest reading per node in windowedDataset for NASA comparison
  const latestByActiveNode = useMemo(() => {
    const map: Record<string, CanonicalTelemetry> = {};
    for (let i = telemetryDataset.length - 1; i >= 0; i--) {
      const r = telemetryDataset[i];
      if (!map[r.node_id]) map[r.node_id] = r;
    }
    return Object.values(map).sort((a, b) => a.node_id.localeCompare(b.node_id));
  }, [telemetryDataset]);

  // Ensure selected node actually resolves to a populated stream when live nodes are connected
  const effectiveTargetNodeId = useMemo(() => {
    const hasSelected = telemetryDataset.some(r => r.node_id === selectedNodeId);
    if (hasSelected || telemetryDataset.length === 0) return selectedNodeId;
    return telemetryDataset[telemetryDataset.length - 1].node_id;
  }, [telemetryDataset, selectedNodeId]);

  // Apply Analysis Window slice cleanly
  const windowedDataset = useMemo(() => {
    if (timeRange === '48h' || telemetryDataset.length <= 6) return telemetryDataset;
    const ratio = timeRange === '24h' ? 0.5 : 0.25;
    const keepCount = Math.max(6, Math.floor(telemetryDataset.length * ratio));
    return telemetryDataset.slice(-keepCount);
  }, [telemetryDataset, timeRange]);

  const nodeTelemetry = useMemo(
    () => windowedDataset.filter(r => r.node_id === effectiveTargetNodeId),
    [windowedDataset, effectiveTargetNodeId]
  );

  const latestNodeRecord = nodeTelemetry[nodeTelemetry.length - 1];

  // Compute real empirical statistical metrics for selected node
  let sumSqErrRaw = 0;
  let sumSqErrCal = 0;
  let gravimetricPairs = 0;
  let sumSqPeerRaw = 0;
  let sumSqPeerCal = 0;
  let maxDisagreement = 0;

  nodeTelemetry.forEach(r => {
    const absDis = Math.abs(r.peer_disagreement_score || 0);
    if (absDis > maxDisagreement) {
      maxDisagreement = absDis;
    }
    sumSqPeerRaw += (r.initial_moisture_vwc - r.peer_median_vwc) ** 2;
    sumSqPeerCal += (r.corrected_moisture_vwc - r.peer_median_vwc) ** 2;
    if (r.gravimetric_moisture !== null) {
      sumSqErrRaw += (r.initial_moisture_vwc - r.gravimetric_moisture) ** 2;
      sumSqErrCal += (r.corrected_moisture_vwc - r.gravimetric_moisture) ** 2;
      gravimetricPairs++;
    }
  });

  const count = nodeTelemetry.length;
  const rawRmse = gravimetricPairs > 0
    ? Math.sqrt(sumSqErrRaw / gravimetricPairs)
    : count > 0
      ? Math.sqrt(sumSqPeerRaw / count)
      : 0;
  const calRmse = gravimetricPairs > 0
    ? Math.sqrt(sumSqErrCal / gravimetricPairs)
    : count > 0
      ? Math.sqrt(sumSqPeerCal / count)
      : 0;
  const rmseReductionPct = rawRmse > 0.0005 ? Math.max(0, Math.round(((rawRmse - calRmse) / rawRmse) * 100)) : 0;

  // Compute SMAP correlation from real record smap_correlation or SMAP pairs
  const smapCorrDisplay = useMemo(() => {
    if (latestNodeRecord?.smap_correlation !== undefined && latestNodeRecord?.smap_correlation !== null) {
      return `r = ${latestNodeRecord.smap_correlation.toFixed(3)}`;
    }
    const smapPairs = nodeTelemetry.filter(r => r.smap_surface_vwc !== null && r.smap_surface_vwc !== undefined);
    if (smapPairs.length >= 3) {
      const xs = smapPairs.map(r => r.corrected_moisture_vwc);
      const ys = smapPairs.map(r => r.smap_surface_vwc as number);
      const meanX = xs.reduce((a, b) => a + b, 0) / xs.length;
      const meanY = ys.reduce((a, b) => a + b, 0) / ys.length;
      let num = 0, denX = 0, denY = 0;
      for (let i = 0; i < xs.length; i++) {
        num += (xs[i] - meanX) * (ys[i] - meanY);
        denX += (xs[i] - meanX) ** 2;
        denY += (ys[i] - meanY) ** 2;
      }
      if (denX > 0 && denY > 0) {
        return `r = ${(num / Math.sqrt(denX * denY)).toFixed(3)}`;
      }
    }
    return isUsingLiveBackend ? 'Awaiting SMAP' : 'r = 0.000';
  }, [latestNodeRecord, nodeTelemetry, isUsingLiveBackend]);

  const diagnosticSummary = useMemo(() => getDiagnosticSummary(latestNodeRecord), [latestNodeRecord]);

  const targetMetadata = NODES_METADATA.find(n => n.id === effectiveTargetNodeId) || NODES_METADATA[0];

  return (
    <div style={{ maxWidth: '1440px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '2.5rem' }}>
      
      {/* =========================================================================
          SECTION 1: HERO & CONTROLS HEADER (Consistent with NodesView)
         ========================================================================= */}
      <div>
        {/* Header Row */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          marginBottom: '1.75rem',
        }}>
          <div>
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              background: isDark ? 'rgba(110, 145, 218, 0.18)' : 'var(--indigo-peer-light)',
              color: 'var(--indigo-peer)',
              padding: '0.3rem 0.8rem',
              borderRadius: '20px',
              fontSize: '0.76rem',
              fontWeight: 700,
              fontFamily: 'var(--font-mono)',
              marginBottom: '0.5rem',
            }}>
              <BarChart3 size={14} />
              <span>STATISTICAL RELIABILITY & DRIFT AUDIT</span>
            </div>

            <h1 style={{
              fontSize: '2rem',
              fontWeight: 800,
              fontFamily: 'var(--font-heading)',
              color: 'var(--navy-dark)',
              margin: '0 0 0.4rem',
              letterSpacing: '-0.025em',
            }}>
              Soil Moisture Analytics & Model Calibration Performance
            </h1>

            <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', margin: 0, maxWidth: '780px', lineHeight: 1.5 }}>
              Empirical multi-series validation curves, error reduction metrics vs gravimetric oven ground truth, and sensor stability distributions across the mesh.
            </p>
          </div>

          {/* Active Target Node & Live Data Source Badge */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
            {onChangeDataSourcePreference && (
              <select
                aria-label="Analytics data source"
                value={dataSourcePreference}
                onChange={(e) => onChangeDataSourcePreference(e.target.value as 'auto' | 'live' | 'mock')}
                style={{
                  background: isUsingLiveBackend ? (isDark ? 'rgba(69, 186, 130, 0.16)' : 'var(--leaf-green-light)') : 'var(--bg-card)',
                  border: isUsingLiveBackend ? '1px solid var(--leaf-green-calibrated)' : '1px solid var(--border-sand-gray)',
                  padding: '0.55rem 0.9rem',
                  borderRadius: '12px',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  fontFamily: 'var(--font-mono)',
                  color: isUsingLiveBackend ? 'var(--leaf-green-calibrated)' : 'var(--navy-dark)',
                  cursor: 'pointer',
                  boxShadow: 'var(--shadow-sm)',
                }}
              >
                <option value="auto">Auto ({liveOnlineCount > 0 ? `Live: ${liveOnlineCount} Online` : 'Simulation'})</option>
                <option value="live">Live Hardware Stream ({liveOnlineCount} Online)</option>
                <option value="mock">Simulated Benchmark Dataset</option>
              </select>
            )}

            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.65rem',
              background: 'var(--bg-card)',
              border: '1px solid var(--border-sand-gray)',
              padding: '0.6rem 1rem',
              borderRadius: '12px',
              boxShadow: 'var(--shadow-sm)',
              fontSize: '0.8rem',
              fontFamily: 'var(--font-mono)',
              color: 'var(--navy-dark)',
            }}>
              <Cpu size={16} color="var(--indigo-peer)" />
              <span>Target: <strong>{targetMetadata.name}</strong> ({targetMetadata.role})</span>
            </div>
          </div>
        </div>

        {/* Node & Scope Controls Bar */}
        <div style={{
          background: 'var(--bg-card)',
          border: '1px solid var(--border-sand-gray)',
          borderRadius: '20px',
          padding: '1.25rem 1.5rem',
          boxShadow: 'var(--shadow-sm)',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '1.25rem',
        }}>
          {/* Node Selector Pills */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.84rem', fontWeight: 700, fontFamily: 'var(--font-heading)', color: 'var(--navy-dark)' }}>
              Select Telemetry Node:
            </span>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              {NODES_METADATA.map(node => {
                const isSelected = effectiveTargetNodeId === node.id;
                const sampleCount = windowedDataset.filter(r => r.node_id === node.id).length;
                return (
                  <button
                    key={node.id}
                    onClick={() => onSelectNode(node.id)}
                    style={{
                      padding: '0.5rem 1.1rem',
                      borderRadius: '10px',
                      border: isSelected ? '2px solid var(--leaf-green-calibrated)' : '1px solid var(--border-sand-gray)',
                      background: isSelected 
                        ? (isDark ? 'rgba(69, 186, 130, 0.18)' : 'var(--leaf-green-light)') 
                        : (isDark ? 'rgba(32, 44, 56, 0.6)' : 'var(--bg-card-subtle)'),
                      color: isSelected ? 'var(--leaf-green-calibrated)' : 'var(--navy-dark)',
                      fontWeight: isSelected ? 700 : 600,
                      fontSize: '0.82rem',
                      fontFamily: 'var(--font-heading)',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.45rem',
                      transition: 'all 0.15s ease',
                      boxShadow: isSelected ? 'var(--shadow-sm)' : 'none',
                    }}
                  >
                    <Cpu size={14} />
                    <span>{node.name.split(' ')[0]} ({node.role})</span>
                    <span style={{ fontSize: '0.7rem', fontFamily: 'var(--font-mono)', opacity: 0.75 }}>({sampleCount})</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Time Window Selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <Calendar size={15} color="var(--navy-muted)" />
            <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', fontFamily: 'var(--font-heading)' }}>
              Analysis Window:
            </span>
            <select
              value={timeRange}
              onChange={(e) => setTimeRange(e.target.value as '48h')}
              style={{
                padding: '0.5rem 1rem',
                borderRadius: '10px',
                border: '1px solid var(--border-sand-gray)',
                background: isDark ? 'var(--bg-card-subtle)' : 'var(--bg-card)',
                color: 'var(--navy-dark)',
                fontSize: '0.82rem',
                fontWeight: 600,
                fontFamily: 'var(--font-heading)',
                cursor: 'pointer',
                outline: 'none',
              }}
            >
              <option value="48h">Past 48 Hours (Full Run)</option>
              <option value="24h">Past 24 Hours</option>
              <option value="12h">Past 12 Hours</option>
            </select>
          </div>
        </div>
      </div>

      {/* =========================================================================
          SECTION 1.5: SENSOR OUTPUT DIAGNOSTIC ANALYZER
         ========================================================================= */}
      <section aria-label="Live sensor output analyzer" style={{
        background: 'var(--bg-card)',
        border: `1.5px solid ${diagnosticSummary.tone === 'alert' ? 'var(--earth-red-alert)' : diagnosticSummary.tone === 'warning' ? 'var(--mustard-amber-drift)' : 'var(--leaf-green-calibrated)'}`,
        borderRadius: '20px',
        padding: '1.35rem 1.6rem',
        boxShadow: 'var(--shadow-sm)',
        display: 'flex',
        flexDirection: 'column',
        gap: '1rem',
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <div style={{
              width: '36px',
              height: '36px',
              borderRadius: '10px',
              background: diagnosticSummary.tone === 'alert'
                ? (isDark ? 'rgba(235, 87, 87, 0.2)' : 'var(--earth-red-light)')
                : diagnosticSummary.tone === 'warning'
                ? (isDark ? 'rgba(245, 184, 56, 0.2)' : 'var(--mustard-amber-light)')
                : (isDark ? 'rgba(69, 186, 130, 0.2)' : 'var(--leaf-green-light)'),
              color: diagnosticSummary.tone === 'alert'
                ? 'var(--earth-red-alert)'
                : diagnosticSummary.tone === 'warning'
                ? 'var(--mustard-amber-drift)'
                : 'var(--leaf-green-calibrated)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
              {diagnosticSummary.tone === 'alert' ? <AlertTriangle size={18} /> : diagnosticSummary.tone === 'warning' ? <Zap size={18} /> : <Activity size={18} />}
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--navy-dark)', fontFamily: 'var(--font-heading)' }}>
                {diagnosticSummary.title}
              </h3>
              <p style={{ margin: '2px 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                {diagnosticSummary.detail}
              </p>
            </div>
          </div>

          {latestNodeRecord && (
            <span style={{
              fontSize: '0.7rem',
              fontFamily: 'var(--font-mono)',
              fontWeight: 700,
              padding: '4px 9px',
              borderRadius: '8px',
              background: 'var(--bg-card-subtle)',
              border: '1px solid var(--border-sand-gray)',
              color: 'var(--text-secondary)',
            }}>
              {latestNodeRecord.reason_code}
            </span>
          )}
        </div>

        {latestNodeRecord && (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
            gap: '0.75rem',
            fontFamily: 'var(--font-mono)',
            fontSize: '0.78rem',
          }}>
            <div style={{ background: 'var(--bg-card-subtle)', padding: '0.6rem 0.85rem', borderRadius: '10px' }}>
              <span style={{ color: 'var(--text-muted)', fontSize: '0.68rem' }}>Voltage / ADC</span>
              <div style={{ fontWeight: 800, color: 'var(--navy-dark)' }}>
                {latestNodeRecord.sensor_voltage_v.toFixed(3)} V ({latestNodeRecord.raw_adc})
              </div>
            </div>
            <div style={{ background: 'var(--bg-card-subtle)', padding: '0.6rem 0.85rem', borderRadius: '10px' }}>
              <span style={{ color: 'var(--text-muted)', fontSize: '0.68rem' }}>Raw Sensor VWC</span>
              <div style={{ fontWeight: 800, color: 'var(--terracotta-raw)' }}>
                {latestNodeRecord.initial_moisture_vwc.toFixed(3)} m³/m³
              </div>
            </div>
            <div style={{ background: 'var(--bg-card-subtle)', padding: '0.6rem 0.85rem', borderRadius: '10px' }}>
              <span style={{ color: 'var(--text-muted)', fontSize: '0.68rem' }}>Peer Consensus Ref</span>
              <div style={{ fontWeight: 800, color: 'var(--indigo-peer)' }}>
                {latestNodeRecord.peer_median_vwc.toFixed(3)} m³/m³
              </div>
            </div>
            <div style={{ background: 'var(--bg-card-subtle)', padding: '0.6rem 0.85rem', borderRadius: '10px' }}>
              <span style={{ color: 'var(--text-muted)', fontSize: '0.68rem' }}>Calibrated Output</span>
              <div style={{ fontWeight: 800, color: 'var(--leaf-green-calibrated)' }}>
                {latestNodeRecord.corrected_moisture_vwc.toFixed(3)} m³/m³
              </div>
            </div>
            <div style={{ background: 'var(--bg-card-subtle)', padding: '0.6rem 0.85rem', borderRadius: '10px' }}>
              <span style={{ color: 'var(--text-muted)', fontSize: '0.68rem' }}>Confidence / Samples</span>
              <div style={{ fontWeight: 800, color: 'var(--navy-dark)' }}>
                {Math.round(latestNodeRecord.confidence_score * 100)}% ({nodeTelemetry.length} pts)
              </div>
            </div>
          </div>
        )}
      </section>

      {/* =========================================================================
          SECTION 2: STATISTICAL PERFORMANCE METRICS SUMMARY (4 EQUAL BOXES)
         ========================================================================= */}
      <section aria-label="Statistical metrics summary" style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
        gap: '1.25rem',
      }}>
        {/* Metric 1: Raw Uncalibrated RMSE */}
        <div style={{
          background: 'var(--bg-card)',
          border: '1px solid var(--border-sand-gray)',
          borderTop: '3px solid var(--terracotta-raw)',
          borderRadius: '16px',
          padding: '1.25rem 1.4rem',
          boxShadow: 'var(--shadow-sm)',
        }}>
          <div style={{ fontSize: '0.72rem', color: 'var(--terracotta-raw)', fontWeight: 700, textTransform: 'uppercase', fontFamily: 'var(--font-mono)' }}>
            {gravimetricPairs > 0 ? 'RAW UNCALIBRATED RMSE' : 'RAW DIVERGENCE VS PEERS'}
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--terracotta-raw)', marginTop: '4px' }}>
            {rawRmse.toFixed(3)} <span style={{ fontSize: '0.85rem' }}>m³/m³</span>
          </div>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
            {gravimetricPairs > 0 ? 'Error vs. Oven Gravimetric Truth' : 'Live RMSE vs. Peer Reference'}
          </div>
        </div>

        {/* Metric 2: Self-Calibrated RMSE (Ours) */}
        <div style={{
          background: 'var(--bg-card)',
          border: '1px solid var(--border-sand-gray)',
          borderTop: '3px solid var(--leaf-green-calibrated)',
          borderRadius: '16px',
          padding: '1.25rem 1.4rem',
          boxShadow: 'var(--shadow-sm)',
        }}>
          <div style={{ fontSize: '0.72rem', color: 'var(--leaf-green-calibrated)', fontWeight: 700, textTransform: 'uppercase', fontFamily: 'var(--font-mono)' }}>
            SELF-CALIBRATED RMSE (OURS)
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--leaf-green-calibrated)', marginTop: '4px' }}>
            {calRmse.toFixed(3)} <span style={{ fontSize: '0.85rem' }}>m³/m³</span>
          </div>
          <div style={{ fontSize: '0.74rem', color: 'var(--leaf-green-calibrated)', fontWeight: 700, marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <ShieldCheck size={14} /> {rmseReductionPct}% Error Reduction
          </div>
        </div>

        {/* Metric 3: Peak Peer Disagreement */}
        <div style={{
          background: 'var(--bg-card)',
          border: '1px solid var(--border-sand-gray)',
          borderTop: '3px solid var(--mustard-amber-drift)',
          borderRadius: '16px',
          padding: '1.25rem 1.4rem',
          boxShadow: 'var(--shadow-sm)',
        }}>
          <div style={{ fontSize: '0.72rem', color: 'var(--mustard-amber-drift)', fontWeight: 700, textTransform: 'uppercase', fontFamily: 'var(--font-mono)' }}>
            PEAK PEER DISAGREEMENT
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--navy-dark)', marginTop: '4px' }}>
            +{maxDisagreement.toFixed(3)} <span style={{ fontSize: '0.85rem' }}>m³/m³</span>
          </div>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
            Maximum Spatial Divergence
          </div>
        </div>

        {/* Metric 4: SMAP Correlation Index */}
        <div style={{
          background: 'var(--bg-card)',
          border: '1px solid var(--border-sand-gray)',
          borderTop: '3px solid var(--sky-blue-smap)',
          borderRadius: '16px',
          padding: '1.25rem 1.4rem',
          boxShadow: 'var(--shadow-sm)',
        }}>
          <div style={{ fontSize: '0.72rem', color: 'var(--sky-blue-smap)', fontWeight: 700, textTransform: 'uppercase', fontFamily: 'var(--font-mono)' }}>
            SMAP CORRELATION INDEX
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--sky-blue-smap)', marginTop: '4px' }}>
            {smapCorrDisplay}
          </div>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
            External Reference Alignment
          </div>
        </div>
      </section>

      {/* Main Multi-Series Time-Series Plot */}
      <MultiSeriesChart
        data={windowedDataset}
        targetNodeId={effectiveTargetNodeId}
      />

      {/* =========================================================================
          SECTION 3: LOCATION-BASED NASA SATELLITE & WEATHER COMPARISON (PUNE AREA)
         ========================================================================= */}
      <section aria-label="Location-based NASA satellite comparison" style={{
        background: 'var(--bg-card)',
        border: '1.5px solid var(--sky-blue-smap)',
        borderRadius: '20px',
        padding: '1.5rem 1.75rem',
        boxShadow: 'var(--shadow-sm)',
        display: 'flex',
        flexDirection: 'column',
        gap: '1.25rem',
      }}>
        {/* Header & Location Controls */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              background: isDark ? 'rgba(77, 188, 235, 0.16)' : 'var(--sky-blue-light)',
              color: 'var(--sky-blue-smap)',
              padding: '3px 10px',
              borderRadius: '999px',
              fontSize: '0.7rem',
              fontWeight: 800,
              fontFamily: 'var(--font-mono)',
              marginBottom: '0.45rem',
            }}>
              <Satellite size={13} />
              <span>LIVE NASA POWER + SATELLITE SOIL WETNESS ({nasaContext?.coordinates?.description || 'Pune Area'})</span>
            </div>
            <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: 'var(--navy-dark)', fontFamily: 'var(--font-heading)' }}>
              Location-Based NASA Reference vs. Active Field Sensors
            </h3>
            <p style={{ margin: '3px 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              Fetches live NASA GEOS-IT / POWER satellite soil wetness &amp; weather for your exact area in Pune and compares against each ESP32 node.
            </p>
          </div>

          {/* Pune Area Selector, GPS, Custom Lat/Lon */}
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <MapPin size={14} color="var(--sky-blue-smap)" />
              <select
                aria-label="Select Pune area"
                value={selectedPuneArea}
                onChange={(e) => handleSelectPuneArea(e.target.value)}
                style={{
                  padding: '0.45rem 0.75rem',
                  borderRadius: '8px',
                  border: '1px solid var(--border-sand-gray)',
                  background: 'var(--bg-card-subtle)',
                  color: 'var(--navy-dark)',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {PUNE_AREAS.map(a => (
                  <option key={a.id} value={a.id}>{a.label}</option>
                ))}
                <option value="custom">Custom Coordinates</option>
              </select>
            </div>

            <button
              onClick={handleDetectGps}
              disabled={isLoadingNasa}
              style={{
                padding: '0.45rem 0.8rem',
                borderRadius: '8px',
                border: '1px solid var(--sky-blue-smap)',
                background: isDark ? 'rgba(77, 188, 235, 0.16)' : 'var(--sky-blue-light)',
                color: 'var(--sky-blue-smap)',
                fontSize: '0.76rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
              }}
            >
              <Navigation size={12} />
              <span>Detect My Area</span>
            </button>

            <input
              type="text"
              aria-label="Latitude"
              value={customLat}
              onChange={(e) => { setCustomLat(e.target.value); setSelectedPuneArea('custom'); }}
              style={{ width: '76px', padding: '0.42rem 0.5rem', borderRadius: '8px', border: '1px solid var(--border-sand-gray)', background: 'var(--bg-card-subtle)', color: 'var(--navy-dark)', fontSize: '0.75rem', fontFamily: 'var(--font-mono)' }}
              placeholder="Lat"
            />
            <input
              type="text"
              aria-label="Longitude"
              value={customLon}
              onChange={(e) => { setCustomLon(e.target.value); setSelectedPuneArea('custom'); }}
              style={{ width: '76px', padding: '0.42rem 0.5rem', borderRadius: '8px', border: '1px solid var(--border-sand-gray)', background: 'var(--bg-card-subtle)', color: 'var(--navy-dark)', fontSize: '0.75rem', fontFamily: 'var(--font-mono)' }}
              placeholder="Lon"
            />
            <button
              onClick={() => handleFetchCustomCoords(Number(customLat), Number(customLon))}
              disabled={isLoadingNasa}
              style={{
                padding: '0.45rem 0.8rem',
                borderRadius: '8px',
                border: 'none',
                background: 'var(--sky-blue-smap)',
                color: '#FFFFFF',
                fontSize: '0.76rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
              }}
            >
              <RefreshCw size={12} className={isLoadingNasa ? 'animate-spin' : ''} />
              <span>{isLoadingNasa ? 'Fetching...' : 'Fetch NASA'}</span>
            </button>
          </div>
        </div>

        {nasaError && (
          <div style={{ fontSize: '0.78rem', color: 'var(--earth-red-alert)', fontWeight: 600 }}>
            {nasaError}
          </div>
        )}

        {/* NASA Metrics Strip */}
        {nasaContext?.weather && (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
            gap: '0.85rem',
            fontFamily: 'var(--font-mono)',
          }}>
            <div style={{ background: 'var(--bg-card-subtle)', padding: '0.85rem 1rem', borderRadius: '12px', borderLeft: '3px solid var(--sky-blue-smap)' }}>
              <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>NASA Surface Moisture (0–5cm)</span>
              <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--sky-blue-smap)', marginTop: '2px' }}>
                {nasaContext.weather.nasa_surface_vwc != null ? `${nasaContext.weather.nasa_surface_vwc.toFixed(3)} m³/m³` : '--'}
              </div>
              <span style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>
                Wetness Index: {nasaContext.weather.surface_soil_wetness ?? '--'}
              </span>
            </div>

            <div style={{ background: 'var(--bg-card-subtle)', padding: '0.85rem 1rem', borderRadius: '12px', borderLeft: '3px solid var(--indigo-peer)' }}>
              <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>NASA Rootzone Moisture</span>
              <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--indigo-peer)', marginTop: '2px' }}>
                {nasaContext.weather.nasa_rootzone_vwc != null ? `${nasaContext.weather.nasa_rootzone_vwc.toFixed(3)} m³/m³` : '--'}
              </div>
              <span style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>
                Wetness Index: {nasaContext.weather.rootzone_soil_wetness ?? '--'}
              </span>
            </div>

            <div style={{ background: 'var(--bg-card-subtle)', padding: '0.85rem 1rem', borderRadius: '12px', borderLeft: '3px solid var(--terracotta-raw)' }}>
              <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Thermometer size={11} /> Air Temp &amp; Humidity
              </span>
              <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--navy-dark)', marginTop: '2px' }}>
                {nasaContext.weather.temperature_c ?? '--'}°C • {nasaContext.weather.relative_humidity_pct ?? '--'}%
              </div>
              <span style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>
                Elev: {nasaContext.weather.elevation_m != null ? `${Math.round(nasaContext.weather.elevation_m)} m` : '--'}
              </span>
            </div>

            <div style={{ background: 'var(--bg-card-subtle)', padding: '0.85rem 1rem', borderRadius: '12px', borderLeft: '3px solid var(--leaf-green-calibrated)' }}>
              <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <CloudRain size={11} /> Precipitation &amp; SMAP Status
              </span>
              <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--navy-dark)', marginTop: '2px' }}>
                {nasaContext.weather.precipitation_mm_day ?? 0} mm/day
              </div>
              <span style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>
                Obs: {nasaContext.weather.observation_date || '--'} • {nasaContext.smap?.product || 'SPL4SMGP'}
              </span>
            </div>
          </div>
        )}

        {/* Side-by-Side Sensor vs NASA Area Comparison */}
        {nasaContext?.weather?.nasa_surface_vwc != null && latestByActiveNode.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--navy-dark)', fontFamily: 'var(--font-heading)' }}>
              Sensor Comparison vs. NASA Surface Reference ({nasaContext.weather.nasa_surface_vwc.toFixed(3)} m³/m³ for {nasaContext.weather.location_label || 'Selected Area'}):
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '0.85rem' }}>
              {latestByActiveNode.map(rec => {
                const nasaVwc = nasaContext.weather.nasa_surface_vwc as number;
                const diff = rec.corrected_moisture_vwc - nasaVwc;
                const absDiff = Math.abs(diff);
                const statusLabel = absDiff <= 0.06
                  ? 'Aligned with NASA Area'
                  : absDiff <= 0.15
                    ? 'Moderate Local Divergence'
                    : 'Large Deviation vs NASA';
                const statusColor = absDiff <= 0.06
                  ? 'var(--leaf-green-calibrated)'
                  : absDiff <= 0.15
                    ? 'var(--mustard-amber-drift)'
                    : 'var(--earth-red-alert)';

                return (
                  <div
                    key={rec.node_id}
                    style={{
                      background: 'var(--bg-card-subtle)',
                      border: `1px solid ${absDiff > 0.15 ? 'rgba(235, 87, 87, 0.45)' : 'var(--border-sand-gray)'}`,
                      borderRadius: '12px',
                      padding: '0.85rem 1rem',
                      fontFamily: 'var(--font-mono)',
                      fontSize: '0.76rem',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                      <strong style={{ color: 'var(--navy-dark)', fontSize: '0.86rem' }}>{rec.node_id.toUpperCase()}</strong>
                      <span style={{ color: statusColor, fontWeight: 800, fontSize: '0.68rem' }}>{statusLabel}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                      <span>Sensor Calibrated:</span>
                      <strong style={{ color: 'var(--navy-dark)' }}>{rec.corrected_moisture_vwc.toFixed(3)} m³/m³</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                      <span>NASA Area Ref:</span>
                      <strong style={{ color: 'var(--sky-blue-smap)' }}>{nasaVwc.toFixed(3)} m³/m³</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px dashed var(--border-sand-gray)', paddingTop: '4px', marginTop: '4px' }}>
                      <span>Δ vs NASA:</span>
                      <strong style={{ color: statusColor }}>{diff >= 0 ? `+${diff.toFixed(3)}` : diff.toFixed(3)} m³/m³</strong>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Diagnostic & Meteorological Charts */}
      <DiagnosticCharts
        data={windowedDataset}
        targetNodeId={effectiveTargetNodeId}
      />
    </div>
  );
};
