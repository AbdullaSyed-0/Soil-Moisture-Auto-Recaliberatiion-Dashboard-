import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Cpu, Edit3, Globe, Layers, Satellite, ShieldAlert, UserCheck } from 'lucide-react';

export const OverviewView: React.FC = () => {
  // Editable Engineering Team Members
  const [teamMembers, setTeamMembers] = useState([
    { name: 'Firmware Engineer', role: 'Hardware & Zigbee Firmware (ESP32-C6)', focus: 'IEEE 802.15.4 Mesh & ADC Conditioning' },
    { name: 'ML Systems Engineer', role: 'Drift Diagnostic Engine & Math Modeling', focus: 'Peer Consensus & Bayesian Residual Estimation' },
    { name: 'Platform Engineer', role: 'Web Dashboard & Geospatial Pipeline', focus: 'NASA SMAP / POWER Pipeline & Telemetry UI' },
    { name: 'Domain Specialist', role: 'Agronomy & Sensor Calibration Lead', focus: 'Precision Agriculture Field Validation' },
  ]);

  const [isEditingTeam, setIsEditingTeam] = useState(false);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem', maxWidth: '1280px', margin: '0 auto', padding: '1rem 0' }}>
      {/* Project Hero Card */}
      <section className="card" style={{
        padding: '2.25rem',
        background: 'linear-gradient(135deg, #FFFDF8 0%, #F5EFE3 100%)',
        border: '1px solid var(--border-sand-dark)',
        position: 'relative',
        overflow: 'hidden',
      }}>
        <div style={{ maxWidth: '880px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.75rem', flexWrap: 'wrap' }}>
            <span className="badge badge-info">Precision Agriculture</span>
            <span className="badge badge-normal">Self-Calibrating Mesh Network</span>
            <span className="badge badge-smap">Status: Active Mesh Deployment</span>
          </div>

          <h2 style={{ fontSize: '1.9rem', color: 'var(--navy-dark)', lineHeight: 1.25, marginBottom: '0.85rem' }}>
            Soil-to-Sensor Drift Self-Calibrating Mesh Network for Precision Agriculture
          </h2>

          <p style={{ fontSize: '0.98rem', color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: '1.25rem' }}>
            An autonomous multi-source drift compensation platform that detects and rectifies in-situ degradation of low-cost capacitive soil moisture sensors. By fusing <strong>peer spatial consensus</strong> across an ESP32-C6 Zigbee mesh with <strong>NASA SMAP Level-4 satellite observations</strong> and <strong>NASA POWER meteorology</strong>, the system maintains volumetric water content (VWC) measurement integrity without requiring disruptive physical field recalibrations.
          </p>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.5rem', fontSize: '0.8rem', color: 'var(--navy-dark)', fontFamily: 'var(--font-mono)' }}>
            <div>● Microcontrollers: <strong>3 × ESP32-C6 (IEEE 802.15.4)</strong></div>
            <div>● Probes: <strong>Capacitive V1.2 / SEN0193</strong></div>
            <div>● Lab Truth: <strong>Gravimetric Oven (105°C)</strong></div>
          </div>
        </div>
      </section>

      {/* Problem vs Innovation Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1.5rem' }}>
        {/* Core Problem */}
        <section className="card" style={{ padding: '1.5rem', borderLeft: '4px solid var(--terracotta-raw)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
            <AlertCircle size={20} color="var(--terracotta-raw)" />
            <h3 style={{ fontSize: '1.1rem', color: 'var(--navy-dark)' }}>The Core Problem</h3>
          </div>
          <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.5, marginBottom: '0.75rem' }}>
            Low-cost capacitive soil moisture sensors deployed in real fields suffer progressive accuracy degradation:
          </p>
          <ul style={{ fontSize: '0.8rem', color: 'var(--text-primary)', paddingLeft: '1.2rem', lineHeight: 1.6, display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            <li><strong>Sensor-to-sensor manufacturing variance</strong> and probe dielectric tolerances.</li>
            <li><strong>Soil-mineralization & salinity accumulation</strong> altering electrical permittivity.</li>
            <li><strong>Hysteresis & moisture cycling</strong> degrading probe-soil physical contact.</li>
            <li><strong>Electronic thermal drift</strong> and power supply variations.</li>
            <li><strong>Prohibitive cost</strong> of manual field excavation for periodic recalibration.</li>
          </ul>
        </section>

        {/* Core Innovation */}
        <section className="card" style={{ padding: '1.5rem', borderLeft: '4px solid var(--leaf-green-calibrated)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
            <CheckCircle2 size={20} color="var(--leaf-green-calibrated)" />
            <h3 style={{ fontSize: '1.1rem', color: 'var(--navy-dark)' }}>The Core Innovation</h3>
          </div>
          <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.5, marginBottom: '0.75rem' }}>
            A self-calibrating diagnostic architecture fusing multi-domain references:
          </p>
          <ul style={{ fontSize: '0.8rem', color: 'var(--text-primary)', paddingLeft: '1.2rem', lineHeight: 1.6, display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            <li><strong>Spatial Peer Consensus:</strong> Median & variance tracking across neighbor Zigbee nodes.</li>
            <li><strong>NASA SMAP SPL4SMGP/008 (GEE):</strong> 3-hourly 9km regional surface and rootzone bounds.</li>
            <li><strong>NASA POWER Meteorological Context:</strong> Precipitation and solar evaporation validation.</li>
            <li><strong>Software Conversion Calibration:</strong> Real-time mathematical correction of the ADC-to-VWC curve.</li>
            <li><strong>Dynamic Uncertainty & Fallback:</strong> Automated manual-verification triggering when confidence falls.</li>
          </ul>
        </section>
      </div>

      {/* System Architecture Flow Diagram */}
      <section className="card" style={{ padding: '1.75rem' }}>
        <h3 style={{ fontSize: '1.15rem', color: 'var(--navy-dark)', marginBottom: '0.5rem' }}>
          End-to-End System Architecture
        </h3>
        <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '1.5rem' }}>
          Hardware sensing topology, external geospatial ingestion, and software self-calibration pipeline.
        </p>

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '1rem',
          position: 'relative',
        }}>
          {/* Step 1 */}
          <div style={{ background: 'var(--bg-sand)', padding: '1.25rem', borderRadius: '8px', border: '1px solid var(--border-sand-gray)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--navy-dark)', fontWeight: 700, fontSize: '0.85rem', marginBottom: '0.5rem' }}>
              <Cpu size={18} color="var(--terracotta-raw)" />
              1. Physical Node Mesh
            </div>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
              3 × ESP32-C6 nodes measuring capacitive soil moisture, supply voltage, RSSI, and packet sequence over 2.4 GHz Zigbee.
            </p>
          </div>

          {/* Step 2 */}
          <div style={{ background: 'var(--bg-sand)', padding: '1.25rem', borderRadius: '8px', border: '1px solid var(--border-sand-gray)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--navy-dark)', fontWeight: 700, fontSize: '0.85rem', marginBottom: '0.5rem' }}>
              <Satellite size={18} color="var(--sky-blue-smap)" />
              2. Geospatial Ingestion
            </div>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
              NASA SMAP SPL4SMGP (9km assimilation) and NASA POWER hourly weather pipeline (rain, temperature, radiation).
            </p>
          </div>

          {/* Step 3 */}
          <div style={{ background: 'var(--bg-sand)', padding: '1.25rem', borderRadius: '8px', border: '1px solid var(--border-sand-gray)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--navy-dark)', fontWeight: 700, fontSize: '0.85rem', marginBottom: '0.5rem' }}>
              <Layers size={18} color="var(--indigo-peer)" />
              3. Consensus & Diagnostic
            </div>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
              Calculates peer median, disagreement residual, and classifies drift anomaly (offset, gradual, noise, stuck probe).
            </p>
          </div>

          {/* Step 4 */}
          <div style={{ background: 'var(--bg-sand)', padding: '1.25rem', borderRadius: '8px', border: '1px solid var(--border-sand-gray)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--navy-dark)', fontWeight: 700, fontSize: '0.85rem', marginBottom: '0.5rem' }}>
              <ShieldAlert size={18} color="var(--leaf-green-calibrated)" />
              4. Calibrated Output
            </div>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
              Emits corrected moisture VWC (m³/m³), confidence score (%), and flags manual review if uncertainty exceeds threshold.
            </p>
          </div>
        </div>
      </section>

      {/* SDG Alignment & Limitations Split */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1.5rem' }}>
        {/* UN SDG Alignment */}
        <section className="card" style={{ padding: '1.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
            <Globe size={20} color="var(--leaf-green-calibrated)" />
            <h3 style={{ fontSize: '1.1rem', color: 'var(--navy-dark)' }}>UN Sustainable Development Goals (SDGs)</h3>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.8rem' }}>
            <div style={{ background: 'var(--bg-sand)', padding: '0.75rem', borderRadius: '6px' }}>
              <strong style={{ color: 'var(--leaf-green-calibrated)' }}>SDG 2 (Zero Hunger):</strong> Target 2.4 - Provides reliable telemetry for precision irrigation decisions, mitigating under-irrigation crop stress without uncalibrated sensor drift.
            </div>
            <div style={{ background: 'var(--bg-sand)', padding: '0.75rem', borderRadius: '6px' }}>
              <strong style={{ color: 'var(--indigo-peer)' }}>SDG 9 (Industry & Innovation):</strong> Target 9.5 - Develops modular, affordable, open-hardware IoT infrastructure resilient to sensor hardware degradation.
            </div>
            <div style={{ background: 'var(--bg-sand)', padding: '0.75rem', borderRadius: '6px' }}>
              <strong style={{ color: 'var(--sky-blue-smap)' }}>SDG 13 (Climate Action):</strong> Qualitative support for climate-adaptive agriculture. <em>(Note: We strictly avoid unverified quantitative savings claims prior to multi-season field measurements.)</em>
            </div>
          </div>
        </section>

        {/* Scientific Limitations */}
        <section className="card" style={{ padding: '1.5rem', background: '#FCF9F2', border: '1px solid var(--border-sand-dark)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
            <AlertCircle size={20} color="var(--terracotta-raw)" />
            <h3 style={{ fontSize: '1.1rem', color: 'var(--navy-dark)' }}>Rigorous Scientific Limitations</h3>
          </div>
          <ul style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', paddingLeft: '1.2rem', lineHeight: 1.55, display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
            <li><strong>NASA SMAP is an external broad-area reference (~9 km resolution)</strong>, not exact ground truth for small field plots or lab containers.</li>
            <li><strong>Gravimetric soil measurement (wet/dry mass oven baking at 105°C for 24h)</strong> is the sole prototype experimental ground truth.</li>
            <li><strong>"Self-Calibration" is software-based mathematical correction</strong> of the ADC-to-moisture transfer curve; it does not physically repair damaged probes.</li>
            <li><strong>Controlled Proof of Concept:</strong> Currently validated on a 3-node mesh with software-injected drift scenarios (natural aging takes months).</li>
            <li><strong>Formal Google Patents & Espacenet</strong> prior-art search is ongoing.</li>
          </ul>
        </section>
      </div>

      {/* Engineering & Research Team Section */}
      <section className="card" style={{ padding: '1.5rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <UserCheck size={20} color="var(--navy-dark)" />
            <h3 style={{ fontSize: '1.1rem', color: 'var(--navy-dark)', margin: 0 }}>
              System Engineering & Research Team
            </h3>
          </div>
          <button
            onClick={() => setIsEditingTeam(!isEditingTeam)}
            style={{
              background: 'var(--bg-sand)',
              border: '1px solid var(--border-sand-dark)',
              color: 'var(--navy-dark)',
              padding: '4px 10px',
              borderRadius: '5px',
              fontSize: '0.75rem',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
            }}
          >
            <Edit3 size={14} />
            {isEditingTeam ? 'Done Editing' : 'Edit Team Names'}
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1rem' }}>
          {teamMembers.map((member, idx) => (
            <div key={idx} style={{ background: 'var(--bg-sand)', padding: '1rem', borderRadius: '8px', border: '1px solid var(--border-sand-gray)' }}>
              {isEditingTeam ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <input
                    type="text"
                    value={member.name}
                    onChange={(e) => {
                      const updated = [...teamMembers];
                      updated[idx].name = e.target.value;
                      setTeamMembers(updated);
                    }}
                    style={{ padding: '4px', fontSize: '0.8rem', fontWeight: 700, borderRadius: '4px', border: '1px solid var(--border-sand-dark)' }}
                  />
                  <input
                    type="text"
                    value={member.role}
                    onChange={(e) => {
                      const updated = [...teamMembers];
                      updated[idx].role = e.target.value;
                      setTeamMembers(updated);
                    }}
                    style={{ padding: '4px', fontSize: '0.75rem', borderRadius: '4px', border: '1px solid var(--border-sand-dark)' }}
                  />
                </div>
              ) : (
                <>
                  <div style={{ fontWeight: 700, color: 'var(--navy-dark)', fontSize: '0.9rem' }}>{member.name}</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--leaf-green-calibrated)', fontWeight: 600, marginTop: '2px' }}>{member.role}</div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '4px' }}>Focus: {member.focus}</div>
                </>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
