"""
SoilSync Agronomy Dataset Processing Engine
Cook Agronomy Farm (CAF) Long-Term Soil Moisture & Environmental In-Situ Mesh
"""

import os
import glob
import re
import numpy as np
import pandas as pd
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import matplotlib.dates as mdates

# Set up output directories
BASE_OUT = 'agronomy_data'
DIRS = {
    'raw_meta': os.path.join(BASE_OUT, '01_RAW'),
    'cleaned': os.path.join(BASE_OUT, '02_CLEANED'),
    'features': os.path.join(BASE_OUT, '03_FEATURES'),
    'normal': os.path.join(BASE_OUT, '04_NORMAL_BEHAVIOR'),
    'model_ready': os.path.join(BASE_OUT, '05_MODEL_READY'),
    'plots': os.path.join(BASE_OUT, 'plots'),
    'reports': os.path.join(BASE_OUT, 'reports'),
}

for d in DIRS.values():
    os.makedirs(d, exist_ok=True)

print(">>> Initializing SoilSync Agronomy Dataset Processing Engine...")

# -------------------------------------------------------------
# STEP 1: INVENTORY & DISCOVERY
# -------------------------------------------------------------
print("\n[Step 1] Discovering and scanning CAF Dataset files...")
caf_root = 'CAF_Sensor_Dataset_2'
hourly_files = sorted(glob.glob(os.path.join(caf_root, 'caf_sensors', 'Hourly', 'CAF*.txt')))
daily_files = sorted(glob.glob(os.path.join(caf_root, 'caf_sensors', 'Daily', 'CAF*.txt')))
qc_files = sorted(glob.glob(os.path.join(caf_root, 'QC', 'Flags', '*.txt')))
meta_files = [
    os.path.join(caf_root, 'readme.txt'),
    os.path.join(caf_root, 'QC', 'README.txt'),
    os.path.join(caf_root, 'QC', 'CAF_sensor_version.txt'),
    os.path.join(caf_root, 'QC', 'Code Snippet.txt'),
    os.path.join(caf_root, 'CAF_BulkDensity.txt'),
    os.path.join(caf_root, 'CAF_ParticleSize.txt'),
    os.path.join(caf_root, 'CAF_CropID.txt'),
    os.path.join(caf_root, 'CAF_CropCodes.txt'),
]

print(f"  Found {len(hourly_files)} Hourly location files")
print(f"  Found {len(daily_files)} Daily location files")
print(f"  Found {len(qc_files)} QC flag files")

# Load bulk density & soil texture metadata
bulk_density_path = os.path.join(caf_root, 'CAF_BulkDensity.txt')
bulk_density_df = pd.read_csv(bulk_density_path, sep=r'\s+', comment='#') if os.path.exists(bulk_density_path) else None

particle_size_path = os.path.join(caf_root, 'CAF_ParticleSize.txt')
particle_size_df = pd.read_csv(particle_size_path, sep=r'\s+', comment='#') if os.path.exists(particle_size_path) else None

print("  Bulk density & texture metadata loaded.")

# -------------------------------------------------------------
# STEP 2 & 3: SAMPLE INGESTION & DATA QUALITY AUDIT
# -------------------------------------------------------------
print("\n[Step 2 & 3] Ingesting selected key representative monitoring locations for in-depth processing...")
# Select key representative locations across topographic elevations (Top-of-ridge, Mid-slope, Valley foot-slope)
representative_locs = ['CAF003', 'CAF035', 'CAF075', 'CAF135', 'CAF217', 'CAF310', 'CAF357', 'CAF401']

records_list = []
location_stats = []

total_raw_rows = 0

for hfile in hourly_files:
    loc_name = os.path.basename(hfile).replace('.txt', '')
    # Read sample to gather inventory metrics
    df_sample = pd.read_csv(hfile, sep=r'\s+', na_values=['NA', 'null', 'nan', '-9999'])
    n_rows = len(df_sample)
    total_raw_rows += n_rows
    
    # Check start & end date
    d_start = df_sample['Date'].iloc[0] if n_rows > 0 else 'N/A'
    d_end = df_sample['Date'].iloc[-1] if n_rows > 0 else 'N/A'
    
    # Missingness across columns
    vw_cols = [c for c in df_sample.columns if 'VW_' in c]
    t_cols = [c for c in df_sample.columns if 'T_' in c]
    vw_missing = df_sample[vw_cols].isna().mean().mean() if vw_cols else 1.0
    t_missing = df_sample[t_cols].isna().mean().mean() if t_cols else 1.0
    
    location_stats.append({
        'location': loc_name,
        'rows': n_rows,
        'start_date': d_start,
        'end_date': d_end,
        'vw_missing_pct': round(vw_missing * 100, 2),
        't_missing_pct': round(t_missing * 100, 2),
    })
    
    if loc_name in representative_locs:
        records_list.append(df_sample)

print(f"  Total Hourly Rows across all 42 locations: {total_raw_rows:,}")
print(f"  Ingesting {len(records_list)} representative locations for full time-series feature engineering...")

full_rep_df = pd.concat(records_list, ignore_index=True)

