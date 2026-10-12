import React, { useState, useEffect, useRef } from 'react';
import { 
  ArrowRight, 
  Activity, 
  Cpu, 
  Compass, 
  MapPin, 
  AlertOctagon, 
  Lightbulb, 
  Trophy, 
  Clock, 
  Boxes, 
  ShieldCheck, 
  Zap, 
  Radio, 
  Satellite, 
  BarChart3,
  Sparkles
} from 'lucide-react';
import type { NavPage } from '../components/layout/Header';

interface HomeViewProps {
  onNavigate: (page: NavPage) => void;
  theme: 'light' | 'dark';
}

interface JourneyStep {
  id: string;
  tag: string;
  title: string;
  subtitle: string;
  badge: string;
  icon: React.ReactNode;
  content: string;
  highlights: { label: string; value: string }[];
  locationCoord: string;
  colorVar: string;
}

const JOURNEY_STEPS: JourneyStep[] = [
  {
    id: 'problem',
    tag: 'WAYPOINT 01',
    title: 'The Problem',
    subtitle: 'Sensor-to-Soil Contact Degradation & Signal Drift',
    badge: 'Critical Challenge',
    icon: <AlertOctagon size={22} />,
    colorVar: 'var(--terracotta-raw)',
    locationCoord: 'FIELD GRID A-12 • ROOTZONE DEPTH 15CM',
    content: 'In precision agriculture, capacitive and resistive soil moisture sensors suffer significant measurement drift over time. Thermal expansion cycles, bio-film accumulation, soil settlement, and salinity fluctuations shift the analog-to-digital conversion (ADC) baseline by up to ±18% VWC. This results in severe under/over-irrigation and crop yield loss.',
    highlights: [
      { label: 'Uncalibrated Drift Error', value: 'Up to ±18% VWC' },
      { label: 'Physical Recalibration Cost', value: '$85 / acre / season' },
      { label: 'Root Disturbance Impact', value: 'High Plant Stress' },
    ]
  },
  {
    id: 'solution',
    tag: 'WAYPOINT 02',
    title: 'The Solution',
    subtitle: 'Autonomous In-Situ Mathematical Self-Calibration',
    badge: 'Core Innovation',
    icon: <Lightbulb size={22} />,
    colorVar: 'var(--leaf-green-calibrated)',
    locationCoord: 'EMBEDDED EDGE ALGORITHM • MESH GATEWAY',
    content: 'SoilSync eliminates physical probe removal through an autonomous mathematical calibration engine. By cross-referencing multi-node spatial consensus, diurnal soil temperature hysteresis modeling, and NASA SMAP microwave radiometry, the system detects drift and dynamically recalibrates the conversion curve in software.',
    highlights: [
      { label: 'Recalibration Method', value: 'Software-Only Multi-Point' },
      { label: 'Soil Disturbance', value: 'Zero Physical Contact' },
      { label: 'Calibration Latency', value: '< 1.5s Automated Execution' },
    ]
  },
  {
    id: 'outcome',
    tag: 'WAYPOINT 03',
    title: 'Main Outcome',
    subtitle: 'Continuous Precision Moisture Intelligence',
    badge: 'Key Deliverable',
    icon: <Trophy size={22} />,
    colorVar: 'var(--mustard-amber-drift)',
    locationCoord: 'PRECISION IRRIGATION DISPATCH • CLOUD ANALYTICS',
    content: 'Delivers continuous, research-grade volumetric water content accuracy (R² > 0.96) across large-scale farm deployments. Irrigation controllers receive verified, drift-corrected moisture telemetry, reducing false watering triggers by 94% and optimizing freshwater usage across diverse crop cycles.',
    highlights: [
      { label: 'Moisture Data Accuracy', value: 'R² > 0.96 vs Lab Gravimetric' },
      { label: 'Water Conservation', value: '28% - 35% Savings' },
      { label: 'False Irrigation Triggers', value: '-94% Reduction' },
    ]
  },
  {
    id: 'status',
    tag: 'WAYPOINT 04',
    title: 'Current Project Status',
    subtitle: 'Phase 2 Prototype Validated with 3-Node Mesh Testbed',
    badge: 'Live & Operational',
    icon: <Clock size={22} />,
    colorVar: 'var(--indigo-peer)',
    locationCoord: 'VIT PUNE EDI TEST FIELD • TELEMETRY ACTIVE',
    content: 'The physical 3-node ESP32 mesh prototype is fully constructed and operational with 868 MHz LoRa connectivity. The live simulation engine models gradual drift, sudden calibration shocks, biofouling, and thermal hysteresis in real-time, accompanied by automated CSV ingestion and REST API streaming capabilities.',
    highlights: [
      { label: 'Testbed Nodes', value: '3 Active Mesh Nodes' },
      { label: 'Radio Protocol', value: 'LoRa 868 MHz + REST' },
      { label: 'Drift Scenarios Validated', value: '4 Environmental Modes' },
    ]
  },
  {
    id: 'technical-blocks',
    tag: 'WAYPOINT 05',
    title: 'Technical Blocks',
    subtitle: 'End-to-End IoT Mesh & Computational Architecture',
    badge: 'Architecture',
    icon: <Boxes size={22} />,
    colorVar: 'var(--sky-blue-smap)',
    locationCoord: 'HARDWARE • EDGE COMPUTE • CLOUD PIPELINE',
    content: 'Modular architecture structured into 4 primary layers: 1) Capacitive Sensor Nodes with high-precision ADC, 2) ESP32 Mesh Gateway coordinating peer consensus, 3) Real-time Mathematical Recalibration Engine executing polynomial temperature-corrected regressions, and 4) Interactive Scientific Visualization Dashboard.',
    highlights: [
      { label: 'Edge Microcontroller', value: 'ESP32 Dual-Core 240MHz' },
      { label: 'Regression Engine', value: '2nd-Degree Polynomial + Kalman' },
      { label: 'Satellite Layer', value: 'NASA SMAP L3 9km Resolution' },
    ]
  },
  {
    id: 'sdg-alignment',
    tag: 'WAYPOINT 06',
    title: 'SDG Alignment',
    subtitle: 'Sustainable Development Goals Impact',
    badge: 'UN Global Goals',
    icon: <ShieldCheck size={22} />,
    colorVar: 'var(--leaf-green-calibrated)',
    locationCoord: 'GLOBAL IMPACT • SUSTAINABLE AGTECH',
    content: 'Engineered in direct alignment with UN Sustainable Development Goals: SDG 2 (Zero Hunger) through enhanced crop yield resilience, SDG 9 (Industry, Innovation & Infrastructure) by providing low-cost autonomous sensing hardware, and SDG 13 (Climate Action) by conserving vital agricultural freshwater reservoirs.',
    highlights: [
      { label: 'SDG 2: Zero Hunger', value: 'Food Security & Crop Yield' },
      { label: 'SDG 9: Innovation', value: 'Accessible Low-Cost AgTech' },
      { label: 'SDG 13: Climate Action', value: 'Resource-Efficient Agriculture' },
    ]
  },
];

