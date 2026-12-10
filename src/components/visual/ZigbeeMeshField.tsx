import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import type { CanonicalTelemetry } from '../../types/telemetry';
import { RotateCw, Compass, Eye, Layers, ZoomIn, ZoomOut, ExternalLink, Zap } from 'lucide-react';

interface ZigbeeMeshFieldProps {
  telemetryByNode: Record<string, CanonicalTelemetry>;
  selectedNodeId: string;
  onSelectNode: (nodeId: string) => void;
  onInspectNode?: (nodeId: string) => void;
  isPlaying?: boolean;
  liveOnly?: boolean;
  nasaSurfaceVwc?: number | null;
  recalibrationTargetId?: string;
  recalibrationStage?: 'idle' | 'satellite_sync' | 'peer_consensus' | 'matrix_solve' | 'recalibrated';
  isRecalibrated?: boolean;
  onTriggerRecalibration?: () => void;
}

interface Point3D {
  x: number;
  y: number;
  z: number;
}

interface ProjectedNode {
  id: string;
  num: string;
  name: string;
  role: string;
  plot: string;
  depthStr: string;
  depthCm: number;
  screenX: number;
  screenY: number;
  scale: number;
  depthZ: number;
  telem?: CanonicalTelemetry;
  color: string;
  isDrifting: boolean;
  isRecalibrated?: boolean;
}