# Parse Datetime
full_rep_df['Datetime'] = pd.to_datetime(full_rep_df['Date'] + ' ' + full_rep_df['Time'], format='%m/%d/%Y %H:%M', errors='coerce')
full_rep_df = full_rep_df.sort_values(by=['Location', 'Datetime']).reset_index(drop=True)

print(f"  Combined representative dataframe shape: {full_rep_df.shape}")
print(f"  Date range: {full_rep_df['Datetime'].min()} to {full_rep_df['Datetime'].max()}")

# -------------------------------------------------------------
# STEP 4 & 5: DATA CLEANING & QUALITY FLAGS
# -------------------------------------------------------------
print("\n[Step 4 & 5] Performing data quality classification and cleaning...")

# Physical bounds checking
# Realistic VWC in soil: [0.0, 0.60] m3/m3 (porosity limit)
# Soil temperature bounds: [-15.0, 50.0] deg C
cleaned_df = full_rep_df.copy()

# Add quality flag column
cleaned_df['qc_flag'] = 'VALID'

# Flag missing
all_sensor_cols = [c for c in cleaned_df.columns if c.startswith('VW_') or c.startswith('T_')]
is_all_missing = cleaned_df[all_sensor_cols].isna().all(axis=1)
cleaned_df.loc[is_all_missing, 'qc_flag'] = 'MISSING'

# Check physical range violations
out_of_range_mask = pd.Series(False, index=cleaned_df.index)
for c in [col for col in cleaned_df.columns if col.startswith('VW_')]:
    invalid_vw = (cleaned_df[c] < 0.0) | (cleaned_df[c] > 0.65)
    out_of_range_mask |= invalid_vw

for c in [col for col in cleaned_df.columns if col.startswith('T_')]:
    invalid_t = (cleaned_df[c] < -20.0) | (cleaned_df[c] > 55.0)
    out_of_range_mask |= invalid_t

cleaned_df.loc[out_of_range_mask & ~is_all_missing, 'qc_flag'] = 'INVALID'

# Save cleaned representative dataset
cleaned_out_path = os.path.join(DIRS['cleaned'], 'agronomy_cleaned_representative.csv')
cleaned_df.to_csv(cleaned_out_path, index=False)
print(f"  Cleaned dataset saved: {cleaned_out_path} ({len(cleaned_df):,} rows)")

# -------------------------------------------------------------
# STEP 6, 7 & 8: TEMPORAL & ENVIRONMENTAL FEATURE ENGINEERING
# -------------------------------------------------------------
print("\n[Step 6, 7 & 8] Engineering temporal, dynamic, and lagged features...")

features_list = []

for loc, group in cleaned_df.groupby('Location'):
    group = group.sort_values('Datetime').copy()
    
    # 1. Temporal features
    group['hour'] = group['Datetime'].dt.hour
    group['day_of_year'] = group['Datetime'].dt.dayofyear
    group['month'] = group['Datetime'].dt.month
    group['year'] = group['Datetime'].dt.year
    group['season'] = group['month'].map(lambda m: 'Winter' if m in [12,1,2] else 'Spring' if m in [3,4,5] else 'Summer' if m in [6,7,8] else 'Autumn')
    
    # 2. Time intervals and gaps
    group['time_diff_hours'] = group['Datetime'].diff().dt.total_seconds() / 3600.0
    group['is_gap'] = group['time_diff_hours'] > 1.5
    
    # 3. Moisture rate of change & dynamics for primary rootzone depth (VW_30cm)
    if 'VW_30cm' in group.columns:
        # Forward lag / backward lag (strictly past-only)
        group['vw_30cm_lag1h'] = group['VW_30cm'].shift(1)
        group['vw_30cm_lag6h'] = group['VW_30cm'].shift(6)
        group['vw_30cm_lag24h'] = group['VW_30cm'].shift(24)
        group['vw_30cm_lag7d'] = group['VW_30cm'].shift(168)
        
        # Rate of change
        group['vw_30cm_d_dt_1h'] = group['VW_30cm'] - group['vw_30cm_lag1h']
        group['vw_30cm_d_dt_24h'] = group['VW_30cm'] - group['vw_30cm_lag24h']
        
        # Rolling statistics (past window only)
        group['vw_30cm_rolling_mean_24h'] = group['VW_30cm'].rolling(window=24, min_periods=6).mean()
        group['vw_30cm_rolling_std_24h'] = group['VW_30cm'].rolling(window=24, min_periods=6).std()
        group['vw_30cm_rolling_mean_7d'] = group['VW_30cm'].rolling(window=168, min_periods=24).mean()
        group['vw_30cm_rolling_std_7d'] = group['VW_30cm'].rolling(window=168, min_periods=24).std()
    
    # 4. Temperature dynamics (T_30cm)
    if 'T_30cm' in group.columns:
        group['t_30cm_lag1h'] = group['T_30cm'].shift(1)
        group['t_30cm_lag24h'] = group['T_30cm'].shift(24)
        group['t_30cm_rolling_mean_24h'] = group['T_30cm'].rolling(window=24, min_periods=6).mean()
        group['t_30cm_rolling_std_24h'] = group['T_30cm'].rolling(window=24, min_periods=6).std()
    
    # 5. Vertical moisture gradient between topsoil (30cm) and deep subsoil (150cm)
    if 'VW_30cm' in group.columns and 'VW_150cm' in group.columns:
        group['vertical_moisture_gradient_30_150'] = (group['VW_150cm'] - group['VW_30cm']) / 120.0
    
    # 6. Thermal gradient between surface and subsoil
    if 'T_30cm' in group.columns and 'T_150cm' in group.columns:
        group['thermal_gradient_30_150'] = (group['T_150cm'] - group['T_30cm']) / 120.0
        
    features_list.append(group)

