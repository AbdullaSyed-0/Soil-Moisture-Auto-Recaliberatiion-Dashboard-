# SoilSync: Soil-to-Sensor Drift Self-Calibrating Mesh Network
### Precision Agriculture Autonomous In-Situ Sensor Platform

---

## Overview
**SoilSync** is an autonomous telemetry and self-calibrating sensing platform designed for precision agriculture and soil monitoring.

The system mitigates in-situ measurement drift in low-cost capacitive soil-moisture sensors (v1.2/SEN0193) without requiring disruptive physical field recalibrations. It achieves this by fusing:
1. **Spatial Peer Consensus:** Moving median & divergence tracking across an ESP32-C6 2.4 GHz IEEE 802.15.4 Zigbee mesh.
2. **NASA SMAP Level-4 Satellite Observations (SPL4SMGP/008):** 3-hourly 9km regional surface and rootzone contextual bounds.
3. **NASA POWER Meteorological Data:** Hourly precipitation, air temperature, relative humidity, solar radiation, and wind speed.
4. **Laboratory Gravimetric Ground Truth:** Physical wet/dry soil mass core baking (105°C for 24h) for prototype error benchmarking.

---

## Soil Profile Research Theme
The UI follows a dedicated scientific visual design:
- **Warm Soft Sand (`#F7F3EA`)**: Background canvas.
- **Deep Soil Navy (`#1F3445`)**: Telemetry headings, cards, and primary metrics.
- **Terracotta Clay (`#B65F3A`)**: Raw, uncorrected sensor readings.
- **Leaf Green (`#2F6B4F`)**: Calibrated/corrected volumetric water content (m³/m³).
- **Indigo Blue (`#405B8C`)**: Peer spatial consensus median.
- **Sky Blue (`#3A91B8`)**: NASA SMAP 9km satellite reference.
- **Mustard Amber (`#D99A18`)**: Suspected drift alerts.
- **Earth Red (`#B33A3A`)**: Low-confidence manual verification triggers.

---

## 5 Dashboard Research Views
1. **1. Project Overview:** Academic abstract, core problem (mineralization, aging, probe variance), core innovation, end-to-end interactive system architecture diagram, UN SDG 2/9/13 qualitative alignment, scientific limitations, and editable student team roster.
2. **2. Live Telemetry & Mesh:** Real-time 3-node telemetry cards (raw ADC, voltage, initial VWC, calibrated output, peer disagreement, battery supply, RSSI/LQI, confidence gauge, review flag), interactive field-grid Zigbee topology with dynamic amber drift halo around Node 3, playback scrubber, and NASA POWER weather snapshot.
3. **3. Time-Series Analytics:** Multi-series Canvas chart (Raw sensor, Peer median, SMAP 9km with missing gap detection, Calibrated output, and Gravimetric lab truth dots), statistical performance metrics (RMSE reduction, MAE), and synchronized weather/drift diagnostic plots.
4. **4. Drift Diagnostic Events:** Filterable audit event table with diagnostic reasoning inspector detailing algorithmic decisions and mathematical residual breakdowns.
5. **5. Methodology & Datasets:** Canonical mathematical formulations, public dataset citations (Cook Farm USDA, NASA SMAP L4 GEE, NASA POWER), controlled drift simulation descriptions, and baseline evaluation comparison tables.

---

## Shared Canonical Data Schema
All frontend components adhere to the strict shared canonical TypeScript contract:
```typescript
interface CanonicalTelemetry {
  timestamp_utc: string;               // ISO 8601 UTC
  node_id: string;                     // "node-1" | "node-2" | "node-3"
  zigbee_role: "coordinator" | "router" | "end_device";
  latitude: number;
  longitude: number;
  raw_adc: number;
  sensor_voltage_v: number;
  filtered_adc: number;
  initial_moisture_vwc: number;        // m³/m³
  battery_voltage_v: number;
  rssi_dbm: number;
  lqi: number;
  packet_sequence: number;
  network_status: "online" | "degraded" | "offline";
  soil_batch_id: string;
  probe_depth_cm: number;
  firmware_version: string;
  peer_median_vwc: number;
  peer_mean_vwc: number;
  peer_std_vwc: number;
  peer_disagreement_score: number;
  smap_product_id: string;
  smap_timestamp_utc: string | null;
  smap_surface_vwc: number | null;
  smap_rootzone_vwc: number | null;
  smap_quality_flag: "nominal" | "degraded" | "missing";
  precipitation_mm: number;
  air_temperature_c: number;
  relative_humidity_pct: number;
  solar_radiation: number;
  wind_speed_mps: number;
  sample_id: string;
  gravimetric_moisture: number | null;
  drift_type: "none" | "offset" | "gradual" | "gain" | "noise" | "stuck" | "correlated";
  drift_amount: number;
  drift_rate: number;
  drift_start_timestamp_utc: string | null;
  drift_label: string;
  control_node_flag: boolean;
  model_version: string;
  drift_score: number;
  predicted_drift_class: string;
  predicted_drift_magnitude: number;
  corrected_moisture_vwc: number;
  confidence_score: number;
  manual_review_flag: boolean;
  reason_code: string;
}
```

---

## Running Locally

### 1. Install Dependencies
```bash
npm install
```

### 2. Start Development Server
```bash
npm run dev
```
Open **[http://localhost:5173](http://localhost:5173)** in your browser.

### 3. Build Production Bundle
```bash
npm run build
```
Production artifacts will be generated in the `dist/` directory, ready for deployment to Vercel, Netlify, or GitHub Pages.

---

## Inter-Team Integration Checklist

### For Hardware & Zigbee Subteam:
- [ ] Connect Node 1 (Coordinator) to Gateway host via USB CDC / Serial UART.
- [ ] Ensure Node 2 (Router) remains awake in RX mode to relay messages from Node 3 (End Device).
- [ ] Ensure sensor analog output is sampled with moving average filtering (`filtered_adc`).
- [ ] Validate that power supply is regulated (3.3V) and do not connect raw 18650 lithium cells directly to unshielded 3.3V pins.

### For ML & Drift Diagnostic Subteam:
- [ ] Maintain the 70% confidence threshold for triggering `manual_review_flag = true`.
- [ ] Cross-check reason codes (`ERR_PEER_DIVERGENCE_PERSISTENT_NO_PRECIP`, `ERR_SENSOR_INVARIANT_VALUE_STUCK`) with the audit inspector.
- [ ] Use moving median rather than mean for peer baseline to maintain robustness against concurrent single-node faults.

### For Geospatial & NASA Data Subteam:
- [ ] Query Google Earth Engine for `NASA/SMAP/SPL4SMGP/008` 3-hourly surface/rootzone VWC.
- [ ] Format all timestamps to standard ISO 8601 UTC format (`YYYY-MM-DDTHH:mm:ssZ`).
- [ ] Handle missing acquisition passes by setting `smap_surface_vwc = null` and `smap_quality_flag = 'missing'`.