export const ZigbeeMeshField: React.FC<ZigbeeMeshFieldProps> = ({
  telemetryByNode,
  selectedNodeId,
  onSelectNode,
  onInspectNode,
  isPlaying = false,
  liveOnly = false,
  nasaSurfaceVwc = null,
  recalibrationTargetId,
  recalibrationStage = 'idle',
  isRecalibrated = false,
  onTriggerRecalibration,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  // 3D Orbit Camera State
  // Default isometric perspective
  const [rotX, setRotX] = useState<number>(0.38); // pitch (~22 deg)
  const [rotY, setRotY] = useState<number>(0.35); // yaw (~20 deg)
  const [zoom, setZoom] = useState<number>(1.0);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [cameraPreset, setCameraPreset] = useState<'orbit' | 'top' | 'depth'>('orbit');

  // Hover state for interactive HUD
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);

  // Telemetry references for 6 nodes
  const n1 = telemetryByNode['node-1'];
  const n2 = telemetryByNode['node-2'];
  const n3 = telemetryByNode['node-3'];

  // Synthetic fallbacks for nodes 4, 5, 6 linked to plot baseline
  const n4 = telemetryByNode['node-4'] || (n1 ? {
    sample_id: 'n4-sim',
    node_id: 'node-4',
    timestamp_utc: n1.timestamp_utc,
    raw_adc: n1.raw_adc + 45,
    filtered_adc: n1.filtered_adc + 40,
    sensor_voltage_v: parseFloat((n1.sensor_voltage_v + 0.02).toFixed(2)),
    initial_moisture_vwc: parseFloat((n1.initial_moisture_vwc + 0.005).toFixed(3)),
    corrected_moisture_vwc: parseFloat((n1.corrected_moisture_vwc + 0.005).toFixed(3)),
    peer_median_vwc: n1.peer_median_vwc,
    peer_disagreement_score: 0.005,
    confidence_score: 0.94,
    drift_score: 0.03,
    drift_type: 'none',
    manual_review_flag: false,
    reason_code: 'NOMINAL_OPERATION',
    battery_voltage_v: 3.28,
    rssi_dbm: -66,
    lqi: 232,
    packet_sequence: n1.packet_sequence + 1,
    network_status: 'online',
    soil_batch_id: 'VIT-SOIL-BLK-B',
    probe_depth_cm: 30,
    firmware_version: 'v1.4.2-c6',
    air_temperature_c: n1.air_temperature_c,
    relative_humidity_pct: n1.relative_humidity_pct,
    precipitation_mm: n1.precipitation_mm,
    solar_radiation: n1.solar_radiation,
    wind_speed_mps: n1.wind_speed_mps,
    smap_surface_vwc: n1.smap_surface_vwc,
    smap_rootzone_vwc: n1.smap_rootzone_vwc,
    smap_quality_flag: n1.smap_quality_flag,
    smap_timestamp_utc: n1.smap_timestamp_utc,
    gravimetric_moisture: n1.gravimetric_moisture,
    zigbee_role: 'router',
    latitude: 18.5205,
    longitude: 73.8570,
  } : undefined);

  const n5 = telemetryByNode['node-5'] || (n2 ? {
    sample_id: 'n5-sim',
    node_id: 'node-5',
    timestamp_utc: n2.timestamp_utc,
    raw_adc: n2.raw_adc - 30,
    filtered_adc: n2.filtered_adc - 28,
    sensor_voltage_v: parseFloat((n2.sensor_voltage_v - 0.01).toFixed(2)),
    initial_moisture_vwc: parseFloat((n2.initial_moisture_vwc - 0.007).toFixed(3)),
    corrected_moisture_vwc: parseFloat((n2.corrected_moisture_vwc - 0.006).toFixed(3)),
    peer_median_vwc: n2.peer_median_vwc,
    peer_disagreement_score: 0.007,
    confidence_score: 0.92,
    drift_score: 0.04,
    drift_type: 'none',
    manual_review_flag: false,
    reason_code: 'NOMINAL_OPERATION',
    battery_voltage_v: 3.27,
    rssi_dbm: -72,
    lqi: 210,
    packet_sequence: n2.packet_sequence + 1,
    network_status: 'online',
    soil_batch_id: 'VIT-SOIL-BLK-B',
    probe_depth_cm: 10,
    firmware_version: 'v1.4.2-c6',
    air_temperature_c: n2.air_temperature_c,
    relative_humidity_pct: n2.relative_humidity_pct,
    precipitation_mm: n2.precipitation_mm,
    solar_radiation: n2.solar_radiation,
    wind_speed_mps: n2.wind_speed_mps,
    smap_surface_vwc: n2.smap_surface_vwc,
    smap_rootzone_vwc: n2.smap_rootzone_vwc,
    smap_quality_flag: n2.smap_quality_flag,
    smap_timestamp_utc: n2.smap_timestamp_utc,
    gravimetric_moisture: n2.gravimetric_moisture,
    zigbee_role: 'router',
    latitude: 18.5207,
    longitude: 73.8571,
  } : undefined);

  const n6 = telemetryByNode['node-6'] || (n2 ? {
    sample_id: 'n6-sim',
    node_id: 'node-6',
    timestamp_utc: n2.timestamp_utc,
    raw_adc: n2.raw_adc + 60,
    filtered_adc: n2.filtered_adc + 55,
    sensor_voltage_v: parseFloat((n2.sensor_voltage_v + 0.03).toFixed(2)),
    initial_moisture_vwc: parseFloat((n2.initial_moisture_vwc + 0.012).toFixed(3)),
    corrected_moisture_vwc: parseFloat((n2.corrected_moisture_vwc + 0.010).toFixed(3)),
    peer_median_vwc: n2.peer_median_vwc,
    peer_disagreement_score: 0.012,
    confidence_score: 0.89,
    drift_score: 0.05,
    drift_type: 'none',
    manual_review_flag: false,
    reason_code: 'NOMINAL_OPERATION',
    battery_voltage_v: 3.25,
    rssi_dbm: -79,
    lqi: 182,
    packet_sequence: n2.packet_sequence + 2,
    network_status: 'online',
    soil_batch_id: 'VIT-SOIL-BLK-B',
    probe_depth_cm: 20,
    firmware_version: 'v1.4.2-c6',
    air_temperature_c: n2.air_temperature_c,
    relative_humidity_pct: n2.relative_humidity_pct,
    precipitation_mm: n2.precipitation_mm,
    solar_radiation: n2.solar_radiation,
    wind_speed_mps: n2.wind_speed_mps,
    smap_surface_vwc: n2.smap_surface_vwc,
    smap_rootzone_vwc: n2.smap_rootzone_vwc,
    smap_quality_flag: n2.smap_quality_flag,
    smap_timestamp_utc: n2.smap_timestamp_utc,
    gravimetric_moisture: n2.gravimetric_moisture,
    zigbee_role: 'end_device',
    latitude: 18.5209,
    longitude: 73.8573,
  } : undefined);

  const isDriftActive = Boolean(n3 && (n3.drift_score > 0.4 || n3.manual_review_flag)) && !isRecalibrated;

  // 3D Spatial coordinates in the research plot space
  // When liveOnly is true (Visuals Page), ONLY include nodes that exist in telemetryByNode
  const baseNodes3D = useMemo(() => {
    const checkDrift = (t?: CanonicalTelemetry) =>
      Boolean(t && (t.drift_score > 0.4 || t.manual_review_flag) && t.calibration_action !== 'applied');
    const checkRecal = (t?: CanonicalTelemetry) => t?.calibration_action === 'applied';

    const catalog = [
      {
        id: 'node-1',
        num: 'N1',
        name: 'Node 1',
        role: 'Coordinator Gateway',
        plot: 'Plot A (North)',
        depthStr: '10 cm (Topsoil)',
        depthCm: 10,
        pos: liveOnly && Object.keys(telemetryByNode).length <= 2 ? { x: -200, y: -55, z: -30 } : { x: -250, y: -45, z: -130 },
        color: liveOnly
          ? (checkRecal(n1) ? 'var(--leaf-green-calibrated)' : checkDrift(n1) ? 'var(--terracotta-raw)' : 'var(--leaf-green-calibrated)')
          : 'var(--leaf-green-calibrated)',
        telem: n1,
        isDrifting: liveOnly ? checkDrift(n1) : false,
        isRecalibrated: liveOnly ? checkRecal(n1) : false,
      },
      {
        id: 'node-2',
        num: 'N2',
        name: 'Node 2',
        role: 'Router A Relay',
        plot: 'Plot A (Central)',
        depthStr: '20 cm (Rootzone)',
        depthCm: 20,
        pos: liveOnly && Object.keys(telemetryByNode).length <= 2 ? { x: 200, y: -65, z: 30 } : { x: 50, y: -75, z: -150 },
        color: liveOnly
          ? (checkRecal(n2) ? 'var(--leaf-green-calibrated)' : checkDrift(n2) ? 'var(--terracotta-raw)' : 'var(--indigo-peer)')
          : 'var(--indigo-peer)',
        telem: n2,
        isDrifting: liveOnly ? checkDrift(n2) : false,
        isRecalibrated: liveOnly ? checkRecal(n2) : false,
      },
      {
        id: 'node-3',
        num: 'N3',
        name: 'Node 3',
        role: 'End Device A (ESP32-C6)',
        plot: 'Plot A (South)',
        depthStr: '10 cm (Topsoil)',
        depthCm: 10,
        pos: { x: 310, y: -45, z: -110 },
        color: (liveOnly ? checkRecal(n3) : isRecalibrated)
          ? 'var(--leaf-green-calibrated)'
          : (liveOnly ? checkDrift(n3) : isDriftActive)
          ? 'var(--terracotta-raw)'
          : 'var(--leaf-green-calibrated)',
        telem: !liveOnly && isRecalibrated && n3 ? {
          ...n3,
          corrected_moisture_vwc: 0.246,
          peer_disagreement_score: 0.001,
          drift_score: 0.02,
          manual_review_flag: false,
        } : n3,
        isDrifting: liveOnly ? checkDrift(n3) : isDriftActive,
        isRecalibrated: liveOnly ? checkRecal(n3) : isRecalibrated,
      },
      {
        id: 'node-4',
        num: 'N4',
        name: 'Node 4',
        role: 'Router B (Backup Gateway)',
        plot: 'Plot B (East)',
        depthStr: '30 cm (Deep Root)',
        depthCm: 30,
        pos: { x: -270, y: -105, z: 120 },
        color: 'var(--indigo-peer)',
        telem: liveOnly ? telemetryByNode['node-4'] : n4,
        isDrifting: liveOnly ? checkDrift(telemetryByNode['node-4']) : false,
        isRecalibrated: liveOnly ? checkRecal(telemetryByNode['node-4']) : false,
      },
      {
        id: 'node-5',
        num: 'N5',
        name: 'Node 5',
        role: 'Router C (Cross-Mesh Relay)',
        plot: 'Plot B (Canal)',
        depthStr: '10 cm (Topsoil)',
        depthCm: 10,
        pos: { x: 30, y: -45, z: 140 },
        color: 'var(--indigo-peer)',
        telem: liveOnly ? telemetryByNode['node-5'] : n5,
        isDrifting: liveOnly ? checkDrift(telemetryByNode['node-5']) : false,
        isRecalibrated: liveOnly ? checkRecal(telemetryByNode['node-5']) : false,
      },
      {
        id: 'node-6',
        num: 'N6',
        name: 'Node 6',
        role: 'End Device B (Deep Probe)',
        plot: 'Plot B (South)',
        depthStr: '20 cm (Rootzone)',
        depthCm: 20,
        pos: { x: 290, y: -75, z: 130 },
        color: 'var(--leaf-green-calibrated)',
        telem: liveOnly ? telemetryByNode['node-6'] : n6,
        isDrifting: liveOnly ? checkDrift(telemetryByNode['node-6']) : false,
        isRecalibrated: liveOnly ? checkRecal(telemetryByNode['node-6']) : false,
      },
    ];

    if (liveOnly) {
      return catalog.filter(item => Boolean(telemetryByNode[item.id]));
    }
    return catalog;
  }, [liveOnly, telemetryByNode, n1, n2, n3, n4, n5, n6, isDriftActive, isRecalibrated]);

  // Project a 3D coordinate to 2D SVG canvas plane
  const project3D = useCallback((p: Point3D): { x: number; y: number; scale: number; depthZ: number } => {
    // 1. Rotation around Y-axis (Yaw)
    const cosY = Math.cos(rotY);
    const sinY = Math.sin(rotY);
    const x1 = p.x * cosY + p.z * sinY;
    const z1 = -p.x * sinY + p.z * cosY;
    const y1 = p.y;

    // 2. Rotation around X-axis (Pitch)
    const cosX = Math.cos(rotX);
    const sinX = Math.sin(rotX);
    const y2 = y1 * cosX - z1 * sinX;
    const z2 = y1 * sinX + z1 * cosX;
    const x2 = x1;

    // 3. Perspective Projection
    const fov = 950;
    const scale = (fov / (fov + z2)) * zoom;
    const screenX = 500 + x2 * scale;
    const screenY = 265 + y2 * scale;

    return { x: screenX, y: screenY, scale, depthZ: z2 };
  }, [rotX, rotY, zoom]);

  // Projected nodes sorted by depth (back to front rendering)
  const projectedNodes: ProjectedNode[] = useMemo(() => {
    return baseNodes3D.map(node => {
      const proj = project3D(node.pos);
      return {
        ...node,
        screenX: proj.x,
        screenY: proj.y,
        scale: proj.scale,
        depthZ: proj.depthZ,
      };
    }).sort((a, b) => b.depthZ - a.depthZ);
  }, [baseNodes3D, project3D]);

  // Full 15 Peer-Consensus Edges (Every node connected to the other 5 nodes)
  const peerEdges = useMemo(() => {
    const edges: {
      fromIndex: number;
      toIndex: number;
      fromNode: typeof baseNodes3D[0];
      toNode: typeof baseNodes3D[0];
      isTreeLink: boolean;
      isDriftLink: boolean;
      p1: { x: number; y: number; scale: number; depthZ: number };
      p2: { x: number; y: number; scale: number; depthZ: number };
    }[] = [];

    // Primary tree backbone paths
    const treePairs = new Set(['0-1', '1-2', '0-3', '3-4', '1-4', '4-5']);

    for (let i = 0; i < baseNodes3D.length; i++) {
      for (let j = i + 1; j < baseNodes3D.length; j++) {
        const pairKey = `${i}-${j}`;
        const isTree = treePairs.has(pairKey);
        const isDrift = (i === 2 || j === 2) && isDriftActive;

        edges.push({
          fromIndex: i,
          toIndex: j,
          fromNode: baseNodes3D[i],
          toNode: baseNodes3D[j],
          isTreeLink: isTree,
          isDriftLink: isDrift,
          p1: project3D(baseNodes3D[i].pos),
          p2: project3D(baseNodes3D[j].pos),
        });
      }
    }
    return edges;
  }, [baseNodes3D, project3D, isDriftActive]);

  // 3D Soil Horizon Depth Grids (Surface, Topsoil 10cm, Rootzone 20cm, Deep 30cm)
  const depthHorizons = useMemo(() => {
    const horizons = [
      { depth: 'Surface 0 cm', y: 0, color: 'var(--soil-topsoil)', opacity: 0.18, dash: '4,4' },
      { depth: 'Topsoil 10 cm', y: -45, color: 'var(--border-sand-dark)', opacity: 0.22, dash: '3,3' },
      { depth: 'Rootzone 20 cm', y: -75, color: 'var(--soil-rootzone)', opacity: 0.28, dash: '2,2' },
      { depth: 'Deep Horizon 30 cm', y: -105, color: 'var(--soil-deep)', opacity: 0.35, dash: 'none' },
    ];

    return horizons.map(h => {
      // 4 corners of each soil layer plane in 3D
      const c1 = project3D({ x: -420, y: h.y, z: -200 });
      const c2 = project3D({ x: 420, y: h.y, z: -200 });
      const c3 = project3D({ x: 420, y: h.y, z: 200 });
      const c4 = project3D({ x: -420, y: h.y, z: 200 });
      return {
        ...h,
        path: `M ${c1.x} ${c1.y} L ${c2.x} ${c2.y} L ${c3.x} ${c3.y} L ${c4.x} ${c4.y} Z`,
        labelPos: c1,
      };
    });
  }, [project3D]);

  // Mouse & Touch 3D Orbit Drag Handlers
  const handleMouseDown = (e: React.MouseEvent) => {
    setIsDragging(true);
    setDragStart({ x: e.clientX, y: e.clientY });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    const dx = e.clientX - dragStart.x;
    const dy = e.clientY - dragStart.y;
    setRotY(prev => prev + dx * 0.0075);
    setRotX(prev => Math.max(-0.2, Math.min(1.2, prev - dy * 0.0075)));
    setDragStart({ x: e.clientX, y: e.clientY });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  // Zoom on wheel
  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const zoomDelta = e.deltaY < 0 ? 0.06 : -0.06;
    setZoom(prev => Math.max(0.65, Math.min(1.85, prev + zoomDelta)));
  };

  // Camera Presets
  const applyPreset = (preset: 'orbit' | 'top' | 'depth') => {
    setCameraPreset(preset);
    if (preset === 'orbit') {
      setRotX(0.38);
      setRotY(0.35);
      setZoom(1.0);
    } else if (preset === 'top') {
      setRotX(0.02);
      setRotY(0.00);
      setZoom(1.05);
    } else if (preset === 'depth') {
      setRotX(0.12);
      setRotY(1.52);
      setZoom(1.15);
    }
  };

  // Reset 3D view
  const handleResetCamera = () => {
    applyPreset('orbit');
  };

  // Hover timer logic to handle smooth transitions to the HUD card and immediate exit on stop hovering
  const hoverTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleNodeMouseEnter = (nodeId: string) => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
      hoverTimeoutRef.current = null;
    }
    setHoveredNodeId(nodeId);
  };

  const handleNodeMouseLeave = () => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
    }
    hoverTimeoutRef.current = setTimeout(() => {
      setHoveredNodeId(null);
    }, 120);
  };

  const handleCardMouseEnter = () => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
      hoverTimeoutRef.current = null;
    }
  };

  const handleCardMouseLeave = () => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
    }
    hoverTimeoutRef.current = setTimeout(() => {
      setHoveredNodeId(null);
    }, 80);
  };

  useEffect(() => {
    return () => {
      if (hoverTimeoutRef.current) {
        clearTimeout(hoverTimeoutRef.current);
      }
    };
  }, []);

  // Node currently hovered by user for the floating 3D HUD card (strictly null when not hovering)
  const activeHoverNode = useMemo(() => {
    if (!hoveredNodeId) return null;
    return projectedNodes.find(n => n.id === hoveredNodeId) || null;
  }, [hoveredNodeId, projectedNodes]);

  // 3D position of NASA SMAP Earth Observation satellite in the sky layer
  const satellite3D = useMemo(() => ({ x: -80, y: -210, z: -40 }), []);
  const projSatRaw = project3D(satellite3D);
  const projSat = useMemo(() => ({
    x: Math.max(160, Math.min(840, projSatRaw.x)),
    y: Math.max(45, Math.min(160, projSatRaw.y)),
    scale: Math.max(0.75, Math.min(1.2, projSatRaw.scale)),
  }), [projSatRaw]);

  const recalTargetNode = useMemo(() => {
    if (recalibrationTargetId) {
      const explicit = projectedNodes.find(n => n.id === recalibrationTargetId);
      if (explicit) return explicit;
    }
    return (
      projectedNodes.find(n => n.isRecalibrated) ||
      projectedNodes.find(n => n.isDrifting) ||
      projectedNodes.find(n => n.id === 'node-3') ||
      projectedNodes[projectedNodes.length - 1]
    );
  }, [projectedNodes, recalibrationTargetId]);
  const peerNeighbors = useMemo(
    () => projectedNodes.filter(n => !recalTargetNode || n.id !== recalTargetNode.id),
    [projectedNodes, recalTargetNode]
  );
  const displayNasaVwc = nasaSurfaceVwc !== null && nasaSurfaceVwc !== undefined ? nasaSurfaceVwc : 0.248;

  return (
    <div className="card" style={{
      padding: '1.5rem',
      position: 'relative',
      overflow: 'hidden',
      borderRadius: '20px',
      border: '1px solid var(--border-sand-gray)',
      background: 'var(--bg-card)',
      boxShadow: 'var(--shadow-sm)'
    }}>
      {/* Simulation Box Header Toolbar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.85rem' }}>
        <div>
          <h3 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.15rem', fontWeight: 800, color: 'var(--navy-dark)', display: 'flex', alignItems: 'center', gap: '0.55rem', margin: '0 0 0.25rem 0' }}>
            <span style={{ display: 'inline-block', width: '9px', height: '9px', borderRadius: '50%', background: isPlaying ? 'var(--leaf-green-calibrated)' : 'var(--mustard-amber-drift)' }} />
            {liveOnly ? `Live 3D Field Topology (${projectedNodes.length} Active Node${projectedNodes.length === 1 ? '' : 's'})` : 'Interactive 3D Soil-Mesh Simulation & Full Peer-Consensus Web'}
          </h3>
          <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', margin: 0 }}>
            {liveOnly
              ? `Showing only live online sensors (${projectedNodes.length} nodes, ${peerEdges.length} active link${peerEdges.length === 1 ? '' : 's'}) • Drag to rotate 3D space • Hover node for live telemetry`
              : 'Every node connects to all 5 peers (15 consensus links) • Drag to rotate 3D space • Hover or click any node to inspect'}
          </p>
        </div>

        {/* Action Controls & Perspective Presets */}
        <div style={{ display: 'flex', gap: '0.65rem', alignItems: 'center', flexWrap: 'wrap' }}>
          {/* Quick Recalibrate Button in Toolbar */}
          {onTriggerRecalibration && (
            <button
              onClick={onTriggerRecalibration}
              title={isRecalibrated ? "Re-simulate drift to test again" : "Execute Autonomous In-Situ Recalibration"}
              style={{
                padding: '0.42rem 0.95rem',
                borderRadius: '10px',
                border: isRecalibrated ? '1.5px solid var(--leaf-green-calibrated)' : '1.5px solid var(--mustard-amber-drift)',
                background: isRecalibrated ? 'var(--leaf-green-light)' : 'var(--mustard-amber-light)',
                color: isRecalibrated ? 'var(--leaf-green-calibrated)' : 'var(--mustard-amber-drift)',
                fontWeight: 800,
                fontSize: '0.78rem',
                fontFamily: 'var(--font-heading)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.45rem',
                boxShadow: 'var(--shadow-sm)',
                transition: 'all 0.15s ease',
              }}
            >
              <Zap size={13} />
              <span>{isRecalibrated ? '✓ Recalibrated (Re-test)' : '⚡ Run Auto-Recalibration'}</span>
            </button>
          )}
          <div style={{
            display: 'flex',
            background: 'var(--bg-card-subtle)',
            padding: '3px',
            borderRadius: '10px',
            border: '1px solid var(--border-sand-gray)',
          }}>
            <button
              onClick={() => applyPreset('orbit')}
              style={{
                padding: '0.35rem 0.75rem',
                borderRadius: '8px',
                border: 'none',
                background: cameraPreset === 'orbit' ? 'var(--indigo-peer)' : 'transparent',
                color: cameraPreset === 'orbit' ? '#ffffff' : 'var(--navy-dark)',
                fontSize: '0.74rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                transition: 'all 0.15s ease',
              }}
            >
              <Compass size={13} />
              <span>3D Orbit</span>
            </button>

            <button
              onClick={() => applyPreset('top')}
              style={{
                padding: '0.35rem 0.75rem',
                borderRadius: '8px',
                border: 'none',
                background: cameraPreset === 'top' ? 'var(--indigo-peer)' : 'transparent',
                color: cameraPreset === 'top' ? '#ffffff' : 'var(--navy-dark)',
                fontSize: '0.74rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                transition: 'all 0.15s ease',
              }}
            >
              <Eye size={13} />
              <span>Top 2D</span>
            </button>

            <button
              onClick={() => applyPreset('depth')}
              style={{
                padding: '0.35rem 0.75rem',
                borderRadius: '8px',
                border: 'none',
                background: cameraPreset === 'depth' ? 'var(--indigo-peer)' : 'transparent',
                color: cameraPreset === 'depth' ? '#ffffff' : 'var(--navy-dark)',
                fontSize: '0.74rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                transition: 'all 0.15s ease',
              }}
            >
              <Layers size={13} />
              <span>Soil Strata</span>
            </button>
          </div>

          {/* Zoom Buttons */}
          <button
            onClick={() => setZoom(z => Math.min(1.8, z + 0.15))}
            title="Zoom In"
            style={{
              padding: '0.4rem',
              borderRadius: '8px',
              border: '1px solid var(--border-sand-gray)',
              background: 'var(--bg-card)',
              color: 'var(--navy-dark)',
              cursor: 'pointer',
            }}
          >
            <ZoomIn size={14} />
          </button>

          <button
            onClick={() => setZoom(z => Math.max(0.65, z - 0.15))}
            title="Zoom Out"
            style={{
              padding: '0.4rem',
              borderRadius: '8px',
              border: '1px solid var(--border-sand-gray)',
              background: 'var(--bg-card)',
              color: 'var(--navy-dark)',
              cursor: 'pointer',
            }}
          >
            <ZoomOut size={14} />
          </button>

          {/* Reset Camera Button */}
          <button
            onClick={handleResetCamera}
            title="Reset 3D Camera"
            style={{
              padding: '0.4rem 0.7rem',
              borderRadius: '8px',
              border: '1px solid var(--border-sand-gray)',
              background: 'var(--bg-card)',
              color: 'var(--text-secondary)',
              fontSize: '0.75rem',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
            }}
          >
            <RotateCw size={13} />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* 3D Interactive Simulation Viewport */}
      <div
        ref={containerRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={() => {
          handleMouseUp();
          handleNodeMouseLeave();
        }}
        onWheel={handleWheel}
        style={{
          width: '100%',
          height: '540px',
          minHeight: '520px',
          background: 'var(--bg-sand)',
          borderRadius: '16px',
          border: '1px solid var(--border-sand-gray)',
          position: 'relative',
          overflow: 'hidden',
          cursor: isDragging ? 'grabbing' : 'grab',
          userSelect: 'none',
        }}
      >
        <svg width="100%" height="100%" viewBox="0 0 1000 530" preserveAspectRatio="xMidYMid meet">
          <defs>
            {/* Background 3D Dot Grid */}
            <pattern id="spaceGrid3D" width="28" height="28" patternUnits="userSpaceOnUse">
              <circle cx="14" cy="14" r="0.8" fill="var(--border-sand-dark)" opacity="0.6" />
            </pattern>
            {/* Dynamic Mesh Pulse Gradient */}
            <linearGradient id="consensusLineGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="var(--indigo-peer)" stopOpacity="0.8" />
              <stop offset="100%" stopColor="var(--leaf-green-calibrated)" stopOpacity="0.8" />
            </linearGradient>
            <linearGradient id="driftLineGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="var(--terracotta-raw)" stopOpacity="0.9" />
              <stop offset="100%" stopColor="var(--mustard-amber-drift)" stopOpacity="0.9" />
            </linearGradient>
            {/* NASA SMAP Downlink Scanning Cone Gradient */}
            <linearGradient id="smapScanGrad" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.4" />
              <stop offset="60%" stopColor="#38BDF8" stopOpacity="0.12" />
              <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.0" />
            </linearGradient>
            {/* Recalibration Convergence Wavefront Gradient */}
            <radialGradient id="recalAuraGrad" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="var(--leaf-green-calibrated)" stopOpacity="0.5" />
              <stop offset="70%" stopColor="var(--leaf-green-calibrated)" stopOpacity="0.15" />
              <stop offset="100%" stopColor="var(--leaf-green-calibrated)" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Deep Space / Soil Sub-surface Background */}
          <rect width="100%" height="100%" fill="url(#spaceGrid3D)" />

          {/* =========================================================================
              3D SOIL HORIZON DEPTH PLANES (FLOATING QUAD GRIDS)
             ========================================================================= */}
          {depthHorizons.map(h => (
            <g key={h.depth}>
              <path
                d={h.path}
                fill="none"
                stroke={h.color}
                strokeWidth="1"
                strokeDasharray={h.dash}
                opacity={h.opacity}
              />
              <text
                x={h.labelPos.x + 8}
                y={h.labelPos.y - 4}
                fontSize="9"
                fontFamily="var(--font-mono)"
                fill="var(--text-muted)"
                opacity="0.8"
              >
                {h.depth}
              </text>
            </g>
          ))}

          {/* =========================================================================
              15 FULL PEER-CONSENSUS CONNECTING EDGES (THINNER, ELEGANT LINES)
             ========================================================================= */}
          {peerEdges.map(edge => {
            const focusNodeId = hoveredNodeId || selectedNodeId;
            const isConnectedToFocus = focusNodeId ? (edge.fromNode.id === focusNodeId || edge.toNode.id === focusNodeId) : false;
            const targetId = recalTargetNode?.id || 'node-3';
            const isConnectedToDrift = isDriftActive && (edge.fromNode.id === 'node-3' || edge.toNode.id === 'node-3');
            const isConnectedToRecal = (recalibrationStage !== 'idle' || isRecalibrated) && (edge.fromNode.id === targetId || edge.toNode.id === targetId);

            // Line width: Thinner as requested (0.9 to 1.3px)
            const strokeWidth = isConnectedToFocus ? 1.5 : edge.isTreeLink ? 1.2 : 0.85;
            const strokeColor = isConnectedToRecal
              ? 'var(--leaf-green-calibrated)'
              : isConnectedToDrift
              ? 'var(--mustard-amber-drift)'
              : isConnectedToFocus
              ? 'var(--leaf-green-calibrated)'
              : edge.isTreeLink
              ? 'var(--indigo-peer)'
              : 'var(--border-sand-dark)';
            
            const opacity = (isConnectedToFocus || isConnectedToRecal) ? 0.9 : edge.isTreeLink ? 0.65 : 0.30;
            const isDashed = !edge.isTreeLink;

            return (
              <g key={`edge-${edge.fromIndex}-${edge.toIndex}`}>
                <line
                  x1={edge.p1.x}
                  y1={edge.p1.y}
                  x2={edge.p2.x}
                  y2={edge.p2.y}
                  stroke={strokeColor}
                  strokeWidth={strokeWidth}
                  strokeDasharray={isDashed ? '4,4' : 'none'}
                  opacity={opacity}
                  style={{ transition: 'all 0.2s ease' }}
                />

                {/* Animated Data Packets Flowing during simulation */}
                {isPlaying && isConnectedToFocus && (
                  <circle r="2.5" fill="var(--leaf-green-calibrated)">
                    <animateMotion
                      path={`M ${edge.p1.x} ${edge.p1.y} L ${edge.p2.x} ${edge.p2.y}`}
                      dur="1.8s"
                      repeatCount="indefinite"
                    />
                  </circle>
                )}
              </g>
            );
          })}

          {/* =========================================================================
              NASA SMAP / POWER EARTH OBSERVATION SATELLITE (3D SKY LAYER)
             ========================================================================= */}
          <g transform={`translate(${projSat.x}, ${projSat.y}) scale(${projSat.scale})`}>
            {/* Orbital Scan Cone to Field Surface */}
            <polygon
              points="-20,24 20,24 160,250 -160,250"
              fill="url(#smapScanGrad)"
              opacity={recalibrationStage !== 'idle' || isRecalibrated ? 0.35 : 0.12}
            />

            {/* Orbit Ellipse Ring */}
            <ellipse cx="0" cy="0" rx="140" ry="24" fill="none" stroke="var(--sky-blue-smap)" strokeWidth="0.8" strokeDasharray="3,6" opacity="0.45" />

            {/* Left Solar Array (Photovoltaic cells) */}
            <g transform="translate(-66, -14)">
              <rect width="48" height="28" rx="3" fill="#1E3A8A" stroke="#60A5FA" strokeWidth="1" />
              <line x1="16" y1="0" x2="16" y2="28" stroke="#3B82F6" strokeWidth="0.8" />
              <line x1="32" y1="0" x2="32" y2="28" stroke="#3B82F6" strokeWidth="0.8" />
              <line x1="0" y1="14" x2="48" y2="14" stroke="#3B82F6" strokeWidth="0.8" />
            </g>

            {/* Right Solar Array */}
            <g transform="translate(18, -14)">
              <rect width="48" height="28" rx="3" fill="#1E3A8A" stroke="#60A5FA" strokeWidth="1" />
              <line x1="16" y1="0" x2="16" y2="28" stroke="#3B82F6" strokeWidth="0.8" />
              <line x1="32" y1="0" x2="32" y2="28" stroke="#3B82F6" strokeWidth="0.8" />
              <line x1="0" y1="14" x2="48" y2="14" stroke="#3B82F6" strokeWidth="0.8" />
            </g>

            {/* Central Satellite Body (Gold Thermal Blanket MLI) */}
            <rect x="-16" y="-16" width="32" height="32" rx="4" fill="#D97706" stroke="#FDE68A" strokeWidth="1.5" filter="drop-shadow(0 4px 10px rgba(0,0,0,0.3))" />
            <rect x="-11" y="-11" width="22" height="22" rx="2" fill="#B45309" opacity="0.6" />

            {/* Parabolic Radar / Radiometer Dish */}
            <path d="M -16,16 Q 0,28 16,16" fill="none" stroke="#E2E8F0" strokeWidth="2.5" />
            <line x1="0" y1="16" x2="0" y2="24" stroke="var(--sky-blue-smap)" strokeWidth="2" />
            <circle cx="0" cy="24" r="2.5" fill="var(--sky-blue-smap)" />

            {/* Active Telemetry Beacon LED */}
            <circle cx="0" cy="-16" r="3" fill="#10B981">
              <animate attributeName="opacity" values="1;0.2;1" dur="1.2s" repeatCount="indefinite" />
            </circle>

            {/* Satellite Metadata Identification Pill */}
            <g transform="translate(0, -28)">
              <rect x="-125" y="-12" width="250" height="22" rx="11" fill="var(--bg-card)" stroke="var(--sky-blue-smap)" strokeWidth="1.2" filter="drop-shadow(0 2px 6px rgba(0,0,0,0.12))" />
              <text x="0" y="3" textAnchor="middle" fill="var(--navy-dark)" fontSize="10" fontWeight="800" fontFamily="var(--font-heading)">
                🛰️ NASA Reference • Surface VWC {displayNasaVwc.toFixed(3)} m³/m³
              </text>
            </g>
          </g>

          {/* =========================================================================
              LAYER 1: NASA SATELLITE TO TARGET NODE DOWNLINK TELEMETRY BEAM
             ========================================================================= */}
          {(recalibrationStage === 'satellite_sync' || recalibrationStage === 'matrix_solve' || isRecalibrated) && recalTargetNode && (
            <g>
              <line
                x1={projSat.x}
                y1={projSat.y + 24}
                x2={recalTargetNode.screenX}
                y2={recalTargetNode.screenY}
                stroke="var(--sky-blue-smap)"
                strokeWidth="2.4"
                strokeDasharray="6,4"
                opacity="0.9"
              >
                <animate attributeName="stroke-dashoffset" from="30" to="0" dur="0.8s" repeatCount="indefinite" />
              </line>

              {/* Data packet streaming from Satellite down to Target Node */}
              <circle r="4.5" fill="var(--sky-blue-smap)">
                <animateMotion
                  path={`M ${projSat.x} ${projSat.y + 24} L ${recalTargetNode.screenX} ${recalTargetNode.screenY}`}
                  dur="1.2s"
                  repeatCount="indefinite"
                />
              </circle>

              {/* Satellite Reference Value Floating Tag */}
              <g transform={`translate(${(projSat.x * 0.4 + recalTargetNode.screenX * 0.6)}, ${(projSat.y * 0.4 + recalTargetNode.screenY * 0.6) - 12})`}>
                <rect x="-92" y="-11" width="184" height="22" rx="11" fill="var(--bg-card)" stroke="var(--sky-blue-smap)" strokeWidth="1.2" opacity="0.95" />
                <text x="0" y="3" textAnchor="middle" fill="var(--sky-blue-smap)" fontSize="9" fontWeight="800" fontFamily="var(--font-mono)">
                  🛰️ NASA Area Ref: {displayNasaVwc.toFixed(3)} m³/m³
                </text>
              </g>
            </g>
          )}

          {/* =========================================================================
              LAYER 2: PEER CONSENSUS CONVERGENCE BEAMS INTO TARGET NODE
             ========================================================================= */}
          {(recalibrationStage === 'peer_consensus' || recalibrationStage === 'matrix_solve' || isRecalibrated) && recalTargetNode && (
            <g>
              {peerNeighbors.map(peer => (
                <g key={`recal-peer-${peer.id}`}>
                  <line
                    x1={peer.screenX}
                    y1={peer.screenY}
                    x2={recalTargetNode.screenX}
                    y2={recalTargetNode.screenY}
                    stroke="var(--leaf-green-calibrated)"
                    strokeWidth="2.2"
                    strokeDasharray="4,4"
                    opacity="0.85"
                  >
                    <animate attributeName="stroke-dashoffset" from="20" to="0" dur="0.6s" repeatCount="indefinite" />
                  </line>

                  <circle r="3.5" fill="var(--leaf-green-calibrated)">
                    <animateMotion
                      path={`M ${peer.screenX} ${peer.screenY} L ${recalTargetNode.screenX} ${recalTargetNode.screenY}`}
                      dur="1s"
                      repeatCount="indefinite"
                    />
                  </circle>
                </g>
              ))}

              <g transform={`translate(${(recalTargetNode.screenX + 50) / 2 + 60}, ${(recalTargetNode.screenY + 200) / 2 - 25})`}>
                <rect x="-95" y="-11" width="190" height="22" rx="11" fill="var(--bg-card)" stroke="var(--leaf-green-calibrated)" strokeWidth="1.2" opacity="0.95" />
                <text x="0" y="3" textAnchor="middle" fill="var(--leaf-green-calibrated)" fontSize="9" fontWeight="800" fontFamily="var(--font-mono)">
                  📡 Peer Consensus Sync ({peerNeighbors.length} peer{peerNeighbors.length === 1 ? '' : 's'})
                </text>
              </g>
            </g>
          )}

          {/* Rotating In-Situ Fusion Matrix calculation ring */}
          {recalibrationStage === 'matrix_solve' && recalTargetNode && (
            <g transform={`translate(${recalTargetNode.screenX}, ${recalTargetNode.screenY})`}>
              <circle r="46" fill="none" stroke="var(--indigo-peer)" strokeWidth="2.5" strokeDasharray="10,6">
                <animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="2.5s" repeatCount="indefinite" />
              </circle>
              <g transform="translate(0, -56)">
                <rect x="-105" y="-11" width="210" height="22" rx="11" fill="var(--bg-card)" stroke="var(--indigo-peer)" strokeWidth="1.2" />
                <text x="0" y="3" textAnchor="middle" fill="var(--indigo-peer)" fontSize="9" fontWeight="800" fontFamily="var(--font-mono)">
                  ⚖️ Calibrating {recalTargetNode.num} with Peers + NASA
                </text>
              </g>
            </g>
          )}

          {/* Celebratory Calibration Wavefront & Confirmation Badge when Recalibrated */}
          {isRecalibrated && recalTargetNode && (
            <g transform={`translate(${recalTargetNode.screenX}, ${recalTargetNode.screenY})`}>
              <circle r="36" fill="none" stroke="var(--leaf-green-calibrated)" strokeWidth="2.5" opacity="0.8">
                <animate attributeName="r" values="30;54;30" dur="2.2s" repeatCount="indefinite" />
                <animate attributeName="opacity" values="0.9;0.1;0.9" dur="2.2s" repeatCount="indefinite" />
              </circle>
              <g transform="translate(0, -52)">
                <rect x="-95" y="-11" width="190" height="22" rx="11" fill="var(--bg-card)" stroke="var(--leaf-green-calibrated)" strokeWidth="1.5" />
                <text x="0" y="3" textAnchor="middle" fill="var(--leaf-green-calibrated)" fontSize="9" fontWeight="800" fontFamily="var(--font-heading)">
                  ✓ {recalTargetNode.num} RECALIBRATED
                </text>
              </g>
            </g>
          )}

          {/* =========================================================================
              6 3D NODES (DEPTH-SORTED WITH MINIMAL ICON & HOVER-ONLY INFO)
             ========================================================================= */}
          {projectedNodes.map(node => {
            const isSelected = selectedNodeId === node.id;
            const isHovered = hoveredNodeId === node.id;
            const isDrifting = node.isDrifting;
            const nodeRadius = 24 * node.scale;
            const innerRadius = 16 * node.scale;

            return (
              <g
                key={node.id}
                transform={`translate(${node.screenX}, ${node.screenY})`}
                onClick={() => onSelectNode(node.id)}
                onDoubleClick={() => onInspectNode && onInspectNode(node.id)}
                onMouseEnter={() => handleNodeMouseEnter(node.id)}
                onMouseLeave={handleNodeMouseLeave}
                style={{ cursor: 'pointer' }}
              >
                {/* 3D Drop Projection Line into Soil Bed */}
                <line
                  x1="0"
                  y1="0"
                  x2="0"
                  y2={35 * node.scale}
                  stroke="var(--border-sand-dark)"
                  strokeWidth="1.2"
                  strokeDasharray="2,2"
                  opacity="0.6"
                />
                <circle cx="0" cy={35 * node.scale} r={4 * node.scale} fill="var(--text-muted)" opacity="0.4" />

                {/* Active Selection Glow Ring */}
                {isSelected && (
                  <circle
                    r={32 * node.scale}
                    fill="none"
                    stroke="var(--leaf-green-calibrated)"
                    strokeWidth="2.5"
                    opacity="0.75"
                  >
                    <animate attributeName="r" values={`${28 * node.scale};${36 * node.scale};${28 * node.scale}`} dur="2.4s" repeatCount="indefinite" />
                    <animate attributeName="opacity" values="0.8;0.2;0.8" dur="2.4s" repeatCount="indefinite" />
                  </circle>
                )}

                {/* Node 3 Drift Pulse Alert */}
                {isDrifting && (
                  <circle
                    r={34 * node.scale}
                    fill="none"
                    stroke="var(--mustard-amber-drift)"
                    strokeWidth="3"
                    opacity="0.85"
                  >
                    <animate attributeName="r" values={`${26 * node.scale};${42 * node.scale};${26 * node.scale}`} dur="1.8s" repeatCount="indefinite" />
                    <animate attributeName="opacity" values="0.9;0.1;0.9" dur="1.8s" repeatCount="indefinite" />
                  </circle>
                )}

                {/* Node 3 Recalibrated Wavefront Ring */}
                {node.isRecalibrated && (
                  <circle
                    r={34 * node.scale}
                    fill="none"
                    stroke="var(--leaf-green-calibrated)"
                    strokeWidth="3"
                    opacity="0.85"
                  >
                    <animate attributeName="r" values={`${26 * node.scale};${42 * node.scale};${26 * node.scale}`} dur="2s" repeatCount="indefinite" />
                    <animate attributeName="opacity" values="0.9;0.15;0.9" dur="2s" repeatCount="indefinite" />
                  </circle>
                )}

                {/* Outer Circular Node Boundary */}
                <circle
                  r={nodeRadius}
                  fill={isSelected || isHovered ? 'var(--bg-accent-light)' : 'var(--bg-card)'}
                  stroke={node.isRecalibrated ? 'var(--leaf-green-calibrated)' : isSelected ? 'var(--leaf-green-calibrated)' : isDrifting ? 'var(--mustard-amber-drift)' : isHovered ? 'var(--indigo-peer)' : 'var(--border-sand-dark)'}
                  strokeWidth={isSelected || isHovered || node.isRecalibrated ? '3' : '2'}
                  filter="drop-shadow(0 4px 8px rgba(0,0,0,0.15))"
                />

                {/* Inner Role Color Disc */}
                <circle
                  r={innerRadius}
                  fill={node.color}
                  opacity={isDrifting ? '1' : node.isRecalibrated ? '1' : '0.92'}
                />

                {/* Node ID Label (N1 - N6) Always Visible */}
                <text
                  x="0"
                  y={4 * node.scale}
                  textAnchor="middle"
                  fontSize={11 * node.scale}
                  fontWeight="800"
                  fill="#ffffff"
                  fontFamily="var(--font-heading)"
                >
                  {node.num}
                </text>

                {/* Micro Status Dot */}
                <circle
                  cx={16 * node.scale}
                  cy={-16 * node.scale}
                  r={4 * node.scale}
                  fill={node.isRecalibrated ? 'var(--leaf-green-calibrated)' : isDrifting ? 'var(--mustard-amber-drift)' : 'var(--leaf-green-calibrated)'}
                  stroke="var(--bg-card)"
                  strokeWidth="1.5"
                />
              </g>
            );
          })}
        </svg>

        {/* =========================================================================
            POINT 1: FLOATING 3D HUD CARD (STRICTLY VISIBLE ONLY ON ACTIVE HOVER)
           ========================================================================= */}
        {activeHoverNode && (
          <div
            onMouseEnter={handleCardMouseEnter}
            onMouseLeave={handleCardMouseLeave}
            style={{
              position: 'absolute',
              // Dynamically position beside node with boundary constraints
              left: Math.max(20, Math.min(680, activeHoverNode.screenX - 110)),
              top: Math.max(20, Math.min(360, activeHoverNode.screenY - 145)),
              background: 'var(--bg-card)',
              border: activeHoverNode.isRecalibrated ? '2px solid var(--leaf-green-calibrated)' : activeHoverNode.isDrifting ? '2px solid var(--mustard-amber-drift)' : '1.5px solid var(--border-sand-dark)',
              borderRadius: '14px',
              padding: '0.85rem 1.15rem',
              boxShadow: activeHoverNode.isRecalibrated ? '0 12px 30px rgba(69, 186, 130, 0.25)' : activeHoverNode.isDrifting ? '0 12px 30px rgba(217, 154, 24, 0.25)' : 'var(--shadow-lg)',
              zIndex: 10,
              minWidth: '240px',
              pointerEvents: 'auto',
              backdropFilter: 'blur(8px)',
              animation: 'fadeIn 0.15s ease-out',
            }}
          >
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <span style={{
                  width: '8px',
                  height: '8px',
                  borderRadius: '50%',
                  background: activeHoverNode.isRecalibrated ? 'var(--leaf-green-calibrated)' : activeHoverNode.isDrifting ? 'var(--mustard-amber-drift)' : 'var(--leaf-green-calibrated)'
                }} />
                <h4 style={{ fontSize: '0.92rem', fontWeight: 800, fontFamily: 'var(--font-heading)', color: 'var(--navy-dark)', margin: 0 }}>
                  {activeHoverNode.name}
                </h4>
              </div>

              <span style={{
                fontSize: '0.68rem',
                fontFamily: 'var(--font-mono)',
                fontWeight: 700,
                padding: '2px 6px',
                borderRadius: '4px',
                background: activeHoverNode.isRecalibrated ? 'var(--leaf-green-light)' : activeHoverNode.isDrifting ? 'var(--mustard-amber-light)' : 'var(--leaf-green-light)',
                color: activeHoverNode.isRecalibrated ? 'var(--leaf-green-calibrated)' : activeHoverNode.isDrifting ? 'var(--mustard-amber-drift)' : 'var(--leaf-green-calibrated)',
              }}>
                {activeHoverNode.isRecalibrated ? 'RECALIBRATED ✓' : activeHoverNode.isDrifting ? 'DRIFT ALERT' : 'OPTIMAL'}
              </span>
            </div>

            {/* Sensor Readings Breakdown (Minimal & High Contrast) */}
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
              fontSize: '0.76rem',
              fontFamily: 'var(--font-mono)',
              borderTop: '1px solid var(--border-sand-gray)',
              paddingTop: '6px',
              marginTop: '4px',
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Raw Soil VWC:</span>
                <strong style={{ color: activeHoverNode.isDrifting ? 'var(--terracotta-raw)' : 'var(--navy-dark)' }}>
                  {activeHoverNode.telem ? `${activeHoverNode.telem.initial_moisture_vwc.toFixed(3)} m³/m³` : '0.245 m³/m³'}
                </strong>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Corrected VWC:</span>
                <strong style={{ color: 'var(--leaf-green-calibrated)' }}>
                  {activeHoverNode.telem ? `${activeHoverNode.telem.corrected_moisture_vwc.toFixed(3)} m³/m³` : '0.245 m³/m³'}
                </strong>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Peer Median Ref:</span>
                <span style={{ color: 'var(--indigo-peer)' }}>
                  {activeHoverNode.telem?.peer_median_vwc != null ? `${activeHoverNode.telem.peer_median_vwc.toFixed(3)} m³/m³` : '0.245 m³/m³'}
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Sensor Voltage / ADC:</span>
                <strong style={{ color: 'var(--navy-dark)' }}>
                  {activeHoverNode.telem ? `${activeHoverNode.telem.sensor_voltage_v.toFixed(3)} V (${activeHoverNode.telem.raw_adc})` : '--'}
                </strong>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Probe Depth:</span>
                <span style={{ color: 'var(--navy-dark)' }}>{activeHoverNode.depthStr}</span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>RF Signal Link:</span>
                <span style={{ color: 'var(--text-secondary)' }}>
                  {activeHoverNode.telem ? `${activeHoverNode.telem.rssi_dbm} dBm | LQI ${activeHoverNode.telem.lqi}` : '-68 dBm'}
                </span>
              </div>
            </div>

            {/* Quick Inspect Button */}
            {onInspectNode && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onInspectNode(activeHoverNode.id);
                }}
                style={{
                  width: '100%',
                  marginTop: '8px',
                  padding: '5px 10px',
                  borderRadius: '6px',
                  border: '1px solid var(--border-sand-dark)',
                  background: 'var(--bg-card-subtle)',
                  color: 'var(--navy-dark)',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '4px',
                  transition: 'all 0.15s ease',
                }}
              >
                <ExternalLink size={12} />
                <span>Open Diagnostic Inspector</span>
              </button>
            )}
          </div>
        )}

        {/* Active Nodes Empty Overlay when liveOnly has 0 nodes */}
        {liveOnly && projectedNodes.length === 0 && (
          <div style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none',
          }}>
            <div style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-sand-gray)',
              padding: '1rem 1.5rem',
              borderRadius: '14px',
              boxShadow: 'var(--shadow-md)',
              textAlign: 'center',
              fontSize: '0.84rem',
              color: 'var(--text-secondary)',
            }}>
              <strong style={{ color: 'var(--navy-dark)', display: 'block', marginBottom: '4px' }}>
                Waiting for Live Hardware Nodes...
              </strong>
              Connect ESP32 sensors via Wi-Fi (`POST /api/telemetry`) to visualize active nodes in real time.
            </div>
          </div>
        )}

        {/* 3D Navigation Hint Overlay */}
        <div style={{
          position: 'absolute',
          bottom: '12px',
          left: '16px',
          fontSize: '0.72rem',
          color: 'var(--text-secondary)',
          background: 'var(--bg-card)',
          padding: '4px 10px',
          borderRadius: '8px',
          border: '1px solid var(--border-sand-gray)',
          boxShadow: 'var(--shadow-sm)',
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
        }}>
          <span>🖱️</span>
          <span>Click & Drag to rotate 3D mesh • Scroll to zoom • Hover/Click node for telemetry</span>
        </div>

        {/* 15 Links Consensus Status Pill */}
        <div style={{
          position: 'absolute',
          bottom: '12px',
          right: '16px',
          fontSize: '0.72rem',
          fontFamily: 'var(--font-mono)',
          color: 'var(--text-secondary)',
          background: 'var(--bg-card)',
          padding: '4px 10px',
          borderRadius: '8px',
          border: '1px solid var(--border-sand-gray)',
          boxShadow: 'var(--shadow-sm)',
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
        }}>
          <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: isRecalibrated ? 'var(--leaf-green-calibrated)' : 'var(--indigo-peer)' }} />
          <span>🛰️ NASA Area Ref ({displayNasaVwc.toFixed(3)} m³/m³) • {peerEdges.length} Active Mesh Link{peerEdges.length === 1 ? '' : 's'}</span>
        </div>
      </div>
    </div>
  );
};