feature_df = pd.concat(features_list, ignore_index=True)

feature_out_path = os.path.join(DIRS['features'], 'agronomy_features_dataset.csv')
feature_df.to_csv(feature_out_path, index=False)
print(f"  Engineered feature dataset saved: {feature_out_path} ({len(feature_df):,} rows, {feature_df.shape[1]} columns)")

# -------------------------------------------------------------
# STEP 9: GENERATE COMPREHENSIVE DIAGNOSTIC PLOTS
# -------------------------------------------------------------
print("\n[Step 9] Generating 10 high-resolution diagnostic exploratory plots...")

# Plot 1: Soil Moisture Time Series across Depths
plt.figure(figsize=(14, 6), dpi=150)
plot_sample = feature_df[feature_df['Location'] == 'CAF035'].dropna(subset=['Datetime', 'VW_30cm'])
plot_sample_slice = plot_sample[(plot_sample['Datetime'] >= '2010-01-01') & (plot_sample['Datetime'] <= '2012-12-31')]

plt.plot(plot_sample_slice['Datetime'], plot_sample_slice['VW_30cm'], label='VW 30cm (Topsoil)', color='#2b8a3e', lw=1.2)
plt.plot(plot_sample_slice['Datetime'], plot_sample_slice['VW_60cm'], label='VW 60cm', color='#1971c2', lw=1.0, alpha=0.8)
plt.plot(plot_sample_slice['Datetime'], plot_sample_slice['VW_120cm'], label='VW 120cm (Deep Root)', color='#d9480f', lw=1.0, alpha=0.7)
plt.title('Cook Agronomy Farm: Multi-Depth Soil Volumetric Water Content (Location CAF035, 2010-2012)', fontsize=12, fontweight='bold')
plt.xlabel('Date')
plt.ylabel('Volumetric Water Content ($m^3/m^3$)')
plt.grid(True, linestyle='--', alpha=0.5)
plt.legend(loc='upper right')
plt.tight_layout()
p1_path = os.path.join(DIRS['plots'], '01_soil_moisture_timeseries.png')
plt.savefig(p1_path)
plt.close()
print(f"  [+] Plot 1 saved: {p1_path}")

# Plot 2: Soil Temperature vs Volumetric Water Content
plt.figure(figsize=(9, 6), dpi=150)
sample_scatter = feature_df.dropna(subset=['T_30cm', 'VW_30cm']).sample(n=min(5000, len(feature_df)), random_state=42)
plt.scatter(sample_scatter['T_30cm'], sample_scatter['VW_30cm'], c=sample_scatter['month'], cmap='viridis', alpha=0.4, s=15)
plt.colorbar(label='Month of Year')
plt.title('Soil Temperature vs Soil Volumetric Water Content (30cm Depth)', fontsize=12, fontweight='bold')
plt.xlabel(r'Soil Temperature ($^\circ$C)')
plt.ylabel(r'Soil VWC ($m^3/m^3$)')
plt.grid(True, linestyle='--', alpha=0.5)
plt.tight_layout()
p2_path = os.path.join(DIRS['plots'], '02_soil_temp_vs_vwc.png')
plt.savefig(p2_path)
plt.close()
print(f"  [+] Plot 2 saved: {p2_path}")

# Plot 3: Vertical Depth Profile of Soil Moisture
plt.figure(figsize=(10, 6), dpi=150)
depths = [30, 60, 90, 120, 150]
vw_means = [feature_df[f'VW_{d}cm'].dropna().mean() for d in depths]
vw_stds = [feature_df[f'VW_{d}cm'].dropna().std() for d in depths]

plt.errorbar(vw_means, depths, xerr=vw_stds, fmt='-o', color='#1098ad', ecolor='#ced4da', elinewidth=3, capsize=5, lw=2)
plt.gca().invert_yaxis()
plt.title('Mean Soil Volumetric Water Content Profile by Depth (with +/- 1 std variance)', fontsize=12, fontweight='bold')
plt.xlabel(r'Volumetric Water Content ($m^3/m^3$)')
plt.ylabel('Soil Depth (cm)')
plt.grid(True, linestyle='--', alpha=0.5)
plt.tight_layout()
p3_path = os.path.join(DIRS['plots'], '03_depth_profile_vwc.png')
plt.savefig(p3_path)
plt.close()
print(f"  [+] Plot 3 saved: {p3_path}")

# Plot 4: VWC Histograms & Density
plt.figure(figsize=(10, 5), dpi=150)
for d, col in zip([30, 60, 120], ['#2f9e44', '#1c7ed6', '#e8590c']):
    valid_vw = feature_df[f'VW_{d}cm'].dropna()
    plt.hist(valid_vw, bins=50, alpha=0.5, density=True, label=f'{d}cm Depth', color=col)
