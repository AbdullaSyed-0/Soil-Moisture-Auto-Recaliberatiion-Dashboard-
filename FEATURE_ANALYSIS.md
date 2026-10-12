# SoilSync Agronomy Dataset Feature Analysis & Justification
**Project:** Soil-to-Sensor Drift Self-Calibrating Network for Precision Agriculture  
**Document Type:** Feature Engineering, Physical Rationale & Leakage Analysis

---

## 1. Candidate Feature Matrix

All engineered features are constructed **strictly using current and past observations** ($t \le T_{\text{obs}}$) to prevent temporal data leakage.

| Feature Name | Category | Temporal Horizon | Physical / Hydrological Rationale | Missingness Risk | Retain in Model? |
| :--- | :--- | :--- | :--- | :--- | :---: |
| `VW_30cm` | State Variable | Instantaneous ($t$) | Primary upper rootzone moisture target | Low ($<15\%$) | **YES (Target/Baseline)** |
| `VW_60cm` | Peer Context | Instantaneous ($t$) | Mid-profile moisture; serves as vertical peer reference | Low ($<16\%$) | **YES** |
| `VW_120cm` | Peer Context | Instantaneous ($t$) | Deep rootzone boundary; stable subsoil reference | Moderate ($<18\%$) | **YES** |
| `T_30cm` | Thermal State | Instantaneous ($t$) | Soil temperature controlling water viscosity and dielectric response | Low ($<13\%$) | **YES** |
| `t_30cm_rolling_mean_24h` | Thermal Context | $24\text{ hours}$ | Diurnally averaged temperature profile | Low | **YES** |
| `t_30cm_rolling_std_24h` | Thermal Dynamic | $24\text{ hours}$ | Diurnal thermal amplitude (indicates dry vs wet topsoil damping) | Low | **YES** |
| `vw_30cm_lag1h` | Autoregressive | $1\text{ hour}$ ($t-1$) | High autocorrelation in porous media hydraulic state | Low | **YES** |
| `vw_30cm_lag24h` | Autoregressive | $24\text{ hours}$ ($t-24$) | Diurnal cycle reference | Low | **YES** |
| `vw_30cm_lag7d` | Autoregressive | $7\text{ days}$ ($t-168$) | Weekly drying / wetting recession memory | Low | **YES** |
| `vw_30cm_d_dt_1h` | Rate of Change | $\Delta t = 1\text{ hr}$ | Infiltration speed: large positive values indicate rain infiltration | Low | **YES** |
| `vw_30cm_d_dt_24h` | Rate of Change | $\Delta t = 24\text{ hrs}$ | Daily drying rate (evapotranspiration flux) | Low | **YES** |
| `vw_30cm_rolling_mean_24h`| Smoothed State | $24\text{ hours}$ | High-frequency noise suppression | Low | **YES** |
| `vw_30cm_rolling_std_24h` | Stability | $24\text{ hours}$ | In-situ variance; sudden jump in std indicates event or sensor noise | Low | **YES** |
| `vw_30cm_rolling_mean_7d` | Synoptic State | $7\text{ days}$ | Baseline multi-day soil water deficit | Low | **YES** |
| `vertical_moisture_gradient_30_150` | Gradient | Spatial ($z$) | $\frac{\text{VW}_{150} - \text{VW}_{30}}{120\text{ cm}}$; downward hydraulic driving force | Moderate | **YES** |
| `thermal_gradient_30_150` | Thermal Gradient | Spatial ($z$) | $\frac{T_{150} - T_{30}}{120\text{ cm}}$; geothermal vs surface heat flux | Low | **YES** |
| `hour` / `month` / `day_of_year` | Cyclical | Instantaneous | Captures solar radiation cycle and annual seasonal rainfall regime | None ($0\%$) | **YES** |
| `BulkDensity` | Static Matrix | Static | Dry bulk density $\rho_b$ ($\text{g/cm}^3$) from core samples | None | **YES** |
| `Sand` / `Silt` / `Clay` | Static Textural | Static | Soil texture fractions governing retention curve parameters | None | **YES** |

---

## 2. Temporal Data Leakage Prevention Strategy

To ensure strict validity for future machine learning and drift detection models:

1. **No Future Lookahead:** All rolling statistics use strictly backward-looking trailing windows (`closed='left'` or standard trailing rolling without centered windows).
2. **Partitioning Strategy (Chronological Split):**
   - **Training Set (60%):** April 2007 – December 2012 (**96,525 records**)
   - **Validation Set (25%):** January 2013 – December 2014 (**104,246 records**)
   - **Test Set (15%):** January 2015 – June 2016 (**64,687 records**)
3. **No Random Cross-Validation Folds Across Contiguous Time:** Random k-fold cross-validation on time-series creates severe data leakage due to high auto-correlation ($\rho(t, t-1) > 0.98$). Time-based block splits or Leave-One-Location-Out spatial validation are enforced.