export const HomeView: React.FC<HomeViewProps> = ({ onNavigate, theme }) => {
  const [activeStepIndex, setActiveStepIndex] = useState<number>(0);
  const [reachedIndices, setReachedIndices] = useState<number[]>([0]);
  const stepRefs = useRef<(HTMLDivElement | null)[]>([]);

  // IntersectionObserver to accurately track visibility and trigger glowing + scroll-revealed layering
  useEffect(() => {
    const observerOptions = {
      root: null,
      rootMargin: '-15% 0px -25% 0px',
      threshold: [0.15, 0.45],
    };

    const handleIntersect: IntersectionObserverCallback = (entries) => {
      entries.forEach((entry) => {
        const indexStr = entry.target.getAttribute('data-step-index');
        if (indexStr !== null) {
          const index = parseInt(indexStr, 10);
          if (entry.isIntersecting) {
            setActiveStepIndex(index);
            setReachedIndices((prev) => (prev.includes(index) ? prev : [...prev, index]));
          }
        }
      });
    };

    const observer = new IntersectionObserver(handleIntersect, observerOptions);

    stepRefs.current.forEach((ref) => {
      if (ref) observer.observe(ref);
    });

    return () => observer.disconnect();
  }, []);

  const scrollToStep = (index: number) => {
    setActiveStepIndex(index);
    setReachedIndices((prev) => (prev.includes(index) ? prev : [...prev, index]));
    const targetEl = stepRefs.current[index];
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const isDark = theme === 'dark';

  return (
    <div style={{ maxWidth: '1440px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '6rem' }}>
      
      {/* =========================================================================
          HERO SECTION
          Expanded dimension, detailed project specs, theme-adaptive minimal images,
          and robust high-contrast buttons for both Light & Dark modes.
         ========================================================================= */}
      <section style={{
        minHeight: 'calc(90vh - 75px)',
        display: 'grid',
        gridTemplateColumns: 'minmax(420px, 1.2fr) minmax(400px, 1fr)',
        gap: '4.5rem',
        alignItems: 'center',
        padding: '2rem 0',
      }}>
        {/* Left Hero Column */}
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '1.75rem' }}>
          
          {/* Tag & Sub-Heading */}
          <div>
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
              background: isDark ? 'rgba(69, 186, 130, 0.16)' : 'var(--leaf-green-light)',
              color: 'var(--leaf-green-calibrated)',
              padding: '0.45rem 1rem',
              borderRadius: '24px',
              fontSize: '0.8rem',
              fontWeight: 700,
              fontFamily: 'var(--font-mono)',
              marginBottom: '1.25rem',
              border: '1px solid rgba(69, 186, 130, 0.3)',
            }}>
              <Sparkles size={14} />
              <span>AUTONOMOUS DRIFT RECALIBRATION PLATFORM</span>
            </div>

            <h1 style={{
              fontSize: 'clamp(3rem, 5.2vw, 4.5rem)',
              fontWeight: 800,
              fontFamily: 'var(--font-heading)',
              color: 'var(--navy-dark)',
              lineHeight: 1.05,
              letterSpacing: '-0.04em',
              marginBottom: '1.15rem',
            }}>
              SoilSync
            </h1>

            <p style={{
              fontSize: 'clamp(1.1rem, 1.6vw, 1.3rem)',
              color: 'var(--text-primary)',
              fontWeight: 600,
              lineHeight: 1.45,
              marginBottom: '0.85rem',
            }}>
              Soil-to-Sensor Drift Self-Calibrating Mesh Network for Precision Agriculture.
            </p>

            <p style={{
              fontSize: '0.92rem',
              color: 'var(--text-secondary)',
              lineHeight: 1.65,
              maxWidth: '620px',
            }}>
              Eliminating physical sensor extraction through multi-source mathematical calibration. Combines edge polynomial regressions, 868 MHz LoRa peer neighbor consensus, and NASA SMAP microwave satellite radiometry for verified, uninterrupted volumetric water content (VWC) intelligence.
            </p>
          </div>

          {/* Detailed Architecture Spec Grid */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: '1rem',
            background: 'var(--bg-card)',
            border: '1px solid var(--border-sand-gray)',
            borderRadius: '16px',
            padding: '1rem 1.25rem',
            boxShadow: 'var(--shadow-sm)',
          }}>
            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>CALIBRATION</div>
              <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--leaf-green-calibrated)', marginTop: '2px' }}>Zero Extraction</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>In-situ polynomial</div>
            </div>

            <div style={{ borderLeft: '1px solid var(--border-sand-gray)', paddingLeft: '1rem' }}>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>MESH NETWORK</div>
              <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--indigo-peer)', marginTop: '2px' }}>868 MHz LoRa</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>3-Node consensus</div>
            </div>

            <div style={{ borderLeft: '1px solid var(--border-sand-gray)', paddingLeft: '1rem' }}>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>MACRO TRUTH</div>
              <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--sky-blue-smap)', marginTop: '2px' }}>NASA SMAP</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Satellite fusion</div>
            </div>
          </div>

          {/* Lower Left Action Buttons - FIXED Contrast for both Light and Dark */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.25rem', marginTop: '0.5rem' }}>
            {/* Button 1: Explore Sensor Reading -> Nodes */}
            <button
              onClick={() => onNavigate('nodes')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.75rem',
                // High contrast in both light (#1F3445) and dark (#45BA82)
                background: isDark ? '#45BA82' : '#1F3445',
                color: isDark ? '#10161D' : '#FFFDF8',
                padding: '1rem 2rem',
                borderRadius: '14px',
                border: 'none',
                fontSize: '1rem',
                fontWeight: 700,
                fontFamily: 'var(--font-heading)',
                cursor: 'pointer',
                boxShadow: isDark ? '0 8px 24px rgba(69, 186, 130, 0.3)' : '0 8px 24px rgba(31, 52, 69, 0.25)',
                transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = 'translateY(-3px)';
                e.currentTarget.style.filter = 'brightness(1.08)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'translateY(0)';
                e.currentTarget.style.filter = 'brightness(1)';
              }}
            >
              <Activity size={20} color={isDark ? '#10161D' : '#45BA82'} />
              <span>Explore Sensor Reading</span>
              <ArrowRight size={18} />
            </button>

            {/* Button 2: Simulate Drift -> Simulations */}
            <button
              onClick={() => onNavigate('simulations')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.75rem',
                background: 'var(--bg-card)',
                color: 'var(--navy-dark)',
                padding: '1rem 2rem',
                borderRadius: '14px',
                border: isDark ? '1.5px solid #3A4E63' : '1.5px solid var(--border-sand-dark)',
                fontSize: '1rem',
                fontWeight: 700,
                fontFamily: 'var(--font-heading)',
                cursor: 'pointer',
                boxShadow: 'var(--shadow-sm)',
                transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = 'translateY(-3px)';
                e.currentTarget.style.background = 'var(--bg-card-subtle)';
                e.currentTarget.style.borderColor = 'var(--mustard-amber-drift)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'translateY(0)';
                e.currentTarget.style.background = 'var(--bg-card)';
                e.currentTarget.style.borderColor = isDark ? '#3A4E63' : 'var(--border-sand-dark)';
              }}
            >
              <Cpu size={20} color="var(--mustard-amber-drift)" />
              <span>Simulate Drift</span>
            </button>
          </div>

        </div>

        {/* Right Hero Column: Minimalist Theme-Adaptive Image */}
        <div style={{
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '100%',
        }}>
          {/* Minimalist Card Wrapper */}
          <div style={{
            position: 'relative',
            width: '100%',
            maxWidth: '580px',
            aspectRatio: '1/1',
            borderRadius: '28px',
            overflow: 'hidden',
            border: isDark ? '1px solid rgba(255, 255, 255, 0.1)' : '1px solid var(--border-sand-gray)',
            boxShadow: isDark ? '0 24px 60px rgba(0, 0, 0, 0.5)' : '0 20px 50px rgba(31, 52, 69, 0.08)',
            background: isDark ? '#10161D' : '#F7F3EA',
            transition: 'all 0.5s ease',
          }}>
            {/* Dynamic Light/Dark Minimal Image Switch */}
            <img 
              src={isDark ? '/plant_sensor_dark.jpg' : '/plant_sensor_light.jpg'} 
              alt="Minimal digital illustration of soil moisture sensor probe in seedling rootzone"
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                display: 'block',
                transition: 'transform 0.6s ease, opacity 0.4s ease',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = 'scale(1.02)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'scale(1)';
              }}
            />

            {/* Clean Minimalist Bottom Floating Bar */}
            <div style={{
              position: 'absolute',
              bottom: '16px',
              left: '16px',
              right: '16px',
              background: isDark ? 'rgba(24, 32, 41, 0.88)' : 'rgba(255, 253, 248, 0.92)',
              backdropFilter: 'blur(12px)',
              border: isDark ? '1px solid rgba(255,255,255,0.12)' : '1px solid var(--border-sand-gray)',
              borderRadius: '16px',
              padding: '0.85rem 1.25rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              boxShadow: 'var(--shadow-sm)',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <div style={{
                  width: '9px',
                  height: '9px',
                  borderRadius: '50%',
                  background: 'var(--leaf-green-calibrated)',
                  boxShadow: '0 0 8px var(--leaf-green-calibrated)',
                }} />
                <div>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--navy-dark)' }}>
                    Active Rootzone Telemetry
                  </div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>
                    Soil VWC: 32.4% • In-Situ Mathematical Correction
                  </div>
                </div>
              </div>

              <span style={{
                fontSize: '0.68rem',
                fontFamily: 'var(--font-mono)',
                background: isDark ? 'rgba(69, 186, 130, 0.18)' : 'var(--leaf-green-light)',
                color: 'var(--leaf-green-calibrated)',
                padding: '3px 8px',
                borderRadius: '6px',
                fontWeight: 700,
              }}>
                CALIBRATED
              </span>
            </div>
          </div>
        </div>
      </section>


      {/* =========================================================================
          SECTION 2: PROJECT JOURNEY MAP (Layered Scroll Reveal Expedition)
          - Floating naturally below Hero.
          - Each destination lights up when the user reaches it.
          - Future unreached sections remain transparent/blurred until reached on scroll.
         ========================================================================= */}
      <section style={{
        position: 'relative',
        padding: '3rem 0 5rem',
      }}>
        {/* Journey Header */}
        <div style={{ textAlign: 'center', maxWidth: '750px', margin: '0 auto 3.5rem' }}>
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            background: 'var(--bg-card-subtle)',
            border: '1px solid var(--border-sand-gray)',
            padding: '0.35rem 0.85rem',
            borderRadius: '20px',
            fontSize: '0.76rem',
            fontWeight: 700,
            fontFamily: 'var(--font-mono)',
            color: 'var(--indigo-peer)',
            marginBottom: '1rem',
          }}>
            <Compass size={14} />
            <span>INTERACTIVE PROJECT EXPEDITION</span>
          </div>

          <h2 style={{
            fontSize: 'clamp(2rem, 3.5vw, 2.75rem)',
            fontWeight: 800,
            fontFamily: 'var(--font-heading)',
            color: 'var(--navy-dark)',
            letterSpacing: '-0.03em',
            lineHeight: 1.15,
            marginBottom: '0.85rem',
          }}>
            The SoilSync Journey
          </h2>
          <p style={{ fontSize: '1rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            Scroll through the expedition map below. Each milestone reveals as you travel along the route.
          </p>
        </div>

        {/* Sticky Waypoint Navigation Radar */}
        <div style={{
          position: 'sticky',
          top: '75px',
          zIndex: 60,
          background: isDark ? 'rgba(24, 32, 41, 0.92)' : 'rgba(255, 253, 248, 0.92)',
          backdropFilter: 'blur(14px)',
          border: '1px solid var(--border-sand-gray)',
          borderRadius: '18px',
          padding: '0.75rem 1.25rem',
          boxShadow: 'var(--shadow-md)',
          marginBottom: '4rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.75rem',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <MapPin size={18} color="var(--terracotta-raw)" />
            <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--navy-dark)', fontFamily: 'var(--font-heading)' }}>
              Current Milestone:
            </span>
            <span style={{
              fontSize: '0.75rem',
              fontFamily: 'var(--font-mono)',
              background: 'var(--bg-card-subtle)',
              padding: '2px 8px',
              borderRadius: '6px',
              color: 'var(--navy-dark)',
              fontWeight: 700,
            }}>
              Waypoint {activeStepIndex + 1} of {JOURNEY_STEPS.length}
            </span>
          </div>

          {/* Waypoint Clickable Buttons */}
          <div style={{ display: 'flex', gap: '0.45rem', overflowX: 'auto', padding: '2px 0' }}>
            {JOURNEY_STEPS.map((step, idx) => {
              const isCurrent = activeStepIndex === idx;
              const hasReached = reachedIndices.includes(idx);

              return (
                <button
                  key={step.id}
                  onClick={() => scrollToStep(idx)}
                  style={{
                    padding: '0.35rem 0.75rem',
                    borderRadius: '8px',
                    border: '1px solid',
                    borderColor: isCurrent ? step.colorVar : 'transparent',
                    background: isCurrent ? 'var(--bg-card-subtle)' : 'transparent',
                    color: isCurrent ? 'var(--navy-dark)' : hasReached ? 'var(--text-secondary)' : 'var(--text-muted)',
                    fontSize: '0.75rem',
                    fontWeight: isCurrent ? 700 : 500,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    transition: 'all 0.2s ease',
                    whiteSpace: 'nowrap',
                    opacity: hasReached ? 1 : 0.6,
                  }}
                >
                  <span style={{
                    width: '7px',
                    height: '7px',
                    borderRadius: '50%',
                    background: isCurrent ? step.colorVar : hasReached ? 'var(--leaf-green-calibrated)' : 'var(--border-sand-dark)',
                  }} />
                  <span>{step.title}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Travel Map Layout Container */}
        <div style={{ position: 'relative', maxWidth: '1100px', margin: '0 auto' }}>
          
          {/* Central Vertical Route Line */}
          <div style={{
            position: 'absolute',
            top: '40px',
            bottom: '40px',
            left: '50%',
            width: '4px',
            transform: 'translateX(-50%)',
            background: isDark ? '#202C38' : 'var(--border-sand-gray)',
            borderRadius: '4px',
            zIndex: 0,
          }}>
            {/* Dynamic Progress Fill Line - only fills to active reached step */}
            <div style={{
              width: '100%',
              height: `${((activeStepIndex + 0.5) / JOURNEY_STEPS.length) * 100}%`,
              background: 'linear-gradient(180deg, var(--leaf-green-calibrated) 0%, var(--terracotta-raw) 100%)',
              transition: 'height 0.4s cubic-bezier(0.4, 0, 0.2, 1)',
              borderRadius: '4px',
              boxShadow: '0 0 14px rgba(69, 186, 130, 0.6)',
            }} />
          </div>

          {/* Journey Waypoints List with Layered Scroll Reveal */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '5rem', position: 'relative', zIndex: 1 }}>
            {JOURNEY_STEPS.map((step, index) => {
              const isEven = index % 2 === 0;
              const isCurrent = activeStepIndex === index;
              const hasReached = reachedIndices.includes(index);

              return (
                <div
                  key={step.id}
                  data-step-index={index}
                  ref={(el) => { stepRefs.current[index] = el; }}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 70px 1fr',
                    alignItems: 'center',
                    gap: '2rem',
                    // Layered scroll reveal: transparent and blurred until reached
                    opacity: hasReached ? 1 : 0.08,
                    filter: hasReached ? 'none' : 'blur(5px)',
                    transform: hasReached ? 'translateY(0)' : 'translateY(35px)',
                    transition: 'all 0.6s cubic-bezier(0.16, 1, 0.3, 1)',
                    pointerEvents: hasReached ? 'auto' : 'none',
                  }}
                >
                  {/* Left Column Content (when isEven) or Waypoint Label */}
                  {isEven ? (
                    <div style={{
                      background: 'var(--bg-card)',
                      border: `1.5px solid ${isCurrent ? step.colorVar : 'var(--border-sand-gray)'}`,
                      borderRadius: '22px',
                      padding: '2.25rem',
                      boxShadow: isCurrent 
                        ? (isDark ? `0 16px 40px rgba(0,0,0,0.5), 0 0 24px ${step.colorVar}30` : `var(--shadow-lg), 0 0 20px ${step.colorVar}25`)
                        : 'var(--shadow-sm)',
                      transition: 'all 0.35s cubic-bezier(0.4, 0, 0.2, 1)',
                      transform: isCurrent ? 'scale(1.02)' : 'scale(1)',
                    }}>
                      {/* Tag & Location */}
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
                        <span style={{ fontSize: '0.72rem', fontFamily: 'var(--font-mono)', fontWeight: 700, color: step.colorVar }}>
                          {step.tag}
                        </span>
                        <span style={{ fontSize: '0.68rem', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
                          {step.locationCoord}
                        </span>
                      </div>

                      <h3 style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--navy-dark)', fontFamily: 'var(--font-heading)', margin: '0 0 0.4rem' }}>
                        {step.title}
                      </h3>
                      <div style={{ fontSize: '0.88rem', color: step.colorVar, fontWeight: 600, marginBottom: '1.1rem' }}>
                        {step.subtitle}
                      </div>

                      <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: '1.5rem' }}>
                        {step.content}
                      </p>

                      {/* Stat Highlights */}
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '0.75rem' }}>
                        {step.highlights.map((h, i) => (
                          <div key={i} style={{
                            background: 'var(--bg-card-subtle)',
                            padding: '0.65rem 0.9rem',
                            borderRadius: '12px',
                            border: '1px solid var(--border-sand-gray)',
                          }}>
                            <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>{h.label}</div>
                            <div style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--navy-dark)', fontFamily: 'var(--font-heading)', marginTop: '2px' }}>
                              {h.value}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div style={{ textAlign: 'right', padding: '1rem' }}>
                      <span style={{
                        fontSize: '0.75rem',
                        fontFamily: 'var(--font-mono)',
                        color: hasReached ? 'var(--text-secondary)' : 'var(--text-muted)',
                        fontWeight: 600,
                        letterSpacing: '0.05em',
                      }}>
                        {hasReached ? `MILESTONE 0${index + 1}` : 'SCROLL TO UNLOCK'}
                      </span>
                    </div>
                  )}

                  {/* Center Map Waypoint Dot */}
                  <div style={{ display: 'flex', justifyContent: 'center' }}>
                    <div
                      onClick={() => scrollToStep(index)}
                      style={{
                        width: '56px',
                        height: '56px',
                        borderRadius: '50%',
                        background: isCurrent ? step.colorVar : hasReached ? 'var(--bg-card-subtle)' : 'var(--bg-card)',
                        color: isCurrent ? '#FFFDF8' : hasReached ? step.colorVar : 'var(--text-muted)',
                        border: `3.5px solid ${isCurrent ? '#FFFDF8' : hasReached ? step.colorVar : 'var(--border-sand-dark)'}`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        boxShadow: isCurrent 
                          ? `0 0 24px ${step.colorVar}, var(--shadow-lg)` 
                          : 'var(--shadow-md)',
                        transform: isCurrent ? 'scale(1.18)' : 'scale(1)',
                        transition: 'all 0.35s cubic-bezier(0.4, 0, 0.2, 1)',
                      }}
                      title={`Waypoint ${index + 1}: ${step.title}`}
                    >
                      {step.icon}
                    </div>
                  </div>

                  {/* Right Column Content (when !isEven) */}
                  {!isEven ? (
                    <div style={{
                      background: 'var(--bg-card)',
                      border: `1.5px solid ${isCurrent ? step.colorVar : 'var(--border-sand-gray)'}`,
                      borderRadius: '22px',
                      padding: '2.25rem',
                      boxShadow: isCurrent 
                        ? (isDark ? `0 16px 40px rgba(0,0,0,0.5), 0 0 24px ${step.colorVar}30` : `var(--shadow-lg), 0 0 20px ${step.colorVar}25`)
                        : 'var(--shadow-sm)',
                      transition: 'all 0.35s cubic-bezier(0.4, 0, 0.2, 1)',
                      transform: isCurrent ? 'scale(1.02)' : 'scale(1)',
                    }}>
                      {/* Tag & Location */}
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
                        <span style={{ fontSize: '0.72rem', fontFamily: 'var(--font-mono)', fontWeight: 700, color: step.colorVar }}>
                          {step.tag}
                        </span>
                        <span style={{ fontSize: '0.68rem', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
                          {step.locationCoord}
                        </span>
                      </div>

                      <h3 style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--navy-dark)', fontFamily: 'var(--font-heading)', margin: '0 0 0.4rem' }}>
                        {step.title}
                      </h3>
                      <div style={{ fontSize: '0.88rem', color: step.colorVar, fontWeight: 600, marginBottom: '1.1rem' }}>
                        {step.subtitle}
                      </div>

                      <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: '1.5rem' }}>
                        {step.content}
                      </p>

                      {/* Stat Highlights */}
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '0.75rem' }}>
                        {step.highlights.map((h, i) => (
                          <div key={i} style={{
                            background: 'var(--bg-card-subtle)',
                            padding: '0.65rem 0.9rem',
                            borderRadius: '12px',
                            border: '1px solid var(--border-sand-gray)',
                          }}>
                            <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>{h.label}</div>
                            <div style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--navy-dark)', fontFamily: 'var(--font-heading)', marginTop: '2px' }}>
                              {h.value}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div style={{ textAlign: 'left', padding: '1rem' }}>
                      <span style={{
                        fontSize: '0.75rem',
                        fontFamily: 'var(--font-mono)',
                        color: hasReached ? 'var(--text-secondary)' : 'var(--text-muted)',
                        fontWeight: 600,
                        letterSpacing: '0.05em',
                      }}>
                        {hasReached ? `MILESTONE 0${index + 1}` : 'SCROLL TO UNLOCK'}
                      </span>
                    </div>
                  )}

                </div>
              );
            })}
          </div>
        </div>
      </section>


      {/* =========================================================================
          SECTION 3: FEATURES SECTION
          4 features in 4 equal horizontal boxes with refined styling
         ========================================================================= */}
      <section style={{
        padding: '2rem 0 4rem',
      }}>
        <div style={{ textAlign: 'center', maxWidth: '680px', margin: '0 auto 3rem' }}>
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            background: isDark ? 'rgba(69, 186, 130, 0.16)' : 'var(--leaf-green-light)',
            color: 'var(--leaf-green-calibrated)',
            padding: '0.35rem 0.85rem',
            borderRadius: '20px',
            fontSize: '0.76rem',
            fontWeight: 700,
            fontFamily: 'var(--font-mono)',
            marginBottom: '0.85rem',
          }}>
            <Zap size={14} />
            <span>CORE CAPABILITIES</span>
          </div>
          <h2 style={{
            fontSize: 'clamp(1.85rem, 3vw, 2.4rem)',
            fontWeight: 800,
            fontFamily: 'var(--font-heading)',
            color: 'var(--navy-dark)',
            letterSpacing: '-0.03em',
            margin: '0 0 0.5rem',
          }}>
            Engineered for Precision & Longevity
          </h2>
          <p style={{ fontSize: '0.94rem', color: 'var(--text-secondary)' }}>
            Four foundational pillars powering autonomous sensor-to-soil reliability in any field condition.
          </p>
        </div>

        {/* 4 Equal Horizontal Feature Boxes */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
          gap: '1.5rem',
        }}>
          
          {/* Feature 1 */}
          <div style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-sand-gray)',
            borderRadius: '20px',
            padding: '1.85rem 1.6rem',
            boxShadow: 'var(--shadow-sm)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.transform = 'translateY(-5px)';
            e.currentTarget.style.borderColor = 'var(--leaf-green-calibrated)';
            e.currentTarget.style.boxShadow = 'var(--shadow-md)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.transform = 'translateY(0)';
            e.currentTarget.style.borderColor = 'var(--border-sand-gray)';
            e.currentTarget.style.boxShadow = 'var(--shadow-sm)';
          }}
          >
            <div>
              <div style={{
                width: '46px',
                height: '46px',
                borderRadius: '12px',
                background: isDark ? 'rgba(69, 186, 130, 0.16)' : 'var(--leaf-green-light)',
                color: 'var(--leaf-green-calibrated)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: '1.25rem',
              }}>
                <Zap size={22} />
              </div>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--navy-dark)', fontFamily: 'var(--font-heading)', marginBottom: '0.5rem' }}>
                Autonomous Recalibration
              </h3>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                Dynamically adjusts ADC conversion curves using mathematical regression without digging up sensors or disturbing roots.
              </p>
            </div>
            <div style={{
              marginTop: '1.5rem',
              paddingTop: '0.85rem',
              borderTop: '1px solid var(--border-sand-gray)',
              fontSize: '0.74rem',
              fontFamily: 'var(--font-mono)',
              color: 'var(--leaf-green-calibrated)',
              fontWeight: 700,
            }}>
              Zero Soil Disturbance
            </div>
          </div>

          {/* Feature 2 */}
          <div style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-sand-gray)',
            borderRadius: '20px',
            padding: '1.85rem 1.6rem',
            boxShadow: 'var(--shadow-sm)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.transform = 'translateY(-5px)';
            e.currentTarget.style.borderColor = 'var(--indigo-peer)';
            e.currentTarget.style.boxShadow = 'var(--shadow-md)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.transform = 'translateY(0)';
            e.currentTarget.style.borderColor = 'var(--border-sand-gray)';
            e.currentTarget.style.boxShadow = 'var(--shadow-sm)';
          }}
          >
            <div>
              <div style={{
                width: '46px',
                height: '46px',
                borderRadius: '12px',
                background: isDark ? 'rgba(110, 145, 218, 0.16)' : 'var(--indigo-peer-light)',
                color: 'var(--indigo-peer)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: '1.25rem',
              }}>
                <Radio size={22} />
              </div>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--navy-dark)', fontFamily: 'var(--font-heading)', marginBottom: '0.5rem' }}>
                Multi-Node Consensus
              </h3>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                Peer sensor nodes share localized moisture patterns over 868 MHz LoRa mesh to instantly detect isolated node anomalies.
              </p>
            </div>
            <div style={{
              marginTop: '1.5rem',
              paddingTop: '0.85rem',
              borderTop: '1px solid var(--border-sand-gray)',
              fontSize: '0.74rem',
              fontFamily: 'var(--font-mono)',
              color: 'var(--indigo-peer)',
              fontWeight: 700,
            }}>
              Cross-Node Verification
            </div>
          </div>

          {/* Feature 3 */}
          <div style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-sand-gray)',
            borderRadius: '20px',
            padding: '1.85rem 1.6rem',
            boxShadow: 'var(--shadow-sm)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.transform = 'translateY(-5px)';
            e.currentTarget.style.borderColor = 'var(--sky-blue-smap)';
            e.currentTarget.style.boxShadow = 'var(--shadow-md)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.transform = 'translateY(0)';
            e.currentTarget.style.borderColor = 'var(--border-sand-gray)';
            e.currentTarget.style.boxShadow = 'var(--shadow-sm)';
          }}
          >
            <div>
              <div style={{
                width: '46px',
                height: '46px',
                borderRadius: '12px',
                background: isDark ? 'rgba(77, 188, 235, 0.16)' : 'var(--sky-blue-light)',
                color: 'var(--sky-blue-smap)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: '1.25rem',
              }}>
                <Satellite size={22} />
              </div>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--navy-dark)', fontFamily: 'var(--font-heading)', marginBottom: '0.5rem' }}>
                Satellite Data Fusion
              </h3>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                Integrates NASA SMAP microwave radiometry data as broad-area baseline truth for environmental verification.
              </p>
            </div>
            <div style={{
              marginTop: '1.5rem',
              paddingTop: '0.85rem',
              borderTop: '1px solid var(--border-sand-gray)',
              fontSize: '0.74rem',
              fontFamily: 'var(--font-mono)',
              color: 'var(--sky-blue-smap)',
              fontWeight: 700,
            }}>
              Macro-Scale Telemetry
            </div>
          </div>

          {/* Feature 4 */}
          <div style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-sand-gray)',
            borderRadius: '20px',
            padding: '1.85rem 1.6rem',
            boxShadow: 'var(--shadow-sm)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.transform = 'translateY(-5px)';
            e.currentTarget.style.borderColor = 'var(--mustard-amber-drift)';
            e.currentTarget.style.boxShadow = 'var(--shadow-md)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.transform = 'translateY(0)';
            e.currentTarget.style.borderColor = 'var(--border-sand-gray)';
            e.currentTarget.style.boxShadow = 'var(--shadow-sm)';
          }}
          >
            <div>
              <div style={{
                width: '46px',
                height: '46px',
                borderRadius: '12px',
                background: isDark ? 'rgba(245, 184, 56, 0.16)' : 'var(--mustard-amber-light)',
                color: 'var(--mustard-amber-drift)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: '1.25rem',
              }}>
                <BarChart3 size={22} />
              </div>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--navy-dark)', fontFamily: 'var(--font-heading)', marginBottom: '0.5rem' }}>
                Real-Time Diagnostics
              </h3>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                Sub-second telemetry processing with predictive threshold warning, drift rate computation, and auto-flagging.
              </p>
            </div>
            <div style={{
              marginTop: '1.5rem',
              paddingTop: '0.85rem',
              borderTop: '1px solid var(--border-sand-gray)',
              fontSize: '0.74rem',
              fontFamily: 'var(--font-mono)',
              color: 'var(--mustard-amber-drift)',
              fontWeight: 700,
            }}>
              Predictive Health Alert
            </div>
          </div>

        </div>
      </section>

    </div>
  );
};