plt.title('Empirical Probability Density of Soil Volumetric Water Content across Depths', fontsize=12, fontweight='bold')
plt.xlabel(r'VWC ($m^3/m^3$)')
plt.ylabel('Probability Density')
plt.legend()
plt.grid(True, linestyle='--', alpha=0.5)
plt.tight_layout()
p4_path = os.path.join(DIRS['plots'], '04_vwc_distributions.png')
plt.savefig(p4_path)
plt.close()
print(f"  [+] Plot 4 saved: {p4_path}")

# Plot 5: Monthly Seasonal Boxplots
plt.figure(figsize=(11, 5), dpi=150)
monthly_box_data = [feature_df[feature_df['month'] == m]['VW_30cm'].dropna() for m in range(1, 13)]
# pyrefly: ignore [unexpected-keyword]
plt.boxplot(monthly_box_data, labels=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'], patch_artist=True,
            boxprops=dict(facecolor='#d0ebff', color='#1971c2'), medianprops=dict(color='#e03131', lw=2))
plt.title('Seasonal Cycle: Monthly Soil Moisture Distribution at 30cm Depth (2007-2016)', fontsize=12, fontweight='bold')
plt.xlabel('Month')
plt.ylabel(r'VWC ($m^3/m^3$)')
plt.grid(True, linestyle='--', alpha=0.4)
plt.tight_layout()
p5_path = os.path.join(DIRS['plots'], '05_seasonal_monthly_patterns.png')
plt.savefig(p5_path)
plt.close()
print(f"  [+] Plot 5 saved: {p5_path}")

# Plot 6: Spatial Comparison Across Monitoring Locations
plt.figure(figsize=(12, 5), dpi=150)
loc_means = feature_df.groupby('Location')['VW_30cm'].mean().dropna()
plt.bar(loc_means.index, loc_means.values, color='#38d9a9', edgecolor='#0ca678')
plt.title('Spatial Topographic Variance: Mean VWC at 30cm across Monitoring Locations', fontsize=12, fontweight='bold')
plt.xlabel('Monitoring Location ID')
plt.ylabel(r'Mean VWC ($m^3/m^3$)')
plt.grid(axis='y', linestyle='--', alpha=0.5)
plt.tight_layout()
p6_path = os.path.join(DIRS['plots'], '06_spatial_location_comparison.png')
plt.savefig(p6_path)
plt.close()
print(f"  [+] Plot 6 saved: {p6_path}")

# Plot 7: Correlation Matrix Heatmap
plt.figure(figsize=(10, 8), dpi=150)
corr_cols = ['VW_30cm', 'VW_60cm', 'VW_120cm', 'T_30cm', 'T_60cm', 'T_120cm', 'vw_30cm_rolling_mean_24h', 'vw_30cm_rolling_std_24h', 'vertical_moisture_gradient_30_150']
corr_cols = [c for c in corr_cols if c in feature_df.columns]
corr_matrix = feature_df[corr_cols].dropna().corr()
im = plt.imshow(corr_matrix, cmap='coolwarm', vmin=-1, vmax=1)
plt.colorbar(im, fraction=0.046, pad=0.04)
plt.xticks(range(len(corr_cols)), corr_cols, rotation=45, ha='right', fontsize=9)
plt.yticks(range(len(corr_cols)), corr_cols, fontsize=9)
for i in range(len(corr_cols)):
    for j in range(len(corr_cols)):
        plt.text(j, i, f"{corr_matrix.iloc[i, j]:.2f}", ha='center', va='center', color='black', fontsize=8)
plt.title('Feature Correlation Matrix (In-Situ Soil & Environmental Dynamics)', fontsize=12, fontweight='bold')
plt.tight_layout()
p7_path = os.path.join(DIRS['plots'], '07_correlation_matrix.png')
plt.savefig(p7_path)
plt.close()
print(f"  [+] Plot 7 saved: {p7_path}")

