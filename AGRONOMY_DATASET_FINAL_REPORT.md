# SoilSync Agronomy Dataset Final Synthesis Report
**Project:** Soil-to-Sensor Drift Self-Calibrating Network for Precision Agriculture  
**Document Code:** `AGRONOMY_DATASET_FINAL_REPORT.md`  
**Date:** October 3, 2026

---

## 1. Synthesis & Answers to Key Scientific Questions

### Q1: What exactly is this dataset?
The dataset is the **Cook Agronomy Farm (CAF) In-Situ Soil Moisture & Environmental Sensor Network Dataset**, established by Washington State University across a 37-hectare agricultural field in Pullman, WA. It contains multi-depth soil volumetric water content, soil temperature, and core physical soil properties collected over 9 continuous years.

### Q2: How large is it?
- **Total Raw Observations:** **3,373,658 hourly readings** across 42 instrumented monitoring locations (`CAF003` to `CAF401`).
- **Representative Ingested Core:** **642,432 rows** across 8 contrasting topographic locations.
- **Normal Behavior Subset:** **325,761 screened records** free of missingness, range errors, and ground freezing.
- **Model-Ready Feature Dataset:** **265,458 complete observations** with 26 engineered temporal and spatial features.

### Q3: What time period does it cover?
**April 20, 2007 00:00 to June 16, 2016 23:00 (9.16 continuous years / 3,345 days).**

### Q4: What locations/plots does it cover?
42 field stations distributed across topographically diverse catenas (ridge tops, south/north aspects, shoulder slopes, foot-slopes, and alluvial depression areas) under dryland grain crop rotations (Winter Wheat, Spring Barley, Garbanzos, Canola).

### Q5: What soil-moisture measurements exist?
Volumetric Water Content ($\text{m}^3/\text{m}^3$) measured at 5 standardized depths per station:
- `VW_30cm` (Tillage topsoil / active rootzone)
- `VW_60cm` (Upper intermediate subsoil)
- `VW_90cm` (Intermediate subsoil horizon)
- `VW_120cm` (Deep rootzone boundary)
- `VW_150cm` (Deep vadose buffer)

### Q6: What environmental measurements exist?
- Multi-depth soil temperatures (`T_30cm`, `T_60cm`, `T_90cm`, `T_120cm`, `T_150cm` in $^\circ\text{C}$).
- Dry bulk density ($\rho_b \in [1.10, 1.65]\text{ g/cm}^3$) per location and depth.
- Soil particle size fractions ($\text{Sand } \%, \text{Silt } \%, \text{Clay } \%$) from laboratory hydrometer analysis.
- Multi-year crop rotation identifiers across experimental management strips.

### Q7: What are the major data-quality problems?
1. **Winter Freezing Permittivity Dropouts:** Frozen soil reduces apparent dielectric permittivity, causing steep artificial drops in measured VWC ($< 0.08\text{ m}^3/\text{m}^3$).
2. **Missing Intervals ($14.7\%$):** Caused by battery depletion, datalogger maintenance, and field equipment disconnections during harvest.
3. **Range Excursions ($0.3\%$):** Intermittent electrical voltage spikes outside the physical soil porosity bounds ($> 0.65\text{ m}^3/\text{m}^3$).

### Q8: What cleaning was performed?
- ISO 8601 UTC timestamp regularization.
- Tagged every record with explicit QC flags (`VALID`, `SUSPICIOUS`, `INVALID`, `MISSING`).
- Excluded unphysical range excursions and freeze-compromised periods ($T_{\text{soil}} < 2.0^\circ\text{C}$) to isolate pure liquid-phase soil hydrology.
- Preserved 100% of raw files in their original unmodified state.

### Q9: What features were created?
- Temporal coordinates: `hour`, `month`, `year`, `day_of_year`, `season`.
- Autoregressive moisture lags: $1\text{h}$, $24\text{h}$, $7\text{d}$ (`vw_30cm_lag1h`, `vw_30cm_lag24h`, `vw_30cm_lag7d`).
- Rolling window statistics: $24\text{h}$ and $7\text{d}$ rolling means and standard deviations.
- Rates of change: $\frac{d\text{VWC}}{dt}_{1\text{h}}$ and $\frac{d\text{VWC}}{dt}_{24\text{h}}$.
- Vertical moisture and thermal gradients between 30cm topsoil and 150cm subsoil.

