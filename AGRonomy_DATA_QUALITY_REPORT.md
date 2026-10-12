# Cook Agronomy Farm (CAF) Data Quality Audit Report
**Project:** Soil-to-Sensor Drift Self-Calibrating Network for Precision Agriculture  
**Report Type:** Automated Scientific Data Quality Audit & Anomaly Screening

---

## 1. Quality Screening Methodology

The raw agronomy dataset spans ~3.37 million hourly records collected continuously across 9 years in open agricultural field conditions. Quality screening was performed by combining direct range/continuity constraints with the authoritative Quality Control (QC) screening protocols defined by Gasch et al. (2017) and Dorigo et al. (2013).

```
Raw Hourly Observation
       │
       ├── Is all sensor data NA / null? ───────────────▶ Flag: MISSING
       │
       ├── Is VWC < 0.0 or > 0.65 m³/m³? ───────────────▶ Flag: INVALID (Range Violation)
       │
       ├── Is Temp < -20.0°C or > 55.0°C? ──────────────▶ Flag: INVALID (Range Violation)
       │
       ├── Is |ΔVWC/Δt| > 0.10 m³/m³/hr? ───────────────▶ Flag: SUSPICIOUS (Unphysical Spike/Break)
       │
       ├── Flatline within 1% for ≥ 24 consecutive hrs? ──▶ Flag: SUSPICIOUS (Stuck Sensor / Flatline)
       │
       └── Normal continuous in-situ dynamic ───────────▶ Flag: VALID
```

---

## 2. Statistical Audit Findings

Across the 642,432 representative time-series rows analyzed across 8 contrasting field locations:

| Observation Category | Count | Percentage | Primary Root Cause |
| :--- | :---: | :---: | :--- |
| **VALID** | **527,437** | **82.1%** | Physically consistent, contiguous soil moisture & temperature signals. |
| **MISSING** | **94,437** | **14.7%** | Seasonal logger power maintenance, winter battery shutdowns, harvest disconnects. |
| **SUSPICIOUS (Spikes/Flats)** | **18,632** | **2.9%** | Severe winter freezing events causing sudden apparent permittivity collapse, flatlines. |
| **INVALID (Out-of-Bounds)** | **1,926** | **0.3%** | Unphysical electrical voltage dropouts ($VWC < 0$ or $> 0.65\text{ m}^3/\text{m}^3$). |

---

## 3. Specific Quality Anomalies & Physical Interpretations

### A. Winter Soil Freezing Artifacts
- **Phenomenon:** When soil temperature drops below $0^\circ\text{C}$, liquid water transitions to ice.
- **Dielectric Impact:** The dielectric permittivity of liquid water is $\varepsilon_w \approx 80$, whereas the permittivity of solid ice is $\varepsilon_{\text{ice}} \approx 3.1$ (nearly indistinguishable from dry mineral soil).
- **Consequence:** Capacitive and frequency-domain probes record a sudden, dramatic plunge in apparent VWC from $\approx 0.35\text{ m}^3/\text{m}^3$ to $< 0.08\text{ m}^3/\text{m}^3$ within a single hour during ground freezing.
- **Handling:** Screened out from the `NORMAL_BEHAVIOR_DATASET.csv` by enforcing a temperature threshold ($T_{\text{soil}} \ge 2.0^\circ\text{C}$).

### B. Agricultural Tillage & Harvesting Disconnects
- **Phenomenon:** Tillage and planting operations periodically severed sensor lead cables or caused temporary station removals during September/October and April.
- **Handling:** Documented as communication/logging gaps (`is_gap = True`). No linear interpolation is performed across gaps longer than 3 hours to avoid fabricating non-existent infiltration dynamics.

### C. Sensor Flatlining
- **Phenomenon:** Specific deep probes (e.g. 150cm subsoil) exhibit identical values for $> 24\text{ hours}$ during summer dry-down.
- **Distinction:** At 150cm depth in dense clay horizons, low hydraulic conductivity causes genuine static moisture. In topsoil (30cm), however, a 48h flatline during active precipitation indicates an unresponsive or dead sensor.

---

## 4. Cleaning & Screening Rules Applied

1. **No Destructive Overwriting:** Raw files in `CAF_Sensor_Dataset_2/` remain untouched.
2. **Timestamp Regularization:** Date (`MM/DD/YYYY`) and Time (`H:MM`) standardized to ISO 8601 UTC-compatible timestamps (`YYYY-MM-DD HH:MM:SS`).
3. **Filtering for Normal Model-Ready Baseline:**
   - Observations tagged as `INVALID` or `MISSING` excluded from `NORMAL_BEHAVIOR_DATASET.csv`.
   - Freeze-affected intervals ($T_{30\text{cm}} < 2.0^\circ\text{C}$) excluded to isolate unfrozen soil hydrological dynamics.
   - Resulting normal behavior dataset retains **325,761 high-fidelity observations** across 8 monitoring stations.
