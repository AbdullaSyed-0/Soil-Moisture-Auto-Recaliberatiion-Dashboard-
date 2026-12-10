import React, { useState, useEffect, useMemo } from 'react';
import { 
  CheckCircle2, 
  AlertTriangle, 
  ShieldCheck, 
  Globe, 
  ChevronDown, 
  ChevronUp, 
  Activity, 
  Play, 
  Pause,
  ExternalLink 
} from 'lucide-react';
import type { CanonicalTelemetry } from '../types/telemetry';
import { TelemetryApiClient, DEFAULT_API_CONFIG, type BackendNodeStatus, type BackendTelemetryRecord } from '../services/apiAdapter';
import { NodeDetailModal } from '../components/common/NodeDetailModal';

interface NodesViewProps {
  telemetryDataset?: CanonicalTelemetry[];
  selectedNodeId?: string;
  onSelectNode?: (nodeId: string) => void;
  theme?: 'light' | 'dark';
}

interface NodeCardData {
  id: string;
  name: string;
  role: string;
  status: 'healthy' | 'review';
  statusText: string;
  value: number; // m3/m3 or engineering sensor voltage
  confidence: number;
  updatedAgo: string;
  location: string;
  depth: string;
  isLivePhysicalNode?: boolean;
  raw_adc?: number | null;
  filtered_adc?: number | null;
  sensor_voltage_v?: number | null;
  total_readings?: number;
  last_seen?: string | null;
  // Priority 4 Drift Detection & Self-Calibration fields
  initial_moisture_vwc?: number | null;
  corrected_moisture_vwc?: number | null;
  peer_reference_vwc?: number | null;
  delta_peer?: number | null;
  drift_score?: number | null;
  drift_status?: 'normal' | 'suspected_drift' | 'manual_review';
  drift_type?: string | null;
  drift_magnitude?: number | null;
  manual_review_flag?: boolean;
  reason_code?: string | null;
  is_ambiguous?: boolean;
  peer_method?: string | null;
  offset_b_hat?: number | null;
  calibration_action?: string | null;
  recalibration_confidence?: number | null;
  smap_correlation?: number | null;
  variability_events_1h?: number | null;
  high_variability_500m_1h?: boolean;
  moist_dry_ratio?: number | null;
  ratio_exception_suppressed?: boolean;
  peers_changing_while_static?: boolean;
  peer_imputed_vwc?: number | null;
}

function mapBackendNodeToCard(
  existingNode: NodeCardData,
  backendNode: BackendNodeStatus,
  defaultConfidenceOnline: number
): NodeCardData {
  const latest = backendNode.latest_telemetry;
  const isOnline = backendNode.is_online;
  const sensorVal = latest ? latest.sensor_voltage_v : existingNode.value;
  const updatedText = backendNode.seconds_since_last_seen !== null
    ? `${backendNode.seconds_since_last_seen} sec ago`
    : 'Waiting for telemetry';

  const driftStatus = latest?.drift_status || (isOnline ? 'normal' : 'manual_review');
  const isHealthy = isOnline && (driftStatus === 'normal' || driftStatus === 'suspected_drift');
  const statusText = !isOnline
    ? 'Offline'
    : driftStatus === 'manual_review'
      ? 'Manual Review Required'
      : driftStatus === 'suspected_drift'
        ? 'Suspected Drift'
        : 'Healthy';

  return {
    ...existingNode,
    status: isHealthy ? 'healthy' : 'review',
    statusText,
    value: sensorVal,
    confidence: isOnline ? (latest?.confidence_score ?? defaultConfidenceOnline) : 0,
    updatedAgo: updatedText,
    raw_adc: latest ? latest.raw_adc : null,
    filtered_adc: latest ? latest.filtered_adc : null,
    sensor_voltage_v: latest ? latest.sensor_voltage_v : null,
    initial_moisture_vwc: latest?.initial_moisture_vwc,
    corrected_moisture_vwc: latest?.corrected_moisture_vwc,
    peer_reference_vwc: latest?.peer_reference_vwc,
    delta_peer: latest?.delta_peer,
    drift_score: latest?.drift_score,
    drift_status: latest?.drift_status,
    drift_type: latest?.drift_type,
    drift_magnitude: latest?.drift_magnitude,
    manual_review_flag: latest?.manual_review_flag,
    reason_code: latest?.reason_code,
    is_ambiguous: latest?.is_ambiguous,
    peer_method: latest?.peer_method,
    offset_b_hat: latest?.offset_b_hat,
    calibration_action: latest?.calibration_action,
    recalibration_confidence: latest?.recalibration_confidence,
    smap_correlation: latest?.smap_correlation,
    variability_events_1h: latest?.variability_events_1h,
    high_variability_500m_1h: latest?.high_variability_500m_1h,
    moist_dry_ratio: latest?.moist_dry_ratio,
    ratio_exception_suppressed: latest?.ratio_exception_suppressed,
    peers_changing_while_static: latest?.peers_changing_while_static,
    peer_imputed_vwc: latest?.peer_imputed_vwc,
    total_readings: backendNode.total_readings,
    last_seen: backendNode.last_seen,
    isLivePhysicalNode: true,
  };
}

const INITIAL_NODES: NodeCardData[] = [
  {
    id: 'node-1',
    name: 'Node 1',
    role: 'Coordinator (ESP32-C6)',
    status: 'healthy',
    statusText: 'Healthy',
    value: 0.231,
    confidence: 92,
    updatedAgo: '10 sec ago',
    location: 'Plot A • North Corner',
    depth: '15 cm',
    isLivePhysicalNode: true,
  },
  {
    id: 'node-2',
    name: 'Node 2',
    role: 'Router (ESP32-C6)',
    status: 'healthy',
    statusText: 'Healthy',
    value: 0.228,
    confidence: 89,
    updatedAgo: '18 sec ago',
    location: 'Plot A • Central Zone',
    depth: '15 cm',
    isLivePhysicalNode: true,
  },
  {
    id: 'node-3',
    name: 'Node 3',
    role: 'End device (ESP32-C6)',
    status: 'healthy',
    statusText: 'Healthy',
    value: 0.244,
    confidence: 90,
    updatedAgo: '15 sec ago',
    location: 'Plot A • South Incline',
    depth: '15 cm',
    isLivePhysicalNode: true,
  },
];

const EXTRA_NODES: NodeCardData[] = [
  {
    id: 'node-4',
    name: 'Node 4',
    role: 'Coordinator Backup',
    status: 'healthy',
    statusText: 'Healthy',
    value: 0.235,
    confidence: 91,
    updatedAgo: '12 sec ago',
    location: 'Plot B • East Border',
    depth: '30 cm (Deep Root)',
  },
  {
    id: 'node-5',
    name: 'Node 5',
    role: 'Router Sub-Mesh',
    status: 'healthy',
    statusText: 'Healthy',
    value: 0.219,
    confidence: 88,
    updatedAgo: '15 sec ago',
    location: 'Plot B • Irrigation Canal',
    depth: '10 cm (Topsoil)',
  },
  {
    id: 'node-6',
    name: 'Node 6',
    role: 'End device',
    status: 'review',
    statusText: 'Verification recommended',
    value: 0.252,
    confidence: 76,
    updatedAgo: '30 sec ago',
    location: 'Plot B • Clay Horizon',
    depth: '20 cm (Saline Layer)',
  },
];