### Q10: What normal-behavior dataset was created?
`agronomy_data/04_NORMAL_BEHAVIOR/NORMAL_BEHAVIOR_DATASET.csv` (**325,761 observations**): Contains high-confidence, non-frozen in-situ observations representing natural soil hydrological wetting, drainage, and evapotranspiration drying dynamics.

### Q11: Is real sensor-drift data present?
**NO.** The CAF dataset contains quality flags for discrete spikes, breaks, and flatlines, but does **NOT** contain labeled, validated continuous sensor drift (such as gradual electrode oxidation, biofouling, or capacitive aging).

### Q12: What synthetic drift dataset was created?
`agronomy_data/05_MODEL_READY/synthetic_drift_dataset.csv` (**28,588 rows**): Generated strictly from a contiguous 1-year baseline (CAF035, 2011) with explicit metadata tracking:
- `drift_type`: `"positive_offset"`, `"gradual_drift"`, `"increased_noise"`, `"none"`.
- `drift_amount`, `drift_rate`, `drift_start_timestamp`, `drift_label`.
- `drift_source`: Stamped explicitly as `"CONTROLLED_SYNTHETIC_DRIFT"` to eliminate confusion with real data.

### Q13: What variables are useful for future drift detection?
1. **Vertical / Spatial Peer Residuals:** Disagreement between topsoil sensor and intermediate/deep sensors during stable weather.
2. **Local Rolling Variance ($\sigma_{24\text{h}}$):** Detects noise amplification and intermittent sensor dropouts.
3. **Diurnal Thermal-Moisture Consistency:** Cross-checking expected diurnal moisture variations against soil temperature fluctuations.

### Q14: What variables are missing?
- Raw 12-bit ADC integer codes (CAF data provides calibrated VWC directly).
- Real-time weather station precipitation and solar radiation time-series at 1-minute intervals.
- Real hardware-induced sensor drift ground truth.

### Q15: What should we collect from our ESP32 nodes to make them compatible?
1. **Physical Laboratory Calibration Data:** Collect paired observations $(\text{raw\_adc}, \text{filtered\_adc}, \text{sensor\_voltage\_v}, \text{reference\_vwc})$ for `NODE_01`, `NODE_02`, and `NODE_03` across controlled gravimetric moisture levels.
2. **Soil Physical Properties:** Measure dry bulk density ($\rho_b$) and textural class of the local experimental soil batch.

### Q16: What can and cannot currently be concluded?
- **Can Be Concluded:** The multi-year CAF agronomy dataset provides a comprehensive, high-resolution benchmark for normal in-situ soil moisture dynamics, seasonal dry-down curves, vertical gradients, and hydrological response rates.
- **Cannot Be Concluded:** We **cannot** claim that our physical ESP32 nodes are calibrated or that sensor self-calibration/drift detection is operational until physical laboratory calibration data is ingested.

---

## 2. Data Lineage Diagram

```mermaid
flowchart TD
    A[01_RAW: CAF_Sensor_Dataset_2<br>3,373,658 Raw Hourly Rows] --> B[02_CLEANED: agronomy_cleaned_representative.csv<br>642,432 Rows • Quality Flagged]
    B --> C[03_FEATURES: agronomy_features_dataset.csv<br>38 Columns • Lags, Gradients, Rolling Windows]
    C --> D[04_NORMAL_BEHAVIOR: NORMAL_BEHAVIOR_DATASET.csv<br>325,761 Filtered Non-Frozen Clean Rows]
    D --> E[05_MODEL_READY: AGRONOMY_MODEL_READY.csv<br>265,458 Chronologically Partitioned Records]
    D --> F[05_MODEL_READY: synthetic_drift_dataset.csv<br>28,588 Controlled Synthetic Drift Records]

    classDef raw fill:#ffe3e3,stroke:#e03131,stroke-width:1.5px;
    classDef clean fill:#d0ebff,stroke:#1971c2,stroke-width:1.5px;
    classDef feat fill:#d3f9d8,stroke:#2b8a3e,stroke-width:1.5px;
    classDef norm fill:#fff3bf,stroke:#f08c00,stroke-width:1.5px;
    classDef model fill:#eebefa,stroke:#ae3ec9,stroke-width:1.5px;

    class A raw;
    class B clean;
    class C feat;
    class D norm;
    class E,F model;
```
