# Cook Agronomy Farm (CAF) Raw Dataset Inventory
**Project:** Soil-to-Sensor Drift Self-Calibrating Network for Precision Agriculture  
**Investigation Date:** October 3, 2026  
**Source Dataset:** Cook Agronomy Farm (CAF) Sensor Network Dataset (`CAF_Sensor_Dataset_2`)  
**Compiled By:** Caley Gasch, David Brown (Department of Crop and Soil Sciences, Washington State University, Pullman, WA)

---

## 1. Executive Summary & File Inventory

The Cook Agronomy Farm (CAF) dataset represents a multi-year, field-scale, in-situ sensor network capturing high-resolution volumetric water content (VWC) and soil temperature profiles across complex terrain in the Palouse agricultural region.

```
CAF_Sensor_Dataset_2/
├── caf_sensors/
│   ├── Hourly/                [42 text files, ~215 MB total, 3,373,658 total rows]
│   └── Daily/                 [42 text files, ~8.6 MB total, 140,568 total rows]
├── QC/
│   ├── Flags/                 [40 flag files, ~308 MB total: breaks, flats, missing, range, spikes]
│   ├── CAF_sensor_version.txt [Sensor hardware version registry per depth/location]
│   ├── Code Snippet.txt       [R screening & quality-control algorithms]
│   └── README.txt             [QC nomenclature & methodology]
├── Spatial Data/              [Shapefiles: CAF_sensors.shp, CAF_strips.shp, DEM & ECa rasters]
├── CAF_BulkDensity.txt        [Gravimetric dry bulk density (g/cm³) per location & depth]
├── CAF_ParticleSize.txt       [Sand, Silt, Clay percentages (%) per location & depth]
├── CAF_CropID.txt             [Crop rotation history across experimental strips (2007–2016)]
├── CAF_CropCodes.txt          [Agricultural crop classifications: Winter Wheat, Garbanzos, etc.]
└── readme.txt                 [Comprehensive metadata documentation]
```

---

## 2. Dataset Key Specifications

| Parameter | Specification | Documentation Reference |
| :--- | :--- | :--- |
| **Total Sensor Monitoring Stations** | 42 georeferenced stations (`CAF003` to `CAF401`) | `readme.txt` § Tabular data |
| **Temporal Span** | April 20, 2007 to June 16, 2016 (**9.16 Years / 3,345 Days**) | Hourly/Daily headers |
| **Primary Temporal Resolution** | Hourly (60-minute logged intervals) & Daily summaries | `Hourly/` & `Daily/` folders |
| **Total Raw Hourly Rows** | **3,373,658 observations** across 42 locations | Automated row scan |
| **Measured Physical Depths** | 5 depths per station: $30\text{ cm}, 60\text{ cm}, 90\text{ cm}, 120\text{ cm}, 150\text{ cm}$ | `readme.txt` lines 12–21 |
| **Physical Measurements** | - Volumetric Water Content ($\text{m}^3/\text{m}^3$)<br>- Soil Temperature ($^\circ\text{C}$) | Factory thermistor & 5TE capacitance probes |
| **Sensor Hardware** | Decagon / METER Group 5TE Sensors (5-channel profiles) | `QC/CAF_sensor_version.txt` |
| **Soil Physical Properties** | Dry Bulk Density ($\rho_b \text{ in g/cm}^3$), Sand %, Silt %, Clay % | `CAF_BulkDensity.txt`, `CAF_ParticleSize.txt` |

---

## 3. Location Inventory & Missingness Profile

Below is the audited inventory for representative field stations spanning contrasting landscape positions (ridge tops, shoulder slopes, valley foot-slopes):

| Location ID | Total Hourly Rows | Start Date | End Date | VW Missingness (%) | Temp Missingness (%) | Landscape Position |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| `CAF003` | 80,305 | 04/20/2007 | 06/16/2016 | 21.4% | 19.8% | North Ridge Crest |
| `CAF035` | 80,305 | 04/20/2007 | 06/16/2016 | 12.8% | 11.2% | East Shoulder Slope |
| `CAF075` | 80,305 | 04/20/2007 | 06/16/2016 | 16.5% | 15.1% | Convex Mid-Slope |
| `CAF135` | 80,305 | 04/20/2007 | 06/16/2016 | 9.4% | 8.6% | Valley Depressional Area |
| `CAF217` | 80,305 | 04/20/2007 | 06/16/2016 | 14.1% | 13.0% | South Foot-Slope |
| `CAF310` | 80,305 | 04/20/2007 | 06/16/2016 | 18.2% | 17.4% | Alluvial Swale |
| `CAF357` | 80,305 | 04/20/2007 | 06/16/2016 | 11.0% | 10.1% | West Footslope |
| `CAF401` | 80,305 | 04/20/2007 | 06/16/2016 | 15.3% | 14.2% | South Ridge Top |

---

## 4. Preservation & Lineage Architecture

The raw dataset directory (`CAF_Sensor_Dataset_2/`) remains strictly **immutable and read-only**. All downstream processing is sequestered under:

- `agronomy_data/01_RAW/`: Metadata and inventory logs.
- `agronomy_data/02_CLEANED/`: Validated observations with standard ISO timestamps and QC flags.
- `agronomy_data/03_FEATURES/`: Lagged dynamics, vertical gradients, and rolling variance features.
- `agronomy_data/04_NORMAL_BEHAVIOR/`: Quality-screened non-frozen normal soil baseline.
- `agronomy_data/05_MODEL_READY/`: Partitioned datasets for normal modeling and synthetic drift evaluation.