export const NodesView: React.FC<NodesViewProps> = ({
  selectedNodeId = 'node-1',
  onSelectNode = () => {},
  theme = 'light',
}) => {
  const [activeNode, setActiveNode] = useState<string>(selectedNodeId);
  const [showMore, setShowMore] = useState<boolean>(false);
  const [activeGraphTab, setActiveGraphTab] = useState<'raw' | 'peer' | 'context'>('raw');
  const [isLiveStreaming, setIsLiveStreaming] = useState<boolean>(true);
  const [inspectingNode, setInspectingNode] = useState<NodeCardData | null>(null);
  const [experimentCase, setExperimentCase] = useState<string>('outdoor_similar');
  
  // Real-time node card states
  const [nodesList, setNodesList] = useState<NodeCardData[]>(INITIAL_NODES);
  const [extraNodesList] = useState<NodeCardData[]>(EXTRA_NODES);

  // Live NODE_01, NODE_02 & NODE_03 backend states
  const [liveNode1Status, setLiveNode1Status] = useState<BackendNodeStatus | null>(null);
  const [liveNode1History, setLiveNode1History] = useState<BackendTelemetryRecord[]>([]);

  const [liveNode2Status, setLiveNode2Status] = useState<BackendNodeStatus | null>(null);
  const [liveNode2History, setLiveNode2History] = useState<BackendTelemetryRecord[]>([]);

  const [liveNode3Status, setLiveNode3Status] = useState<BackendNodeStatus | null>(null);
  const [liveNode3History, setLiveNode3History] = useState<BackendTelemetryRecord[]>([]);

  // External Environmental Context (NASA POWER & SMAP)
  const [externalContext, setExternalContext] = useState<any>(null);

  // Time-series graph data for the selected node
  const [graphData, setGraphData] = useState([
    { time: '00:00', initial: 0.175, peer: 0.191, corrected: 0.228 },
    { time: '04:00', initial: 0.187, peer: 0.204, corrected: 0.205 },
    { time: '08:00', initial: 0.189, peer: 0.212, corrected: 0.224 },
    { time: '12:00', initial: 0.201, peer: 0.214, corrected: 0.198 },
    { time: '16:00', initial: 0.228, peer: 0.229, corrected: 0.204 },
    { time: '20:00', initial: 0.274, peer: 0.248, corrected: 0.234 },
    { time: '24:00', initial: 0.289, peer: 0.251, corrected: 0.244 },
  ]);

  const apiClient = useMemo(() => new TelemetryApiClient(DEFAULT_API_CONFIG), []);

  // 1. Fetch real physical telemetry from backend for NODE_01, NODE_02, and NODE_03
  useEffect(() => {
    if (!isLiveStreaming) return;

    let isMounted = true;
    let inFlight = false;

    const fetchLivePhysicalNodes = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const allNodesRes = await apiClient.fetchAllNodes();
        if (!isMounted) return;

        if (allNodesRes.success && allNodesRes.nodes) {
          const byId: Record<string, BackendNodeStatus> = {};
          allNodesRes.nodes.forEach((n) => {
            byId[n.node_id] = n;
          });

          const n1 = byId['NODE_01'];
          if (n1) {
            setLiveNode1Status(n1);
            setNodesList(prev => prev.map(node => node.id === 'node-1' ? mapBackendNodeToCard(node, n1, 94) : node));
          }
          const n2 = byId['NODE_02'];
          if (n2) {
            setLiveNode2Status(n2);
            setNodesList(prev => prev.map(node => node.id === 'node-2' ? mapBackendNodeToCard(node, n2, 91) : node));
          }
          const n3 = byId['NODE_03'];
          if (n3) {
            setLiveNode3Status(n3);
            setNodesList(prev => prev.map(node => node.id === 'node-3' ? mapBackendNodeToCard(node, n3, 93) : node));
          }
        }

        const [history1Res, history2Res, history3Res] = await Promise.all([
          apiClient.fetchNodeHistory('NODE_01', 50),
          apiClient.fetchNodeHistory('NODE_02', 50),
          apiClient.fetchNodeHistory('NODE_03', 50),
        ]);
        if (!isMounted) return;

        if (history1Res.success && history1Res.history && history1Res.history.length > 0) {
          setLiveNode1History(history1Res.history);
        }
        if (history2Res.success && history2Res.history && history2Res.history.length > 0) {
          setLiveNode2History(history2Res.history);
        }
        if (history3Res.success && history3Res.history && history3Res.history.length > 0) {
          setLiveNode3History(history3Res.history);
        }
      } catch (err) {
        console.warn('[NodesView] Failed polling backend:', err);
      } finally {
        inFlight = false;
      }
    };

    // Initial fetch
    fetchLivePhysicalNodes();

    // Poll interval (every 1.0 second to stay synchronized with Visuals page)
    const interval = setInterval(fetchLivePhysicalNodes, 1000);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [apiClient, isLiveStreaming]);

  // Fetch external weather & satellite context (NASA POWER) once + every 60s
  useEffect(() => {
    let isMounted = true;
    const loadExt = async () => {
      try {
        const extRes = await apiClient.fetchExternalContext();
        if (isMounted && extRes.success && extRes.data) {
          setExternalContext(extRes.data);
        }
      } catch (_) {}
    };
    loadExt();
    const extInterval = setInterval(loadExt, 60000);
    return () => {
      isMounted = false;
      clearInterval(extInterval);
    };
  }, [apiClient]);

  // 2. Map live telemetry to graph data when Node 1, Node 2, or Node 3 is selected
  useEffect(() => {
    const isNode1 = activeNode === 'node-1';
    const isNode2 = activeNode === 'node-2';
    const isNode3 = activeNode === 'node-3';
    const targetHistory = isNode1 ? liveNode1History : isNode2 ? liveNode2History : isNode3 ? liveNode3History : null;

    if (targetHistory && targetHistory.length >= 2) {
      const chronological = [...targetHistory].reverse();
      
      const mappedPoints = chronological.map((rec) => {
        const d = new Date(rec.received_at || Date.now());
        const timeStr = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
        
        const voltage = rec.sensor_voltage_v;
        const rawV = (rec.raw_adc / 4095) * 3.3;
        const filtV = (rec.filtered_adc / 4095) * 3.3;

        if (activeGraphTab === 'peer') {
          // Tab 2: Volumetric Moisture Content (m³/m³)
          // In-situ capacitive calibration curve: air ~2.8V -> 0.02, water ~1.1V -> 0.45
          const rawVwc = Math.max(0.02, Math.min(0.48, +(0.45 - (rawV - 1.1) * 0.25).toFixed(3)));
          const filtVwc = Math.max(0.02, Math.min(0.48, +(0.45 - (filtV - 1.1) * 0.25).toFixed(3)));
          const calibVwc = Math.max(0.02, Math.min(0.48, +(0.45 - (voltage - 1.1) * 0.25).toFixed(3)));

          return {
            time: timeStr,
            initial: rawVwc,
            peer: filtVwc,
            corrected: calibVwc,
          };
        } else if (activeGraphTab === 'context') {
          // Tab 3: Comparative Node 1 vs Node 2 View
          const otherHistory = isNode1 ? liveNode2History : liveNode1History;
          const otherLatest = otherHistory && otherHistory.length > 0 ? otherHistory[0].sensor_voltage_v : voltage;
          const peerMid = +((voltage + otherLatest) / 2).toFixed(3);

          return {
            time: timeStr,
            initial: +voltage.toFixed(3),
            peer: peerMid,
            corrected: +otherLatest.toFixed(3),
          };
        } else {
          // Tab 1: 'raw' - Measured Sensor Voltage & 12-Bit ADC Filtering (V)
          return {
            time: timeStr,
            initial: +rawV.toFixed(3),
            peer: +filtV.toFixed(3),
            corrected: +voltage.toFixed(3),
          };
        }
      });

      if (mappedPoints.length > 0) {
        setGraphData(mappedPoints);
      }
    }
  }, [activeNode, liveNode1History, liveNode2History, liveNode3History, activeGraphTab]);


  const handleNodeClick = (node: NodeCardData) => {
    setActiveNode(node.id);
    onSelectNode(node.id);
    setInspectingNode(node);
  };

  const inspectingLiveStatus = useMemo(() => {
    if (!inspectingNode) return null;
    if (inspectingNode.id === 'node-1') return liveNode1Status;
    if (inspectingNode.id === 'node-2') return liveNode2Status;
    if (inspectingNode.id === 'node-3') return liveNode3Status;
    return null;
  }, [inspectingNode, liveNode1Status, liveNode2Status, liveNode3Status]);

  const inspectingHistory = useMemo(() => {
    if (!inspectingNode) return [];
    if (inspectingNode.id === 'node-1') return liveNode1History;
    if (inspectingNode.id === 'node-2') return liveNode2History;
    if (inspectingNode.id === 'node-3') return liveNode3History;
    return [];
  }, [inspectingNode, liveNode1History, liveNode2History, liveNode3History]);

  const selectedNodeObj = [...nodesList, ...extraNodesList].find(n => n.id === activeNode) || nodesList[0];
  const allDisplayNodes = showMore ? [...nodesList, ...extraNodesList] : nodesList;
  const isDark = theme === 'dark';

  // Compute live online stats
  const isNode1Online = liveNode1Status?.is_online ?? false;
  const isNode2Online = liveNode2Status?.is_online ?? false;
  const isNode3Online = liveNode3Status?.is_online ?? false;
  const onlineCount = (isNode1Online ? 1 : 0) + (isNode2Online ? 1 : 0) + (isNode3Online ? 1 : 0);
  const anyOnline = isNode1Online || isNode2Online || isNode3Online;
  const allOnline = isNode1Online && isNode2Online && isNode3Online;
  const highConfidenceCount = nodesList.filter(n => n.confidence >= 80).length;

  // SVG Chart Geometry calculations
  const svgWidth = 900;
  const svgHeight = 280;
  const padding = { top: 40, right: 180, bottom: 45, left: 60 };
  const chartW = svgWidth - padding.left - padding.right;
  const chartH = svgHeight - padding.top - padding.bottom;

  // Y scale: dynamically scale based on data
  const yValues = graphData.flatMap(d => [d.initial, d.peer, d.corrected]);
  const dataMin = Math.min(...yValues);
  const dataMax = Math.max(...yValues);
  const minY = Math.max(0, Math.floor((dataMin - 0.05) * 10) / 10);
  const maxY = Math.ceil((dataMax + 0.05) * 10) / 10 || 0.35;

  const getY = (val: number) => {
    const range = (maxY - minY) || 0.2;
    return padding.top + chartH - ((val - minY) / range) * chartH;
  };
  const getX = (idx: number) => padding.left + (idx / Math.max(1, graphData.length - 1)) * chartW;

  // Build SVG path strings with smooth bezier curves
  const buildSmoothPath = (key: 'initial' | 'peer' | 'corrected') => {
    return graphData.reduce((acc, point, i, arr) => {
      const x = getX(i);
      const y = getY(point[key]);
      if (i === 0) return `M ${x} ${y}`;
      const prevX = getX(i - 1);
      const prevY = getY(arr[i - 1][key]);
      const cp1x = prevX + (x - prevX) / 2;
      const cp1y = prevY;
      const cp2x = prevX + (x - prevX) / 2;
      const cp2y = y;
      return `${acc} C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${x} ${y}`;
    }, '');
  };

  const initialPath = buildSmoothPath('initial');
  const peerPath = buildSmoothPath('peer');
  const correctedPath = buildSmoothPath('corrected');

  const latestPoint = graphData[graphData.length - 1] || { time: '00:00', initial: 0.2, peer: 0.2, corrected: 0.231 };
  const latestX = getX(graphData.length - 1);
  const latestY = getY(latestPoint.corrected);

  return (
    <div style={{ maxWidth: '1440px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '2.5rem' }}>
      
      {/* =========================================================================
          SECTION 1: PAGE TITLE & TOP 4 METRIC STATUS BOXES (IMAGE 1)
          "See the Real Time Changes in Sensor Values"
         ========================================================================= */}
      <div>
        {/* Top Header */}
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
              background: isDark ? 'rgba(69, 186, 130, 0.15)' : 'var(--leaf-green-light)',
              color: 'var(--leaf-green-calibrated)',
              padding: '0.3rem 0.8rem',
              borderRadius: '20px',
              fontSize: '0.76rem',
              fontWeight: 700,
              fontFamily: 'var(--font-mono)',
              marginBottom: '0.5rem',
            }}>
              <Activity size={14} />
              <span>LIVE PHYSICAL MESH INGESTION</span>
            </div>
            <h1 style={{
              fontSize: 'clamp(1.85rem, 3vw, 2.4rem)',
              fontWeight: 800,
              fontFamily: 'var(--font-heading)',
              color: 'var(--navy-dark)',
              letterSpacing: '-0.03em',
              margin: 0,
            }}>
              See the Real Time Changes in Sensor Values
            </h1>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginTop: '0.35rem', margin: 0 }}>
              Live telemetry monitoring from physical ESP32-C6 hardware (NODE_01 & NODE_02), 12-bit ADC ingestion, and real-time node state.
            </p>
          </div>

          {/* Real-time Streaming Indicator & Toggle */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <select
              aria-label="Experiment calibration case"
              value={experimentCase}
              onChange={async (e) => {
                const nextCase = e.target.value;
                setExperimentCase(nextCase);
                await apiClient.updateDriftConfig({ experimentCase: nextCase });
              }}
              style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--border-sand-gray)',
                padding: '0.5rem 0.75rem',
                borderRadius: '10px',
                fontSize: '0.78rem',
                fontWeight: 600,
                color: 'var(--navy-dark)',
                cursor: 'pointer',
                boxShadow: 'var(--shadow-sm)',
              }}
            >
              <option value="outdoor_similar">Outdoor (3+ Similar Soil + SMAP)</option>
              <option value="outdoor_distinct">Outdoor (Distinct Soil • Flag Only)</option>
              <option value="lab_same_soil">Lab Test (Same Soil • Peer Only)</option>
              <option value="lab_diff_soil">Lab Test (Different Soils • No Peer)</option>
              <option value="transported">Transported Soil Samples (No SMAP)</option>
              <option value="injected_fault">Injected Fault Verification Test</option>
            </select>

            <button
              onClick={() => setIsLiveStreaming(!isLiveStreaming)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                background: 'var(--bg-card)',
                border: '1px solid var(--border-sand-gray)',
                padding: '0.5rem 0.95rem',
                borderRadius: '10px',
                fontSize: '0.8rem',
                fontWeight: 600,
                color: 'var(--navy-dark)',
                cursor: 'pointer',
                boxShadow: 'var(--shadow-sm)',
                transition: 'all 0.2s ease',
              }}
            >
              {isLiveStreaming ? <Pause size={14} color="var(--terracotta-raw)" /> : <Play size={14} color="var(--leaf-green-calibrated)" />}
              <span>{isLiveStreaming ? 'Pause Polling' : 'Resume Polling'}</span>
            </button>

            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              background: (isNode1Online || isNode2Online)
                ? (isDark ? 'rgba(69, 186, 130, 0.15)' : 'var(--leaf-green-light)') 
                : (isDark ? 'rgba(217, 154, 24, 0.15)' : 'var(--mustard-amber-light)'),
              border: `1px solid ${(isNode1Online || isNode2Online) ? 'rgba(69, 186, 130, 0.35)' : 'var(--border-sand-gray)'}`,
              padding: '0.5rem 0.95rem',
              borderRadius: '10px',
              fontSize: '0.8rem',
              fontWeight: 700,
              fontFamily: 'var(--font-mono)',
              color: anyOnline ? 'var(--leaf-green-calibrated)' : 'var(--mustard-amber-drift)',
            }}>
              <span style={{
                width: '8px',
                height: '8px',
                borderRadius: '50%',
                background: allOnline ? 'var(--leaf-green-calibrated)' : anyOnline ? 'var(--leaf-green-calibrated)' : 'var(--mustard-amber-drift)',
                boxShadow: anyOnline ? '0 0 8px var(--leaf-green-calibrated)' : 'none',
              }} />
              <span>
                {allOnline ? 'ALL 3 NODES ONLINE' : `${onlineCount}/3 NODES ONLINE`}
              </span>
            </div>
          </div>
        </div>

        {/* 4 Horizontally Aligned Status Boxes (Exact from Image 1) */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
          gap: '1.25rem',
        }}>
          
          {/* Box 1: Nodes Online */}
          <div style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-sand-gray)',
            borderRadius: '16px',
            padding: '1.25rem 1.4rem',
            boxShadow: 'var(--shadow-sm)',
            display: 'flex',
            alignItems: 'center',
            gap: '1rem',
            transition: 'all 0.2s ease',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.borderColor = 'var(--leaf-green-calibrated)';
            e.currentTarget.style.transform = 'translateY(-2px)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.borderColor = 'var(--border-sand-gray)';
            e.currentTarget.style.transform = 'translateY(0)';
          }}
          >
            <div style={{
              width: '42px',
              height: '42px',
              borderRadius: '50%',
              background: isDark ? 'rgba(69, 186, 130, 0.18)' : 'var(--leaf-green-light)',
              color: 'var(--leaf-green-calibrated)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}>
              <CheckCircle2 size={22} />
            </div>
            <div>
              <h4 style={{ fontSize: '0.98rem', fontWeight: 700, color: 'var(--navy-dark)', margin: '0 0 2px', fontFamily: 'var(--font-heading)' }}>
                {onlineCount}/3 Nodes Online
              </h4>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', margin: 0 }}>
                {allOnline 
                  ? 'All 3 ESP32-C6 physical ADCs live' 
                  : `${onlineCount} physical node${onlineCount === 1 ? '' : 's'} streaming ADC`}
              </p>
            </div>
          </div>

          {/* Box 2: Review / Pending status */}
          <div style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-sand-gray)',
            borderRadius: '16px',
            padding: '1.25rem 1.4rem',
            boxShadow: 'var(--shadow-sm)',
            display: 'flex',
            alignItems: 'center',
            gap: '1rem',
            transition: 'all 0.2s ease',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.borderColor = 'var(--mustard-amber-drift)';
            e.currentTarget.style.transform = 'translateY(-2px)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.borderColor = 'var(--border-sand-gray)';
            e.currentTarget.style.transform = 'translateY(0)';
          }}
          >
            <div style={{
              width: '42px',
              height: '42px',
              borderRadius: '50%',
              background: isDark ? 'rgba(245, 184, 56, 0.18)' : 'var(--mustard-amber-light)',
              color: 'var(--mustard-amber-drift)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}>
              <AlertTriangle size={22} />
            </div>
            <div>
              <h4 style={{ fontSize: '0.98rem', fontWeight: 700, color: 'var(--navy-dark)', margin: '0 0 2px', fontFamily: 'var(--font-heading)' }}>
                {3 - onlineCount > 0 ? `${3 - onlineCount} Needs Review` : '0 Needs Review'}
              </h4>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', margin: 0 }}>
                {3 - onlineCount > 0 ? `${3 - onlineCount} node(s) awaiting telemetry` : 'All physical nodes healthy'}
              </p>
            </div>
          </div>

          {/* Box 3: 2/3 High Confidence */}
          <div style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-sand-gray)',
            borderRadius: '16px',
            padding: '1.25rem 1.4rem',
            boxShadow: 'var(--shadow-sm)',
            display: 'flex',
            alignItems: 'center',
            gap: '1rem',
            transition: 'all 0.2s ease',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.borderColor = 'var(--indigo-peer)';
            e.currentTarget.style.transform = 'translateY(-2px)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.borderColor = 'var(--border-sand-gray)';
            e.currentTarget.style.transform = 'translateY(0)';
          }}
          >
            <div style={{
              width: '42px',
              height: '42px',
              borderRadius: '50%',
              background: isDark ? 'rgba(110, 145, 218, 0.18)' : 'var(--indigo-peer-light)',
              color: 'var(--indigo-peer)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}>
              <ShieldCheck size={22} />
            </div>
            <div>
              <h4 style={{ fontSize: '0.98rem', fontWeight: 700, color: 'var(--navy-dark)', margin: '0 0 2px', fontFamily: 'var(--font-heading)' }}>
                {highConfidenceCount}/3 High Confidence
              </h4>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', margin: 0 }}>
                Confidence ≥ 80%
              </p>
            </div>
          </div>

          {/* Box 4: External Context Synced */}
          <div style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-sand-gray)',
            borderRadius: '16px',
            padding: '1.25rem 1.4rem',
            boxShadow: 'var(--shadow-sm)',
            display: 'flex',
            alignItems: 'center',
            gap: '1rem',
            transition: 'all 0.2s ease',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.borderColor = 'var(--sky-blue-smap)';
            e.currentTarget.style.transform = 'translateY(-2px)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.borderColor = 'var(--border-sand-gray)';
            e.currentTarget.style.transform = 'translateY(0)';
          }}
          >
            <div style={{
              width: '42px',
              height: '42px',
              borderRadius: '50%',
              background: isDark ? 'rgba(77, 188, 235, 0.18)' : 'var(--sky-blue-light)',
              color: 'var(--sky-blue-smap)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}>
              <Globe size={22} />
            </div>
            <div>
              {(() => {
                const weather = externalContext?.weather;
                const isStaleObs = weather ? (weather.is_observation_stale ?? ((weather.observation_age_days ?? 0) > 2)) : false;
                const obsDate = weather?.observation_date || '--';
                const obsAge = weather?.observation_age_days != null ? ` (${weather.observation_age_days}d lag)` : '';
                const fetchTime = weather?.retrieved_at_utc 
                  ? new Date(weather.retrieved_at_utc).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
                  : '--';

                return (
                  <>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <h4 style={{ fontSize: '0.98rem', fontWeight: 700, color: 'var(--navy-dark)', margin: '0', fontFamily: 'var(--font-heading)' }}>
                        NASA POWER Weather Context
                      </h4>
                      <span style={{
                        fontSize: '0.62rem',
                        fontFamily: 'var(--font-mono)',
                        fontWeight: 700,
                        padding: '1px 5px',
                        borderRadius: '4px',
                        background: isStaleObs ? 'var(--mustard-amber-light)' : (weather ? 'var(--leaf-green-light)' : 'var(--bg-card-subtle)'),
                        color: isStaleObs ? 'var(--mustard-amber-drift)' : (weather ? 'var(--leaf-green-calibrated)' : 'var(--text-muted)'),
                      }}>
                        {weather ? (isStaleObs ? 'STALE OBSERVATION' : 'FRESH OBSERVATION') : 'SYNCING'}
                      </span>
                    </div>

                    <p style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', margin: '2px 0 0', fontFamily: 'var(--font-mono)' }}>
                      {weather?.temperature_c !== undefined 
                        ? `${weather.temperature_c}°C • Rain: ${weather.precipitation_mm_day || 0} mm/day • RH: ${weather.relative_humidity_pct || '--'}%`
                        : 'Palouse Site (46.78°N, -117.08°W)'}
                    </p>

                    <div style={{ fontSize: '0.69rem', color: 'var(--text-secondary)', marginTop: '2px', fontFamily: 'var(--font-mono)' }}>
                      Observed: <strong>{obsDate}</strong>{obsAge} • Fetched: <strong>{fetchTime}</strong>
                    </div>
                  </>
                );
              })()}
            </div>
          </div>

        </div>
      </div>


      {/* =========================================================================
          SECTION 2: FIELD SENSOR STATUS - 3 EQUAL BOXES (IMAGE 2)
          Node 1 & Node 2 display live physical telemetry from ESP32-C6 via Express Backend
         ========================================================================= */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
          <div>
            <h2 style={{
              fontSize: '1.4rem',
              fontWeight: 800,
              fontFamily: 'var(--font-heading)',
              color: 'var(--navy-dark)',
              margin: 0,
            }}>
              Field Sensor Status
            </h2>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '2px', margin: 0 }}>
              Click any node card to focus and plot its real-time reliability trajectory below.
            </p>
          </div>

          <span style={{ fontSize: '0.75rem', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
            Showing {allDisplayNodes.length} nodes
          </span>
        </div>

        {/* 3 Horizontally Equally Sized Boxes Grid */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: '1.5rem',
        }}>
          {allDisplayNodes.map((node) => {
            const isSelected = activeNode === node.id;
            const isPhysicalLive = !!node.isLivePhysicalNode;
            const isNodeOnline = isPhysicalLive 
              ? (node.id === 'node-1' 
                  ? (liveNode1Status?.is_online ?? false) 
                  : node.id === 'node-2' 
                    ? (liveNode2Status?.is_online ?? false) 
                    : (liveNode3Status?.is_online ?? false))
              : true;
            const isHealthy = isNodeOnline && node.status === 'healthy';

            return (
              <div
                key={node.id}
                onClick={() => handleNodeClick(node)}
                style={{
                  background: 'var(--bg-card)',
                  border: isSelected 
                    ? '2px solid var(--indigo-peer)' 
                    : !isHealthy 
                      ? '1.5px solid rgba(217, 154, 24, 0.4)' 
                      : '1px solid var(--border-sand-gray)',
                  borderRadius: '20px',
                  padding: '1.6rem 1.75rem',
                  boxShadow: isSelected ? 'var(--shadow-md)' : 'var(--shadow-sm)',
                  cursor: 'pointer',
                  transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
                  position: 'relative',
                  overflow: 'hidden',
                }}
                onMouseEnter={(e) => {
                  if (!isSelected) {
                    e.currentTarget.style.transform = 'translateY(-4px)';
                    e.currentTarget.style.boxShadow = 'var(--shadow-md)';
                  }
                }}
                onMouseLeave={(e) => {
                  if (!isSelected) {
                    e.currentTarget.style.transform = 'translateY(0)';
                    e.currentTarget.style.boxShadow = 'var(--shadow-sm)';
                  }
                }}
              >
                {/* Active Selection Outline Accent */}
                {isSelected && (
                  <div style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    height: '4px',
                    background: 'linear-gradient(90deg, var(--leaf-green-calibrated), var(--indigo-peer))',
                  }} />
                )}

                {/* Top Row: Icon + Node Name & Subtitle */}
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.85rem', marginBottom: '1rem' }}>
                  <div style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '50%',
                    background: isHealthy 
                      ? (isDark ? 'rgba(69, 186, 130, 0.18)' : 'var(--leaf-green-light)') 
                      : (isDark ? 'rgba(245, 184, 56, 0.18)' : 'var(--mustard-amber-light)'),
                    color: isHealthy ? 'var(--leaf-green-calibrated)' : 'var(--mustard-amber-drift)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    marginTop: '2px',
                  }}>
                    {isHealthy ? <CheckCircle2 size={20} /> : <AlertTriangle size={20} />}
                  </div>

                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--navy-dark)', fontFamily: 'var(--font-heading)', margin: 0 }}>
                        {node.name}
                      </h3>
                      {isPhysicalLive && (
                        <span style={{
                          fontSize: '0.65rem',
                          fontFamily: 'var(--font-mono)',
                          fontWeight: 700,
                          background: !isNodeOnline
                            ? 'var(--bg-card-subtle)'
                            : isHealthy ? 'var(--leaf-green-light)' : 'var(--mustard-amber-light)',
                          color: !isNodeOnline
                            ? 'var(--text-muted)'
                            : isHealthy ? 'var(--leaf-green-calibrated)' : 'var(--mustard-amber-drift)',
                          padding: '2px 6px',
                          borderRadius: '4px',
                          border: !isNodeOnline
                            ? '1px solid var(--border-sand-gray)'
                            : '1px solid rgba(69, 186, 130, 0.3)',
                        }}>
                          {isNodeOnline ? 'ESP32-C6 LIVE' : 'ESP32-C6 OFFLINE'}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                      {node.role}
                    </div>
                  </div>
                </div>

                {/* Status Pill Badge (Dynamic Priority 4 States) */}
                <div style={{ marginBottom: '1rem' }}>
                  {!isNodeOnline ? (
                    <span style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      background: 'var(--bg-card-subtle)',
                      border: '1px solid var(--border-sand-gray)',
                      color: 'var(--text-muted)',
                      padding: '4px 10px',
                      borderRadius: '16px',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                    }}>
                      <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: 'var(--text-muted)' }} />
                      <span>Offline (Waiting for packet)</span>
                    </span>
                  ) : node.manual_review_flag ? (
                    <span style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      background: isDark ? 'rgba(179, 58, 58, 0.18)' : 'var(--earth-red-light)',
                      border: '1px solid rgba(179, 58, 58, 0.45)',
                      color: 'var(--earth-red-alert)',
                      padding: '4px 10px',
                      borderRadius: '16px',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                    }}>
                      <AlertTriangle size={13} />
                      <span>{node.is_ambiguous ? 'Manual Review (Ambiguous Pair)' : 'Manual Review Required'}</span>
                    </span>
                  ) : node.drift_status === 'suspected_drift' ? (
                    <span style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      background: isDark ? 'rgba(245, 184, 56, 0.15)' : 'var(--mustard-amber-light)',
                      border: '1px solid rgba(217, 154, 24, 0.45)',
                      color: 'var(--mustard-amber-drift)',
                      padding: '4px 10px',
                      borderRadius: '16px',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                    }}>
                      <span>⚡</span>
                      <span>Suspected Drift (Score: {node.drift_score?.toFixed(2) ?? '0.4+'})</span>
                    </span>
                  ) : isHealthy ? (
                    <span style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      background: isDark ? 'rgba(69, 186, 130, 0.12)' : 'var(--leaf-green-light)',
                      border: '1px solid rgba(69, 186, 130, 0.35)',
                      color: 'var(--leaf-green-calibrated)',
                      padding: '4px 10px',
                      borderRadius: '16px',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                    }}>
                      <span>🌿</span>
                      <span>Normal Operation</span>
                    </span>
                  ) : (
                    <span style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      background: 'var(--bg-card-subtle)',
                      border: '1px solid var(--border-sand-gray)',
                      color: 'var(--text-muted)',
                      padding: '4px 10px',
                      borderRadius: '16px',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                    }}>
                      <span>Offline / Waiting</span>
                    </span>
                  )}
                </div>

                {/* Big Primary Metric Value */}
                <div style={{ marginBottom: isPhysicalLive ? '0.35rem' : '0.5rem' }}>
                  <span style={{
                    fontSize: '1.9rem',
                    fontWeight: 800,
                    fontFamily: 'var(--font-mono)',
                    color: 'var(--navy-dark)',
                    letterSpacing: '-0.02em',
                  }}>
                    {node.value.toFixed(3)}
                  </span>
                  <span style={{ fontSize: '1rem', color: 'var(--navy-dark)', fontWeight: 600, marginLeft: '6px' }}>
                    {isPhysicalLive ? 'V' : 'm³/m³'}
                  </span>
                </div>

                {/* Estimated Volumetric Water Content badge for live hardware */}
                {isPhysicalLive && node.sensor_voltage_v !== undefined && node.sensor_voltage_v !== null && (
                  <div style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    fontSize: '0.74rem',
                    fontFamily: 'var(--font-mono)',
                    color: 'var(--leaf-green-calibrated)',
                    background: isDark ? 'rgba(69, 186, 130, 0.12)' : 'var(--leaf-green-light)',
                    padding: '2px 8px',
                    borderRadius: '6px',
                    marginBottom: '0.45rem',
                    fontWeight: 700,
                  }}>
                    <span>💧 Est. Moisture:</span>
                    <span>{node.initial_moisture_vwc !== undefined && node.initial_moisture_vwc !== null ? `${node.initial_moisture_vwc.toFixed(3)} m³/m³` : `${Math.max(0.02, Math.min(0.48, +(0.45 - (node.sensor_voltage_v - 1.1) * 0.25).toFixed(3)))} m³/m³`}</span>
                  </div>
                )}

                {/* Priority 4: Discrepancy & Peer Reference */}
                {isPhysicalLive && node.delta_peer !== undefined && node.delta_peer !== null && (
                  <div style={{
                    fontSize: '0.72rem',
                    fontFamily: 'var(--font-mono)',
                    color: Math.abs(node.delta_peer) >= 0.05 ? 'var(--mustard-amber-drift)' : 'var(--text-secondary)',
                    background: 'var(--bg-card-subtle)',
                    padding: '3px 8px',
                    borderRadius: '6px',
                    marginBottom: '0.45rem',
                    display: 'flex',
                    justifyContent: 'space-between',
                  }}>
                    <span>Peer Ref: <strong>{node.peer_reference_vwc != null ? `${node.peer_reference_vwc.toFixed(3)} m³/m³` : 'N/A'}</strong></span>
                    <span>Δ Peer: <strong>{node.delta_peer > 0 ? `+${node.delta_peer.toFixed(3)}` : node.delta_peer.toFixed(3)}</strong></span>
                  </div>
                )}

                {/* Ambiguous 2-node discrepancy notice */}
                {isPhysicalLive && isNodeOnline && node.is_ambiguous && Math.abs(node.delta_peer || 0) >= 0.05 && (
                  <div style={{
                    fontSize: '0.67rem',
                    fontFamily: 'var(--font-heading)',
                    color: 'var(--earth-red-alert)',
                    background: isDark ? 'rgba(179, 58, 58, 0.15)' : 'var(--earth-red-light)',
                    padding: '3px 6px',
                    borderRadius: '4px',
                    marginBottom: '0.55rem',
                    fontWeight: 600,
                    lineHeight: 1.25,
                  }}>
                    Ambiguous 2-Node Discrepancy: Both nodes differ by ≥ 0.05 m³/m³. Neither node is auto-corrected without 3rd peer consensus or lab ground truth.
                  </div>
                )}

                {/* Exception 5a: >5 Variable drifts within 500m in 1 hr */}
                {isPhysicalLive && isNodeOnline && node.high_variability_500m_1h && (
                  <div style={{
                    fontSize: '0.68rem',
                    fontFamily: 'var(--font-heading)',
                    color: 'var(--earth-red-alert)',
                    background: isDark ? 'rgba(179, 58, 58, 0.18)' : 'var(--earth-red-light)',
                    padding: '4px 7px',
                    borderRadius: '6px',
                    marginBottom: '0.5rem',
                    fontWeight: 700,
                    lineHeight: 1.25,
                  }}>
                    Manual Checkup Required: {node.variability_events_1h} drift shifts (&gt;5) within 500 m in 1 hr.
                  </div>
                )}

                {/* Exception 5b: Static probe while peers change -> show peer-imputed comparison */}
                {isPhysicalLive && isNodeOnline && node.peers_changing_while_static && (
                  <div style={{
                    fontSize: '0.68rem',
                    fontFamily: 'var(--font-mono)',
                    color: 'var(--mustard-amber-drift)',
                    background: isDark ? 'rgba(245, 184, 56, 0.16)' : 'var(--mustard-amber-light)',
                    padding: '4px 7px',
                    borderRadius: '6px',
                    marginBottom: '0.5rem',
                    fontWeight: 700,
                    lineHeight: 1.25,
                  }}>
                    Static Probe vs Changing Peers: Peer Imputed VWC = {node.peer_imputed_vwc?.toFixed(3) ?? '--'} m³/m³ (Inspect probe)
                  </div>
                )}

                {/* Exception 5c / Step 5 Calibration offset feedback */}
                {isPhysicalLive && isNodeOnline && node.calibration_action === 'applied' && (
                  <div style={{
                    fontSize: '0.68rem',
                    fontFamily: 'var(--font-mono)',
                    color: 'var(--leaf-green-calibrated)',
                    background: isDark ? 'rgba(69, 186, 130, 0.14)' : 'var(--leaf-green-light)',
                    padding: '4px 7px',
                    borderRadius: '6px',
                    marginBottom: '0.5rem',
                    fontWeight: 700,
                  }}>
                    Auto-Calibrated: {node.corrected_moisture_vwc?.toFixed(3)} m³/m³ (b̂={node.offset_b_hat?.toFixed(3) ?? '0.000'}, C={(node.recalibration_confidence ?? 0).toFixed(2)})
                  </div>
                )}

                {isPhysicalLive && isNodeOnline && node.ratio_exception_suppressed && (
                  <div style={{
                    fontSize: '0.68rem',
                    fontFamily: 'var(--font-mono)',
                    color: 'var(--indigo-peer)',
                    background: isDark ? 'rgba(110, 145, 218, 0.16)' : 'var(--indigo-peer-light)',
                    padding: '4px 7px',
                    borderRadius: '6px',
                    marginBottom: '0.5rem',
                    fontWeight: 700,
                  }}>
                    Plot Moist/Dry Ratio Balanced ({node.moist_dry_ratio?.toFixed(2)} in [0.5–1.5]) • Alert Suppressed
                  </div>
                )}

                {/* Confidence Level Subtext & Raw ADC metrics */}
                <div style={{
                  fontSize: '0.82rem',
                  fontWeight: 600,
                  color: isHealthy ? 'var(--leaf-green-calibrated)' : 'var(--mustard-amber-drift)',
                  marginBottom: isPhysicalLive && node.raw_adc !== undefined ? '0.5rem' : '1rem',
                }}>
                  {isHealthy ? 'High confidence' : 'Medium confidence'} • {node.confidence}%
                </div>

                {/* Physical ESP32 Hardware Specs */}
                {isPhysicalLive && node.raw_adc !== null && node.raw_adc !== undefined && (
                  <div style={{
                    fontSize: '0.72rem',
                    fontFamily: 'var(--font-mono)',
                    color: 'var(--text-secondary)',
                    background: 'var(--bg-card-subtle)',
                    padding: '4px 8px',
                    borderRadius: '6px',
                    marginBottom: '0.85rem',
                    display: 'flex',
                    justifyContent: 'space-between',
                  }}>
                    <span>Raw ADC: <strong>{node.raw_adc}</strong></span>
                    <span>Filtered: <strong>{node.filtered_adc}</strong></span>
                    <span>Total: <strong>{node.total_readings}</strong></span>
                  </div>
                )}

                {/* Bottom Timestamp & Depth Spec */}
                <div style={{
                  borderTop: '1px solid var(--border-sand-gray)',
                  paddingTop: '0.75rem',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: '0.72rem',
                  color: 'var(--text-muted)',
                  fontFamily: 'var(--font-mono)',
                }}>
                  <span>Updated {node.updatedAgo}</span>
                  <span>{node.depth}</span>
                </div>

                {/* Click to Inspect Action Hint */}
                <div style={{
                  marginTop: '0.65rem',
                  paddingTop: '0.55rem',
                  borderTop: '1px dashed var(--border-sand-gray)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: '0.74rem',
                  color: 'var(--indigo-peer)',
                  fontWeight: 700,
                  fontFamily: 'var(--font-heading)',
                }}>
                  <span>Inspect History & Calibration</span>
                  <ExternalLink size={13} />
                </div>
              </div>
            );
          })}
        </div>

        {/* Show More / Show Less Button */}
        <div style={{ display: 'flex', justifyContent: 'center', marginTop: '1.75rem' }}>
          <button
            onClick={() => setShowMore(!showMore)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
              background: 'var(--bg-card)',
              border: '1.5px solid var(--border-sand-dark)',
              color: 'var(--navy-dark)',
              padding: '0.75rem 1.75rem',
              borderRadius: '14px',
              fontSize: '0.88rem',
              fontWeight: 700,
              fontFamily: 'var(--font-heading)',
              cursor: 'pointer',
              boxShadow: 'var(--shadow-sm)',
              transition: 'all 0.2s ease',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = 'var(--indigo-peer)';
              e.currentTarget.style.background = 'var(--bg-card-subtle)';
              e.currentTarget.style.transform = 'translateY(-2px)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = 'var(--border-sand-dark)';
              e.currentTarget.style.background = 'var(--bg-card)';
              e.currentTarget.style.transform = 'translateY(0)';
            }}
          >
            <span>{showMore ? 'Show Less Nodes' : 'Show More Nodes (Next 3 Nodes)'}</span>
            {showMore ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </button>
        </div>
      </div>


      {/* =========================================================================
          SECTION 3: REAL-TIME RELIABILITY TREND GRAPH (IMAGE 3)
          Plots real-time values from the selected node!
         ========================================================================= */}
      <div style={{
        background: 'var(--bg-card)',
        border: '1px solid var(--border-sand-gray)',
        borderRadius: '24px',
        padding: '2rem 2.25rem',
        boxShadow: 'var(--shadow-sm)',
      }}>
        {/* Graph Header with Tabs */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          marginBottom: '1.5rem',
          borderBottom: '1px solid var(--border-sand-gray)',
          paddingBottom: '1.25rem',
        }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <h3 style={{
                fontSize: '1.35rem',
                fontWeight: 800,
                fontFamily: 'var(--font-heading)',
                color: 'var(--navy-dark)',
                margin: 0,
              }}>
                {selectedNodeObj.name} • Reliability Trend
              </h3>
              {selectedNodeObj.isLivePhysicalNode && (
                <span style={{
                  fontSize: '0.68rem',
                  fontFamily: 'var(--font-mono)',
                  background: selectedNodeObj.status === 'healthy' ? 'var(--leaf-green-light)' : 'var(--mustard-amber-light)',
                  color: selectedNodeObj.status === 'healthy' ? 'var(--leaf-green-calibrated)' : 'var(--mustard-amber-drift)',
                  padding: '2px 8px',
                  borderRadius: '6px',
                  fontWeight: 700,
                }}>
                  {selectedNodeObj.status === 'healthy' ? 'LIVE HARDWARE STREAM' : 'OFFLINE'}
                </span>
              )}
            </div>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'block', marginTop: '4px' }}>
              Location: {selectedNodeObj.location} • Role: {selectedNodeObj.role}
            </span>
          </div>

          {/* Graph Tabs (Raw + Corrected, Peer Comparison, External Context) */}
          <div style={{
            display: 'flex',
            background: 'var(--bg-card-subtle)',
            padding: '4px',
            borderRadius: '12px',
            border: '1px solid var(--border-sand-gray)',
          }}>
            <button
              onClick={() => setActiveGraphTab('raw')}
              style={{
                padding: '0.45rem 1rem',
                borderRadius: '8px',
                border: 'none',
                background: activeGraphTab === 'raw' ? (isDark ? 'var(--bg-accent-light)' : 'var(--navy-dark)') : 'transparent',
                color: activeGraphTab === 'raw' ? (isDark ? 'var(--navy-dark)' : '#FFFDF8') : 'var(--text-secondary)',
                fontSize: '0.8rem',
                fontWeight: activeGraphTab === 'raw' ? 700 : 500,
                cursor: 'pointer',
                transition: 'all 0.18s ease',
              }}
            >
              Raw + Corrected
            </button>

            <button
              onClick={() => setActiveGraphTab('peer')}
              style={{
                padding: '0.45rem 1rem',
                borderRadius: '8px',
                border: 'none',
                background: activeGraphTab === 'peer' ? (isDark ? 'var(--bg-accent-light)' : 'var(--navy-dark)') : 'transparent',
                color: activeGraphTab === 'peer' ? (isDark ? 'var(--navy-dark)' : '#FFFDF8') : 'var(--text-secondary)',
                fontSize: '0.8rem',
                fontWeight: activeGraphTab === 'peer' ? 700 : 500,
                cursor: 'pointer',
                transition: 'all 0.18s ease',
              }}
            >
              Peer Comparison
            </button>

            <button
              onClick={() => setActiveGraphTab('context')}
              style={{
                padding: '0.45rem 1rem',
                borderRadius: '8px',
                border: 'none',
                background: activeGraphTab === 'context' ? (isDark ? 'var(--bg-accent-light)' : 'var(--navy-dark)') : 'transparent',
                color: activeGraphTab === 'context' ? (isDark ? 'var(--navy-dark)' : '#FFFDF8') : 'var(--text-secondary)',
                fontSize: '0.8rem',
                fontWeight: activeGraphTab === 'context' ? 700 : 500,
                cursor: 'pointer',
                transition: 'all 0.18s ease',
              }}
            >
              External Context
            </button>
          </div>
        </div>

        {/* Legend Header & Y-Axis Label */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          marginBottom: '0.85rem',
        }}>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
            {activeGraphTab === 'peer' 
              ? 'Volumetric Water Content (m³/m³)'
              : activeGraphTab === 'context'
                ? 'Multi-Node Comparative Telemetry (V)'
                : selectedNodeObj.isLivePhysicalNode 
                  ? 'Measured Sensor Voltage & 12-Bit ADC Filtering (V)' 
                  : 'Volumetric Water Content (m³/m³)'}
          </div>

          {/* Legend Items */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem', fontSize: '0.78rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <span style={{
                width: '18px',
                height: '2px',
                borderTop: '2.5px dashed var(--terracotta-raw)',
                display: 'inline-block',
              }} />
              <span style={{ color: 'var(--terracotta-raw)', fontWeight: 600 }}>
                {activeGraphTab === 'peer' 
                  ? '-- Raw VWC Estimate'
                  : activeGraphTab === 'context'
                    ? `-- ${selectedNodeObj.name} (Active)`
                    : '-- Raw ADC Voltage'}
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <span style={{
                width: '18px',
                height: '2.5px',
                background: 'var(--indigo-peer)',
                display: 'inline-block',
                borderRadius: '2px',
              }} />
              <span style={{ color: 'var(--indigo-peer)', fontWeight: 600 }}>
                {activeGraphTab === 'peer'
                  ? '- Filtered VWC Estimate'
                  : activeGraphTab === 'context'
                    ? '- Spatial Mesh Consensus'
                    : '- Filtered ADC Voltage'}
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <span style={{
                width: '18px',
                height: '2px',
                borderTop: '2.5px dashed var(--leaf-green-calibrated)',
                display: 'inline-block',
              }} />
              <span style={{ color: 'var(--leaf-green-calibrated)', fontWeight: 700 }}>
                {activeGraphTab === 'peer'
                  ? '-- Calibrated VWC'
                  : activeGraphTab === 'context'
                    ? `-- Peer (${selectedNodeObj.id === 'node-1' ? 'Node 2' : 'Node 1'})`
                    : '-- Calibrated Sensor Voltage'}
              </span>
            </div>
          </div>
        </div>

        {/* SVG Chart Canvas */}
        <div style={{ width: '100%', overflowX: 'auto', position: 'relative' }}>
          <svg
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            style={{ width: '100%', height: 'auto', display: 'block' }}
          >
            <defs>
              {/* Subtle Grid Pattern */}
              <pattern id="graphGrid" width="40" height="40" patternUnits="userSpaceOnUse">
                <path d="M 40 0 L 0 0 0 40" fill="none" stroke="var(--border-sand-gray)" strokeWidth="0.5" strokeDasharray="3,3" />
              </pattern>
            </defs>

            {/* Background Grid Lines */}
            <rect x={padding.left} y={padding.top} width={chartW} height={chartH} fill="url(#graphGrid)" />

            {/* Horizontal Reference Grid Lines & Y-Axis Labels */}
            {[minY, (minY + maxY) / 2, maxY].map((val) => {
              const y = getY(val);
              return (
                <g key={val}>
                  <line
                    x1={padding.left}
                    y1={y}
                    x2={padding.left + chartW}
                    y2={y}
                    stroke="var(--border-sand-gray)"
                    strokeWidth="0.75"
                    strokeDasharray="4,4"
                  />
                  <text
                    x={padding.left - 10}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="11"
                    fontFamily="var(--font-mono)"
                    fill="var(--text-muted)"
                  >
                    {val.toFixed(2)}
                  </text>
                </g>
              );
            })}

            {/* X-Axis Vertical Lines & Time Labels */}
            {graphData.map((d, i) => {
              const x = getX(i);
              return (
                <g key={`${d.time}_${i}`}>
                  <line
                    x1={x}
                    y1={padding.top}
                    x2={x}
                    y2={padding.top + chartH}
                    stroke="var(--border-sand-gray)"
                    strokeWidth="0.5"
                    strokeDasharray="2,2"
                  />
                  <text
                    x={x}
                    y={padding.top + chartH + 22}
                    textAnchor="middle"
                    fontSize="10"
                    fontFamily="var(--font-mono)"
                    fill="var(--text-muted)"
                  >
                    {d.time}
                  </text>
                </g>
              );
            })}

            {/* Curve 1: Initial Estimate (Dashed Terracotta) */}
            <path
              d={initialPath}
              fill="none"
              stroke="var(--terracotta-raw)"
              strokeWidth="2.5"
              strokeDasharray="5,4"
            />

            {/* Curve 2: Peer Estimate (Solid Blue) */}
            <path
              d={peerPath}
              fill="none"
              stroke="var(--indigo-peer)"
              strokeWidth="2.5"
            />

            {/* Curve 3: Corrected Estimate (Dashed/Solid Green) */}
            <path
              d={correctedPath}
              fill="none"
              stroke="var(--leaf-green-calibrated)"
              strokeWidth="3"
            />

            {/* Data Point Dots for all 3 series */}
            {graphData.map((d, i) => {
              const x = getX(i);
              return (
                <g key={i}>
                  {/* Initial Point */}
                  <circle cx={x} cy={getY(d.initial)} r="4" fill="var(--terracotta-raw)" />
                  {/* Peer Point */}
                  <circle cx={x} cy={getY(d.peer)} r="4" fill="var(--indigo-peer)" />
                  {/* Corrected Point */}
                  <circle cx={x} cy={getY(d.corrected)} r="5" fill="var(--leaf-green-calibrated)" stroke="#FFF" strokeWidth="1.5" />
                </g>
              );
            })}

            {/* Highlighted Endpoint Annotation (Exact as in Image 3) */}
            <g transform={`translate(${latestX}, ${latestY})`}>
              {/* Endpoint Anchor Dot */}
              <circle cx="0" cy="0" r="6" fill="#10161D" stroke="#FFF" strokeWidth="2" />

              {/* Callout Tooltip Card */}
              <g transform="translate(-140, -32)">
                <rect
                  x="0"
                  y="0"
                  width="145"
                  height="26"
                  rx="6"
                  fill="var(--bg-card)"
                  stroke="var(--border-sand-dark)"
                  strokeWidth="1"
                  filter="drop-shadow(0 2px 5px rgba(0,0,0,0.12))"
                />
                <text x="8" y="17" fontSize="11" fontWeight="700" fontFamily="var(--font-mono)" fill="var(--navy-dark)">
                  {latestPoint.corrected.toFixed(3)} {activeGraphTab === 'peer' ? 'm³/m³' : selectedNodeObj.isLivePhysicalNode ? 'V' : 'm³/m³'}
                </text>
                <text x="85" y="17" fontSize="9" fontWeight="600" fill="var(--leaf-green-calibrated)">
                  Live Reading
                </text>
              </g>

              {/* Gravimetric Label */}
              <text
                x="15"
                y="16"
                fontSize="11"
                fontFamily="var(--font-heading)"
                fill="var(--text-secondary)"
                fontStyle="italic"
              >
                {selectedNodeObj.isLivePhysicalNode ? 'ESP32 Physical ADC' : 'Gravimetric (truth)'}
              </text>
            </g>
          </svg>
        </div>

        {/* Live Status Bar below Graph */}
        <div style={{
          marginTop: '1.25rem',
          paddingTop: '1rem',
          borderTop: '1px solid var(--border-sand-gray)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          fontSize: '0.78rem',
          color: 'var(--text-secondary)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <span style={{
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              background: 'var(--leaf-green-calibrated)',
            }} />
            <span>
              {selectedNodeObj.id === 'node-1' && liveNode1Status?.latest_telemetry
                ? `NODE_01 Physical Telemetry: Raw ADC = ${liveNode1Status.latest_telemetry.raw_adc}, Filtered ADC = ${liveNode1Status.latest_telemetry.filtered_adc}, Voltage = ${liveNode1Status.latest_telemetry.sensor_voltage_v} V`
                : selectedNodeObj.id === 'node-2' && liveNode2Status?.latest_telemetry
                  ? `NODE_02 Physical Telemetry: Raw ADC = ${liveNode2Status.latest_telemetry.raw_adc}, Filtered ADC = ${liveNode2Status.latest_telemetry.filtered_adc}, Voltage = ${liveNode2Status.latest_telemetry.sensor_voltage_v} V`
                  : selectedNodeObj.id === 'node-3' && liveNode3Status?.latest_telemetry
                    ? `NODE_03 Physical Telemetry: Raw ADC = ${liveNode3Status.latest_telemetry.raw_adc}, Filtered ADC = ${liveNode3Status.latest_telemetry.filtered_adc}, Voltage = ${liveNode3Status.latest_telemetry.sensor_voltage_v} V`
                    : 'Autonomous Calibration Curve: y = 1.048x - 0.012 (R² = 0.968)'}
            </span>
          </div>

          <div style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
            {selectedNodeObj.id === 'node-1' && liveNode1Status?.last_seen
              ? `Last Packet: ${liveNode1Status.last_seen}`
              : selectedNodeObj.id === 'node-2' && liveNode2Status?.last_seen
                ? `Last Packet: ${liveNode2Status.last_seen}`
                : selectedNodeObj.id === 'node-3' && liveNode3Status?.last_seen
                  ? `Last Packet: ${liveNode3Status.last_seen}`
                  : 'Polling rate: 1.5s • REST Gateway http://localhost:5000'}
          </div>
        </div>
      </div>

      {/* Pop-up Modal Inspector for Selected Node */}
      <NodeDetailModal
        isOpen={inspectingNode !== null}
        onClose={() => setInspectingNode(null)}
        node={inspectingNode ? (allDisplayNodes.find(n => n.id === inspectingNode.id) || inspectingNode) : null}
        liveStatus={inspectingLiveStatus}
        history={inspectingHistory}
        theme={theme}
      />

    </div>
  );
};