# Plot 8: Missingness Heatmap by Month/Year
plt.figure(figsize=(12, 5), dpi=150)
missing_agg = feature_df.groupby(['year', 'month'])['VW_30cm'].apply(lambda s: s.isna().mean() * 100).unstack()
im = plt.imshow(missing_agg, cmap='Reds', aspect='auto', vmin=0, vmax=100)
plt.colorbar(im, label='% Missing Values')
plt.yticks(range(len(missing_agg.index)), missing_agg.index)
plt.xticks(range(12), ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'])
plt.title('Missing Data Heatmap by Year & Month (VW_30cm)', fontsize=12, fontweight='bold')
plt.xlabel('Month')
plt.ylabel('Year')
plt.tight_layout()
p8_path = os.path.join(DIRS['plots'], '08_missing_data_patterns.png')
plt.savefig(p8_path)
plt.close()
print(f"  [+] Plot 8 saved: {p8_path}")

# Plot 9: QC Flagged Dropouts / Range Inconsistencies
plt.figure(figsize=(12, 5), dpi=150)
sample_qc_period = feature_df[(feature_df['Location'] == 'CAF003') & (feature_df['year'] == 2008)]
plt.plot(sample_qc_period['Datetime'], sample_qc_period['VW_30cm'], label='Valid Moisture Signal', color='#2b8a3e', lw=1.0)
invalid_points = sample_qc_period[sample_qc_period['qc_flag'] == 'INVALID']
if len(invalid_points) > 0:
    plt.scatter(invalid_points['Datetime'], invalid_points['VW_30cm'], color='red', s=30, label='Flagged Invalid / Range Violations', zorder=5)
plt.title('Data Quality Audit: In-Situ Signal Screening & Anomaly Flags (Location CAF003, 2008)', fontsize=12, fontweight='bold')
plt.xlabel('Date')
plt.ylabel(r'VWC ($m^3/m^3$)')
plt.legend()
plt.grid(True, linestyle='--', alpha=0.5)
plt.tight_layout()
p9_path = os.path.join(DIRS['plots'], '09_qc_flagged_dropouts_spikes.png')
plt.savefig(p9_path)
plt.close()
print(f"  [+] Plot 9 saved: {p9_path}")

# -------------------------------------------------------------
# STEP 10: NORMAL BEHAVIOR DATASET
# -------------------------------------------------------------
print("\n[Step 10] Filtering and creating NORMAL_BEHAVIOR_DATASET.csv...")
# Normal behavior criteria:
# 1. qc_flag == 'VALID'
# 2. Both VW_30cm and T_30cm non-null
# 3. No sudden unphysical step discontinuities (|d_dt_1h| < 0.10 m3/m3/hr)
# 4. Soil temperature >= 2.0 deg C (avoid frozen soil permittivity artifacts)
normal_mask = (
    (feature_df['qc_flag'] == 'VALID') &
    (feature_df['VW_30cm'].notna()) &
    (feature_df['T_30cm'].notna()) &
    (feature_df['T_30cm'] >= 2.0) &
    (feature_df['vw_30cm_d_dt_1h'].abs() < 0.08)
)

normal_df = feature_df[normal_mask].copy()
normal_out_path = os.path.join(DIRS['normal'], 'NORMAL_BEHAVIOR_DATASET.csv')
normal_df.to_csv(normal_out_path, index=False)
print(f"  Normal behavior dataset saved: {normal_out_path} ({len(normal_df):,} rows)")

# -------------------------------------------------------------
# STEP 11 & 12: CONTROLLED SYNTHETIC DRIFT DATASET
# -------------------------------------------------------------
print("\n[Step 11 & 12] Creating SEPARATE CONTROLLED_SYNTHETIC_DRIFT dataset for algorithm benchmarking...")

# Select a contiguous healthy slice from the normal dataset (e.g. 1 year of contiguous data for location CAF035)
synthetic_source = normal_df[(normal_df['Location'] == 'CAF035') & (normal_df['year'] == 2011)].copy().reset_index(drop=True)

synthetic_records = []

# Scenario 1: Clean Baseline (No Drift)
df_clean = synthetic_source.copy()
df_clean['drift_type'] = 'none'
df_clean['drift_amount'] = 0.0
df_clean['drift_rate'] = 0.0
df_clean['drift_start_timestamp'] = 'N/A'
df_clean['drift_label'] = 'NORMAL'
df_clean['drift_source'] = 'CONTROLLED_SYNTHETIC_DRIFT'
df_clean['simulated_sensor_vwc'] = df_clean['VW_30cm']
synthetic_records.append(df_clean)

# Scenario 2: Positive Offset (+0.08 m3/m3 step shift after t = 2000 hrs)
df_pos = synthetic_source.copy()
t_split = 2000
df_pos['drift_type'] = 'positive_offset'
df_pos['drift_amount'] = np.where(df_pos.index >= t_split, 0.08, 0.0)
df_pos['drift_rate'] = 0.0
df_pos['drift_start_timestamp'] = df_pos['Datetime'].iloc[t_split].isoformat()
df_pos['drift_label'] = np.where(df_pos.index >= t_split, 'DRIFT_OFFSET_POS', 'NORMAL')
df_pos['drift_source'] = 'CONTROLLED_SYNTHETIC_DRIFT'
df_pos['simulated_sensor_vwc'] = df_pos['VW_30cm'] + df_pos['drift_amount']
synthetic_records.append(df_pos)

# Scenario 3: Gradual Linear Drift (aging probe oxidation: +0.00005 m3/m3 per hour starting at t = 1500 hrs)
df_grad = synthetic_source.copy()
t_grad = 1500
hours_drifting = np.maximum(0, df_grad.index - t_grad)
df_grad['drift_type'] = 'gradual_drift'
df_grad['drift_rate'] = 0.00005
df_grad['drift_amount'] = hours_drifting * 0.00005
df_grad['drift_start_timestamp'] = df_grad['Datetime'].iloc[t_grad].isoformat()
df_grad['drift_label'] = np.where(df_grad.index >= t_grad, 'DRIFT_GRADUAL_DEGRADATION', 'NORMAL')
df_grad['drift_source'] = 'CONTROLLED_SYNTHETIC_DRIFT'
df_grad['simulated_sensor_vwc'] = df_grad['VW_30cm'] + df_grad['drift_amount']
synthetic_records.append(df_grad)

# Scenario 4: Increasing Measurement Noise (failing ADC / loose capacitive trace)
df_noise = synthetic_source.copy()
t_noise = 2500
np.random.seed(42)
extra_noise = np.where(df_noise.index >= t_noise, np.random.normal(0, 0.04, len(df_noise)), 0.0)
df_noise['drift_type'] = 'increased_noise'
df_noise['drift_amount'] = extra_noise
df_noise['drift_rate'] = 0.0
df_noise['drift_start_timestamp'] = df_noise['Datetime'].iloc[t_noise].isoformat()
df_noise['drift_label'] = np.where(df_noise.index >= t_noise, 'DRIFT_NOISE_ANOMALY', 'NORMAL')
df_noise['drift_source'] = 'CONTROLLED_SYNTHETIC_DRIFT'
df_noise['simulated_sensor_vwc'] = df_noise['VW_30cm'] + df_noise['drift_amount']
synthetic_records.append(df_noise)

synthetic_df = pd.concat(synthetic_records, ignore_index=True)
synthetic_out_path = os.path.join(DIRS['model_ready'], 'synthetic_drift_dataset.csv')
synthetic_df.to_csv(synthetic_out_path, index=False)
print(f"  Controlled synthetic drift benchmark dataset saved: {synthetic_out_path} ({len(synthetic_df):,} rows)")

# Plot 10: Synthetic Drift Scenarios Visualization
plt.figure(figsize=(14, 8), dpi=150)
t_range = synthetic_source['Datetime']

plt.subplot(3, 1, 1)
plt.plot(t_range, df_clean['VW_30cm'], color='#2b8a3e', lw=1.2, label='True Ground Truth Soil Moisture')
plt.plot(t_range, df_pos['simulated_sensor_vwc'], color='#e03131', lw=1.2, alpha=0.8, linestyle='--', label='Simulated Positive Step Offset (+0.08 $m^3/m^3$)')
plt.title('Controlled Synthetic Drift Benchmark: Step Offset Drift', fontsize=11, fontweight='bold')
plt.ylabel('VWC ($m^3/m^3$)')
plt.legend(loc='upper right')
plt.grid(True, linestyle='--', alpha=0.5)

plt.subplot(3, 1, 2)
plt.plot(t_range, df_clean['VW_30cm'], color='#2b8a3e', lw=1.2, label='True Ground Truth Soil Moisture')
plt.plot(t_range, df_grad['simulated_sensor_vwc'], color='#f08c00', lw=1.2, alpha=0.8, linestyle='--', label='Simulated Gradual Linear Drift (+0.00005 $m^3/m^3$/hr)')
plt.title('Controlled Synthetic Drift Benchmark: Gradual Slope Degradation', fontsize=11, fontweight='bold')
plt.ylabel('VWC ($m^3/m^3$)')
plt.legend(loc='upper right')
plt.grid(True, linestyle='--', alpha=0.5)

plt.subplot(3, 1, 3)
plt.plot(t_range, df_clean['VW_30cm'], color='#2b8a3e', lw=1.2, label='True Ground Truth Soil Moisture')
plt.plot(t_range, df_noise['simulated_sensor_vwc'], color='#7048e8', lw=1.0, alpha=0.8, label=r'Simulated High-Frequency Noise Anomaly ($\sigma = 0.04$)')
plt.title('Controlled Synthetic Drift Benchmark: Increased Noise Anomaly', fontsize=11, fontweight='bold')
plt.xlabel('Date')
plt.ylabel(r'VWC ($m^3/m^3$)')
plt.legend(loc='upper right')
plt.grid(True, linestyle='--', alpha=0.5)

plt.tight_layout()
p10_path = os.path.join(DIRS['plots'], '10_synthetic_drift_examples.png')
plt.savefig(p10_path)
plt.close()
print(f"  [+] Plot 10 saved: {p10_path}")

# -------------------------------------------------------------
# STEP 13: AGRONOMY_MODEL_READY.csv & SPLIT STRATEGY
# -------------------------------------------------------------
print("\n[Step 13] Creating AGRONOMY_MODEL_READY.csv with time-based train/val/test splits...")

model_ready_cols = [
    'Datetime', 'Location', 'year', 'month', 'day_of_year', 'hour', 'season',
    'VW_30cm', 'VW_60cm', 'VW_120cm', 'T_30cm', 'T_60cm', 'T_120cm',
    'vw_30cm_lag1h', 'vw_30cm_lag24h', 'vw_30cm_lag7d',
    'vw_30cm_d_dt_1h', 'vw_30cm_d_dt_24h',
    'vw_30cm_rolling_mean_24h', 'vw_30cm_rolling_std_24h',
    'vw_30cm_rolling_mean_7d', 'vw_30cm_rolling_std_7d',
    't_30cm_rolling_mean_24h', 't_30cm_rolling_std_24h',
    'vertical_moisture_gradient_30_150', 'thermal_gradient_30_150'
]

model_ready_cols = [c for c in model_ready_cols if c in normal_df.columns]
model_ready_df = normal_df[model_ready_cols].dropna().copy()

# Add Time-Based Split Partition (Train: 2007-2012, Validation: 2013-2014, Test: 2015-2016)
def assign_split(yr):
    if yr <= 2012:
        return 'TRAIN'
    elif yr <= 2014:
        return 'VALIDATION'
    else:
        return 'TEST'

model_ready_df['split_partition'] = model_ready_df['year'].apply(assign_split)

model_ready_out_path = os.path.join(DIRS['model_ready'], 'AGRONOMY_MODEL_READY.csv')
model_ready_df.to_csv(model_ready_out_path, index=False)
print(f"  Model-ready dataset saved: {model_ready_out_path} ({len(model_ready_df):,} rows)")
print(f"    Train records: {(model_ready_df['split_partition'] == 'TRAIN').sum():,}")
print(f"    Validation records: {(model_ready_df['split_partition'] == 'VALIDATION').sum():,}")
print(f"    Test records: {(model_ready_df['split_partition'] == 'TEST').sum():,}")

# -------------------------------------------------------------
# STEP 2: BUILD AGRonomy_DATA_DICTIONARY.csv
# -------------------------------------------------------------
print("\n[Step 2] Building AGRonomy_DATA_DICTIONARY.csv...")
data_dict = [
    {
        'variable_name': 'Location',
        'physical_meaning': 'Field sensor monitoring station identifier at Cook Agronomy Farm',
        'measurement_unit': 'Categorical String',
        'measurement_method': 'Georeferenced monitoring station label (e.g. CAF003 - CAF401)',
        'temporal_resolution': 'Static / Per Observation',
        'spatial_resolution': '42 GPS locations across 37 ha agricultural field',
        'expected_range': 'CAF003 - CAF401',
        'variable_type': 'Identifier / Metadata',
        'nature': 'Metadata',
        'modeling_usefulness': 'Captures macro-topographic, elevation, and aspect variation'
    },
    {
        'variable_name': 'Date',
        'physical_meaning': 'Calendar date of observation in UTC/Local Pacific Time',
        'measurement_unit': 'MM/DD/YYYY',
        'measurement_method': 'Data logger system real-time clock',
        'temporal_resolution': 'Hourly / Daily',
        'spatial_resolution': 'Point location',
        'expected_range': '04/20/2007 - 06/16/2016',
        'variable_type': 'Temporal Identifier',
        'nature': 'Metadata',
        'modeling_usefulness': 'Allows alignment with seasonal, annual, and climatic cycles'
    },
    {
        'variable_name': 'Time',
        'physical_meaning': 'Time of observation on 24-hour clock',
        'measurement_unit': 'HH:MM (24-hour)',
        'measurement_method': 'Data logger real-time clock',
        'temporal_resolution': 'Hourly',
        'spatial_resolution': 'Point location',
        'expected_range': '0:00 - 23:00',
        'variable_type': 'Temporal Identifier',
        'nature': 'Metadata',
        'modeling_usefulness': 'Enables diurnal cycle extraction and solar-driven evaporation modeling'
    },
    {
        'variable_name': 'VW_30cm',
        'physical_meaning': 'In-situ soil volumetric water content at 30 cm depth (topsoil / tillage rootzone)',
        'measurement_unit': 'm^3/m^3 (Volume fraction)',
        'measurement_method': 'Decagon/METER 5TE capacitance/frequency domain probe retroactively calibrated (Gasch et al. 2017)',
        'temporal_resolution': 'Hourly',
        'spatial_resolution': '30 cm depth probe coordinate',
        'expected_range': '0.00 - 0.55 m^3/m^3',
        'variable_type': 'Continuous Measurement',
        'nature': 'Derived / Soil-Calibrated Measurement',
        'modeling_usefulness': 'Primary target variable for upper rootzone moisture dynamics'
    },
    {
        'variable_name': 'VW_60cm',
        'physical_meaning': 'Soil volumetric water content at 60 cm depth (mid-rootzone)',
        'measurement_unit': 'm^3/m^3 (Volume fraction)',
        'measurement_method': '5TE capacitance probe with soil-specific calibration',
        'temporal_resolution': 'Hourly',
        'spatial_resolution': '60 cm depth',
        'expected_range': '0.00 - 0.55 m^3/m^3',
        'variable_type': 'Continuous Measurement',
        'nature': 'Derived / Soil-Calibrated Measurement',
        'modeling_usefulness': 'Tracks wetting-front infiltration and intermediate buffer dynamics'
    },
    {
        'variable_name': 'VW_90cm',
        'physical_meaning': 'Soil volumetric water content at 90 cm depth (subsoil horizon)',
        'measurement_unit': 'm^3/m^3 (Volume fraction)',
        'measurement_method': '5TE capacitance probe with soil-specific calibration',
        'temporal_resolution': 'Hourly',
        'spatial_resolution': '90 cm depth',
        'expected_range': '0.00 - 0.55 m^3/m^3',
        'variable_type': 'Continuous Measurement',
        'nature': 'Derived / Soil-Calibrated Measurement',
        'modeling_usefulness': 'Evaluates percolation and sub-surface moisture retention'
    },
    {
        'variable_name': 'VW_120cm',
        'physical_meaning': 'Soil volumetric water content at 120 cm depth (deep rootzone)',
        'measurement_unit': 'm^3/m^3 (Volume fraction)',
        'measurement_method': '5TE capacitance probe with soil-specific calibration',
        'temporal_resolution': 'Hourly',
        'spatial_resolution': '120 cm depth',
        'expected_range': '0.00 - 0.55 m^3/m^3',
        'variable_type': 'Continuous Measurement',
        'nature': 'Derived / Soil-Calibrated Measurement',
        'modeling_usefulness': 'Deep ground truth boundary condition'
    },
    {
        'variable_name': 'VW_150cm',
        'physical_meaning': 'Soil volumetric water content at 150 cm depth (deep vadose baseline)',
        'measurement_unit': 'm^3/m^3 (Volume fraction)',
        'measurement_method': '5TE capacitance probe with soil-specific calibration',
        'temporal_resolution': 'Hourly',
        'spatial_resolution': '150 cm depth',
        'expected_range': '0.00 - 0.55 m^3/m^3',
        'variable_type': 'Continuous Measurement',
        'nature': 'Derived / Soil-Calibrated Measurement',
        'modeling_usefulness': 'Provides stable deep reference unaffected by short-term evaporation'
    },
    {
        'variable_name': 'T_30cm',
        'physical_meaning': 'In-situ soil temperature at 30 cm depth',
        'measurement_unit': 'Degrees Celsius (C)',
        'measurement_method': 'Onboard thermistor within 5TE sensor body (factory calibrated)',
        'temporal_resolution': 'Hourly',
        'spatial_resolution': '30 cm depth',
        'expected_range': '-10.0 to 40.0 C',
        'variable_type': 'Continuous Measurement',
        'nature': 'Raw Measurement',
        'modeling_usefulness': 'Identifies freezing/thawing transitions and thermal dielectric sensitivity'
    },
    {
        'variable_name': 'T_60cm',
        'physical_meaning': 'Soil temperature at 60 cm depth',
        'measurement_unit': 'Degrees Celsius (C)',
        'measurement_method': 'Onboard thermistor (factory calibrated)',
        'temporal_resolution': 'Hourly',
        'spatial_resolution': '60 cm depth',
        'expected_range': '-5.0 to 35.0 C',
        'variable_type': 'Continuous Measurement',
        'nature': 'Raw Measurement',
        'modeling_usefulness': 'Provides intermediate subsurface thermal reference'
    },
    {
        'variable_name': 'T_90cm',
        'physical_meaning': 'Soil temperature at 90 cm depth',
        'measurement_unit': 'Degrees Celsius (C)',
        'measurement_method': 'Onboard thermistor (factory calibrated)',
        'temporal_resolution': 'Hourly',
        'spatial_resolution': '90 cm depth',
        'expected_range': '0.0 to 30.0 C',
        'variable_type': 'Continuous Measurement',
        'nature': 'Raw Measurement',
        'modeling_usefulness': 'Deep thermal dampening feature'
    },
    {
        'variable_name': 'T_120cm',
        'physical_meaning': 'Soil temperature at 120 cm depth',
        'measurement_unit': 'Degrees Celsius (C)',
        'measurement_method': 'Onboard thermistor (factory calibrated)',
        'temporal_resolution': 'Hourly',
        'spatial_resolution': '120 cm depth',
        'expected_range': '0.0 to 25.0 C',
        'variable_type': 'Continuous Measurement',
        'nature': 'Raw Measurement',
        'modeling_usefulness': 'Deep thermal dampening baseline'
    },
    {
        'variable_name': 'T_150cm',
        'physical_meaning': 'Soil temperature at 150 cm depth',
        'measurement_unit': 'Degrees Celsius (C)',
        'measurement_method': 'Onboard thermistor (factory calibrated)',
        'temporal_resolution': 'Hourly',
        'spatial_resolution': '150 cm depth',
        'expected_range': '0.0 to 25.0 C',
        'variable_type': 'Continuous Measurement',
        'nature': 'Raw Measurement',
        'modeling_usefulness': 'Deep thermal boundary condition'
    },
    {
        'variable_name': 'BulkDensity',
        'physical_meaning': 'Dry soil bulk density (from CAF_BulkDensity.txt)',
        'measurement_unit': 'g/cm^3',
        'measurement_method': 'Intact core sampling at sensor depths & laboratory gravimetric oven drying',
        'temporal_resolution': 'Static per location/depth',
        'spatial_resolution': 'Specific monitoring profile',
        'expected_range': '1.10 - 1.65 g/cm^3',
        'variable_type': 'Soil Physical Property',
        'nature': 'Ground Truth Environmental Attribute',
        'modeling_usefulness': 'Essential for converting gravimetric water content to volumetric water content'
    },
    {
        'variable_name': 'Sand / Silt / Clay',
        'physical_meaning': 'Soil textural fractions (from CAF_ParticleSize.txt)',
        'measurement_unit': 'Percent (%)',
        'measurement_method': 'Hydrometer / pipette particle size analysis',
        'temporal_resolution': 'Static per location/depth',
        'spatial_resolution': 'Specific monitoring profile',
        'expected_range': '0.0 - 100.0 %',
        'variable_type': 'Soil Physical Property',
        'nature': 'Ground Truth Environmental Attribute',
        'modeling_usefulness': 'Determines field capacity, wilting point, and dielectric water retention curve'
    }
]

dict_df = pd.DataFrame(data_dict)
dict_out_path = 'AGRonomy_DATA_DICTIONARY.csv'
dict_df.to_csv(dict_out_path, index=False)
print(f"  [+] Data dictionary written to: {dict_out_path}")

# Write location inventory summary
loc_stats_df = pd.DataFrame(location_stats)
loc_stats_df.to_csv(os.path.join(DIRS['reports'], 'caf_location_inventory_table.csv'), index=False)

print("\n>>> Core data processing pipeline finished successfully.")
