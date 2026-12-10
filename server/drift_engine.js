/**
 * SoilSync Evidence-Based Drift Detection & Self-Calibration Engine
 * ================================================================
 * Precision Agriculture Multi-Source Sensor Reliability Framework
 *
 * Implements:
 * - Step 0: Deployment Case Gating (lab_same_soil, lab_diff_soil, outdoor_similar, outdoor_distinct, transported, injected_fault)
 * - Step 1: Linear VWC Calibration, Peer Median Residual r_i(t), EWMA Smoothed Drift D_i(t), Peer Spread S(t)
 * - Step 2: Pre-Calibration Gates (valid data, S(t) <= S_max, |D_i| > D_min, persistence N, rain/surge lock, raw log)
 * - Step 3: Outdoor NASA SMAP Trend Correlation rho_i = corr(d_theta_i, d_theta_SMAP)
 * - Step 4: Weighted Confidence Gate C = w1*C_peer + w2*C_persist + w3*C_ref + w4*C_quality (>= 0.8 apply, 0.5-0.8 alert, < 0.5 log)
 * - Step 5 & 6: Gradual Capped Offset b_hat_new = b_hat_old + alpha * clip(D_i, -B_max, B_max) + Rollback safety check
 * - Exception Rules:
 *   1. > 5 drift variability events within 500 m in 1 hour -> manual checkup required
 *   2. Static/stuck node while peers change -> hardware alert + peer comparison/imputation value
 *   3. Moist-to-dry node ratio in [0.5, 1.5] (for >= 4 fresh nodes) -> suppress false drift exception
 */

const CASE_POLICIES = {
  outdoor_similar: { allowPeer: true, allowSmapWeather: true, allowAutoCorrect: true, weakPeer: false },
  outdoor_distinct: { allowPeer: true, allowSmapWeather: true, allowAutoCorrect: false, weakPeer: true },
  lab_same_soil: { allowPeer: true, allowSmapWeather: false, allowAutoCorrect: true, weakPeer: false },
  lab_diff_soil: { allowPeer: false, allowSmapWeather: false, allowAutoCorrect: false, weakPeer: false },
  transported: { allowPeer: false, allowSmapWeather: false, allowAutoCorrect: false, weakPeer: false },
  injected_fault: { allowPeer: true, allowSmapWeather: false, allowAutoCorrect: true, weakPeer: false },
};

const DEFAULT_PLOT_COORDS = {
  NODE_01: { lat: 46.7815, lon: -117.0825 },
  NODE_02: { lat: 46.7819, lon: -117.0820 },
  NODE_03: { lat: 46.7812, lon: -117.0830 },
  NODE_04: { lat: 46.7822, lon: -117.0818 },
  NODE_05: { lat: 46.7817, lon: -117.0814 },
  NODE_06: { lat: 46.7810, lon: -117.0822 },
};

function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function pearsonCorrelation(xs, ys) {
  const n = Math.min(xs.length, ys.length);
  if (n < 2) return null;
  const xSlice = xs.slice(-n);
  const ySlice = ys.slice(-n);
  const meanX = xSlice.reduce((a, b) => a + b, 0) / n;
  const meanY = ySlice.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xSlice[i] - meanX;
    const dy = ySlice[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  if (denX === 0 || denY === 0) return null;
  return Math.max(-1, Math.min(1, num / Math.sqrt(denX * denY)));
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function round3(val) {
  return Math.round(val * 1000) / 1000;
}

export class DriftEngine {
  constructor(config = {}) {
    this.config = {
      experimentCase: config.experimentCase ?? 'outdoor_similar',
      discrepancyThreshold: config.discrepancyThreshold ?? 0.05,
      dMin: config.dMin ?? 0.03,
      maxPeerSpread: config.maxPeerSpread ?? 0.05,
      persistenceSamples: config.persistenceSamples ?? 5,
      maxFreshnessMs: config.maxFreshnessMs ?? 5000,
      lambdaEwma: config.lambdaEwma ?? 0.30,
      alphaOffset: config.alphaOffset ?? 0.25,
      bMaxOffset: config.bMaxOffset ?? 0.18,
      stuckVarianceThreshold: config.stuckVarianceThreshold ?? 1e-6,
      noiseStdThreshold: config.noiseStdThreshold ?? 0.035,
      simultaneousSurgeThreshold: config.simultaneousSurgeThreshold ?? 0.03,
      correctionGain: config.correctionGain ?? 0.85,
      // Spatial-temporal oscillation exception (> 5 events within 500 m in 1 hr)
      variabilityRadiusMeters: config.variabilityRadiusMeters ?? 500,
      variabilityWindowMs: config.variabilityWindowMs ?? 3600000,
      variabilityMaxEvents: config.variabilityMaxEvents ?? 5,
      // Moist-to-dry ratio exception gate [0.5, 1.5]
      moistDryMidpointVwc: config.moistDryMidpointVwc ?? 0.25,
      moistDryRatioMin: config.moistDryRatioMin ?? 0.5,
      moistDryRatioMax: config.moistDryRatioMax ?? 1.5,
      // Static probe peer comparison / imputation toggle
      allowStuckPeerImputation: config.allowStuckPeerImputation ?? true,
      // Step 4 confidence weights (sum = 1.0)
      confidenceWeights: config.confidenceWeights ?? {
        peer: 0.35,
        persist: 0.25,
        ref: 0.20,
        quality: 0.20,
      },
    };

    // Per-node persistent state
    this.consecutiveDiscrepancies = new Map();
    this.smoothedDrifts = new Map();
    this.offsetEstimates = new Map(); // b_hat_i
    this.manualOffsets = new Map(); // operator-triggered software offsets
    this.offsetHistory = [];
    this.lastDriftSign = new Map();
    // Rolling 1-hour buffer of variability events: { timestampMs, nodeId, lat, lon }
    this.variabilityEvents = [];
  }

  updateConfig(newConfig = {}) {
    this.config = {
      ...this.config,
      ...newConfig,
      confidenceWeights: {
        ...this.config.confidenceWeights,
        ...(newConfig.confidenceWeights || {}),
      },
    };
  }

  getConfig() {
    return { ...this.config };
  }

  getOffsetHistory(limit = 50) {
    return this.offsetHistory.slice(-limit).reverse();
  }

  /**
   * Operator-triggered recalibration for live nodes (handles 2-node ties via NASA reference)
   */
  setManualOffset(nodeId, offsetVwc, reason = 'USER_TRIGGERED_CONSENSUS_NASA_RECALIBRATED') {
    const id = (nodeId || '').trim().toUpperCase();
    const oldOffset = this.manualOffsets.get(id) ?? this.offsetEstimates.get(id) ?? 0;
    const rounded = round3(offsetVwc);
    this.manualOffsets.set(id, rounded);
    this.offsetEstimates.set(id, rounded);
    this.offsetHistory.push({
      timestamp_utc: new Date().toISOString(),
      node_id: id,
      old_offset: oldOffset,
      new_offset: rounded,
      confidence: 0.92,
      reason,
    });
    if (this.offsetHistory.length > 200) this.offsetHistory.shift();
    return rounded;
  }

  clearManualOffsets(nodeId = null) {
    if (nodeId) {
      const id = nodeId.trim().toUpperCase();
      this.manualOffsets.delete(id);
      this.offsetEstimates.delete(id);
    } else {
      this.manualOffsets.clear();
      this.offsetEstimates.clear();
    }
  }

  /**
   * Step 1: Linear moisture calibration theta_i = a * x_i + b (default calibrated 3.3V capacitive probe)
   */
  voltageToVwc(voltageV, rawAdc = null, slopeA = -0.25, interceptB = 0.725) {
    if (voltageV === null || voltageV === undefined || isNaN(voltageV)) {
      if (rawAdc !== null && !isNaN(rawAdc)) {
        voltageV = (rawAdc / 4095.0) * 3.3;
      } else {
        return 0.20;
      }
    }
    // Equivalent to 0.45 - 0.25 * (voltageV - 1.10) = -0.25 * voltageV + 0.725
    const vwc = slopeA * voltageV + interceptB;
    return round3(clamp(vwc, 0.02, 0.48));
  }

  _getNodeCoords(nodeId, telemetry = null) {
    if (telemetry && typeof telemetry.latitude === 'number' && typeof telemetry.longitude === 'number') {
      return { lat: telemetry.latitude, lon: telemetry.longitude };
    }
    return DEFAULT_PLOT_COORDS[nodeId] || { lat: 46.7815, lon: -117.0825 };
  }

  _recordVariabilityIfChanged(nodeId, deltaPeer, coords, now) {
    const windowCutoff = now - this.config.variabilityWindowMs;
    this.variabilityEvents = this.variabilityEvents.filter(e => e.timestampMs >= windowCutoff);

    const prevSign = this.lastDriftSign.get(nodeId) ?? 0;
    const threshold = this.config.dMin;
    const currSign = Math.abs(deltaPeer) >= threshold ? (deltaPeer > 0 ? 1 : -1) : 0;

    // Count when a node enters/exits drift or reverses sign within 500 m
    if (currSign !== prevSign && (currSign !== 0 || prevSign !== 0)) {
      this.variabilityEvents.push({
        timestampMs: now,
        nodeId,
        lat: coords.lat,
        lon: coords.lon,
      });
    }
    this.lastDriftSign.set(nodeId, currSign);

    const nearbyCount = this.variabilityEvents.filter(
      e => haversineMeters(coords.lat, coords.lon, e.lat, e.lon) <= this.config.variabilityRadiusMeters
    ).length;

    return nearbyCount;
  }

  /**
   * Evaluate incoming telemetry against peers, history, SMAP/POWER context, and Step 0-6 gates.
   */
  evaluateNode(nodeId, telemetry, allNodes = {}, nodeHistory = {}, envContext = null) {
    const now = Date.now();
    const normalizedNodeId = (nodeId || '').trim().toUpperCase();
    const policy = CASE_POLICIES[this.config.experimentCase] || CASE_POLICIES.outdoor_similar;
    const nodeCoords = this._getNodeCoords(normalizedNodeId, telemetry);

    // 1. Initial calibrated moisture estimate (theta_i)
    const initialVwc = this.voltageToVwc(telemetry.sensor_voltage_v, telemetry.raw_adc);

    // 2. Discover fresh online peers within maxFreshnessMs (default 30s)
    const activePeers = [];
    for (const [peerId, peerEntry] of Object.entries(allNodes)) {
      if (peerId === normalizedNodeId) continue;
      if (!peerEntry || !peerEntry.latest_telemetry || !peerEntry.last_seen_utc) continue;

      const lastSeenTime = new Date(peerEntry.last_seen_utc).getTime();
      const ageMs = now - lastSeenTime;
      if (ageMs <= this.config.maxFreshnessMs) {
        const peerVwc = this.voltageToVwc(
          peerEntry.latest_telemetry.sensor_voltage_v,
          peerEntry.latest_telemetry.raw_adc
        );
        activePeers.push({
          nodeId: peerId,
          vwc: peerVwc,
          voltage: peerEntry.latest_telemetry.sensor_voltage_v,
          rawAdc: peerEntry.latest_telemetry.raw_adc,
          ageMs,
          coords: this._getNodeCoords(peerId, peerEntry.latest_telemetry),
        });
      }
    }

    // 3. Peer Reference Median, Peer Disagreement Spread S(t), and Moist/Dry Ratio Check
    let peerReferenceVwc = null;
    let peerSpreadVwc = 0.0;
    let peerMethod = policy.allowPeer ? 'isolated_node' : 'case_peer_disabled';
    let isAmbiguous = false;

    if (policy.allowPeer && activePeers.length === 1) {
      peerReferenceVwc = activePeers[0].vwc;
      peerSpreadVwc = 0.0;
      peerMethod = 'ambiguous_pair';
      isAmbiguous = true;
    } else if (policy.allowPeer && activePeers.length >= 2) {
      const sorted = activePeers.map(p => p.vwc).sort((a, b) => a - b);
      const mid = Math.floor(sorted.length / 2);
      peerReferenceVwc = round3(
        sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
      );
      peerSpreadVwc = round3(sorted[sorted.length - 1] - sorted[0]);
      peerMethod = policy.weakPeer ? 'spatial_distinct_weak' : 'spatial_consensus_median';
      isAmbiguous = false;
    }

    // Exception 5c: Moist-to-dry ratio check across fresh plot nodes (e.g., 10 nodes -> 0.5..1.5 suppresses alert)
    const allFreshVwcs = [initialVwc, ...activePeers.map(p => p.vwc)];
    let moistNodesCount = 0;
    let dryNodesCount = 0;
    for (const v of allFreshVwcs) {
      if (v >= this.config.moistDryMidpointVwc) moistNodesCount += 1;
      else dryNodesCount += 1;
    }
    const moistDryRatio = dryNodesCount > 0 ? round3(moistNodesCount / dryNodesCount) : null;
    const ratioExceptionSuppressed =
      allFreshVwcs.length >= 4 &&
      moistDryRatio !== null &&
      moistDryRatio >= this.config.moistDryRatioMin &&
      moistDryRatio <= this.config.moistDryRatioMax;

    // 4. Residual r_i(t) & EWMA Smoothed Drift D_i(t)
    const deltaPeer = peerReferenceVwc !== null ? round3(initialVwc - peerReferenceVwc) : 0.0;
    const absDiscrepancy = Math.abs(deltaPeer);

    const prevD = this.smoothedDrifts.get(normalizedNodeId) ?? deltaPeer;
    const smoothedDrift =
      peerReferenceVwc !== null
        ? round3(this.config.lambdaEwma * deltaPeer + (1 - this.config.lambdaEwma) * prevD)
        : 0.0;
    this.smoothedDrifts.set(normalizedNodeId, smoothedDrift);

    // 5. Historical Stability: Stuck, Noise & Static-vs-Changing-Peers (Exception 5b)
    const historyList = (nodeHistory[normalizedNodeId] || []).slice(-15);
    let isStuck = false;
    let isNoisy = false;
    let peersChangingWhileStatic = false;

    if (historyList.length >= 8) {
      const pastAdcs = historyList.map(h => h.raw_adc);
      const pastVwcs = historyList.map(h => this.voltageToVwc(h.sensor_voltage_v, h.raw_adc));

      const meanVwc = pastVwcs.reduce((a, b) => a + b, 0) / pastVwcs.length;
      const variance = pastVwcs.reduce((a, b) => a + (b - meanVwc) ** 2, 0) / pastVwcs.length;
      const stdDev = Math.sqrt(variance);

      if (new Set(pastAdcs).size === 1) {
        isStuck = true;
      }
      if (stdDev > this.config.noiseStdThreshold) {
        isNoisy = true;
      }
    }

    if (policy.allowPeer && activePeers.length >= 1 && historyList.length >= 4) {
      const oldestSelf = historyList[Math.max(0, historyList.length - 6)];
      const selfChange = Math.abs(initialVwc - this.voltageToVwc(oldestSelf.sensor_voltage_v, oldestSelf.raw_adc));
      let changingPeers = 0;
      for (const peer of activePeers) {
        const peerHist = nodeHistory[peer.nodeId] || [];
        if (peerHist.length >= 4) {
          const oldPeer = peerHist[Math.max(0, peerHist.length - 6)];
          const peerChange = Math.abs(peer.vwc - this.voltageToVwc(oldPeer.sensor_voltage_v, oldPeer.raw_adc));
          if (peerChange >= 0.025) changingPeers += 1;
        }
      }
      if ((isStuck || selfChange < 0.003) && changingPeers >= 1) {
        peersChangingWhileStatic = true;
      }
    }

    // 6. Exception 5a: > 5 variable drifts within 500 m in 1 hour
    const variabilityEvents1h = this._recordVariabilityIfChanged(normalizedNodeId, deltaPeer, nodeCoords, now);
    const highVariability500m1h = variabilityEvents1h > this.config.variabilityMaxEvents;

    // 7. Persistence Tracking (using |D_i| > D_min or |deltaPeer| >= discrepancyThreshold)
    let currentConsecutive = this.consecutiveDiscrepancies.get(normalizedNodeId) || 0;
    const exceedsThreshold = absDiscrepancy >= this.config.discrepancyThreshold || Math.abs(smoothedDrift) > this.config.dMin;

    if (policy.allowPeer && exceedsThreshold && !ratioExceptionSuppressed) {
      currentConsecutive += 1;
    } else {
      currentConsecutive = Math.max(0, currentConsecutive - 1);
    }
    this.consecutiveDiscrepancies.set(normalizedNodeId, currentConsecutive);
    const isPersistent = currentConsecutive >= this.config.persistenceSamples;

    // 8. Rain / Simultaneous Surge Check (Step 2 #5: DO NOT auto-correct during rain/surge!)
    let simultaneousSurge = false;
    let rainContextAvailable = false;
    let precipitationMm = 0;

    if (policy.allowSmapWeather && envContext && envContext.precipitation_mm !== undefined && envContext.precipitation_mm !== null) {
      rainContextAvailable = true;
      precipitationMm = Number(envContext.precipitation_mm);
    }

    if (activePeers.length > 0 && historyList.length >= 2) {
      const prevSelf = historyList[historyList.length - 2];
      const selfJump = initialVwc - this.voltageToVwc(prevSelf.sensor_voltage_v, prevSelf.raw_adc);

      if (selfJump >= this.config.simultaneousSurgeThreshold) {
        for (const peer of activePeers) {
          const peerHist = nodeHistory[peer.nodeId] || [];
          if (peerHist.length >= 2) {
            const prevPeer = peerHist[peerHist.length - 2];
            if (peer.vwc - this.voltageToVwc(prevPeer.sensor_voltage_v, prevPeer.raw_adc) >= this.config.simultaneousSurgeThreshold * 0.7) {
              simultaneousSurge = true;
              break;
            }
          }
        }
      }
    }

    const weatherGated = policy.allowSmapWeather && (simultaneousSurge || (rainContextAvailable && precipitationMm > 0.2));

    // 9. Step 3: Outdoor NASA SMAP Trend Correlation rho_i = corr(d_theta_i, d_theta_SMAP)
    let smapCorrelation = null;
    let cRef = policy.allowSmapWeather ? 0.5 : 1.0; // Neutral 0.5 when SMAP unavailable outdoors

    if (policy.allowSmapWeather && envContext && Array.isArray(envContext.smap_series) && envContext.smap_series.length >= 3 && historyList.length >= 3) {
      const nodeDeltas = [];
      for (let i = 1; i < historyList.length; i++) {
        const cur = this.voltageToVwc(historyList[i].sensor_voltage_v, historyList[i].raw_adc);
        const prev = this.voltageToVwc(historyList[i - 1].sensor_voltage_v, historyList[i - 1].raw_adc);
        nodeDeltas.push(cur - prev);
      }
      const smapDeltas = [];
      for (let i = 1; i < envContext.smap_series.length; i++) {
        smapDeltas.push(envContext.smap_series[i].vwc - envContext.smap_series[i - 1].vwc);
      }
      smapCorrelation = pearsonCorrelation(nodeDeltas, smapDeltas);
      if (smapCorrelation !== null) {
        smapCorrelation = round3(smapCorrelation);
        // Strong agreement with SMAP raises reference support; divergence lowers it or flags anomaly
        cRef = round3(clamp((smapCorrelation + 1) / 2, 0.2, 1.0));
      }
    }

    // 10. Step 4: Weighted Recalibration Confidence Score C in [0, 1]
    const w = this.config.confidenceWeights;
    const peersAgree = activePeers.length >= 2 ? peerSpreadVwc <= this.config.maxPeerSpread : false;
    const cPeer = !policy.allowPeer || isAmbiguous || activePeers.length < 2
      ? 0.0
      : peersAgree
      ? clamp(1 - peerSpreadVwc / (2 * this.config.maxPeerSpread), 0.5, 1.0)
      : 0.2;
    const cPersist = clamp(currentConsecutive / this.config.persistenceSamples, 0, 1);
    const cQuality = (isStuck || isNoisy || highVariability500m1h || weatherGated) ? 0.2 : 1.0;

    const recalibrationConfidence = round3(
      clamp(w.peer * cPeer + w.persist * cPersist + w.ref * cRef + w.quality * cQuality, 0, 1)
    );

    // 11. Continuous Drift Severity Score [0.02 - 1.0] & Anomaly Classification
    let driftScore = 0.02;
    if (peerReferenceVwc !== null && !ratioExceptionSuppressed) {
      const ratio = absDiscrepancy / this.config.discrepancyThreshold;
      const persistenceFactor = Math.min(1.0, currentConsecutive / this.config.persistenceSamples);
      driftScore = Math.min(1.0, Math.max(0.02, ratio * 0.45 + persistenceFactor * 0.50));
      if (weatherGated) {
        driftScore = Math.max(0.05, driftScore * 0.35);
      }
    }
    driftScore = Math.round(driftScore * 100) / 100;

    let driftType = 'none';
    let driftStatus = 'normal';
    let reasonCode = 'NOMINAL_OPERATION';
    let manualReviewFlag = false;

    if (highVariability500m1h) {
      driftType = 'high_variability';
      driftStatus = 'manual_review';
      manualReviewFlag = true;
      reasonCode = 'ERR_HIGH_VARIABILITY_500M_1HR_MANUAL_CHECKUP';
    } else if (peersChangingWhileStatic || isStuck) {
      driftType = 'stuck';
      driftStatus = 'manual_review';
      manualReviewFlag = true;
      reasonCode = peersChangingWhileStatic
        ? 'WARN_STATIC_NODE_PEERS_CHANGING_CHECK_PROBE'
        : 'ERR_SENSOR_INVARIANT_VALUE_STUCK';
    } else if (isNoisy) {
      driftType = 'noise';
      driftStatus = 'manual_review';
      manualReviewFlag = true;
      reasonCode = 'ERR_HIGH_FREQUENCY_ELECTRONIC_NOISE';
    } else if (ratioExceptionSuppressed) {
      driftType = 'none';
      driftStatus = 'normal';
      reasonCode = 'INFO_BIMODAL_MOIST_DRY_RATIO_BALANCED';
    } else if (weatherGated) {
      driftType = 'none';
      driftStatus = 'normal';
      reasonCode = simultaneousSurge
        ? 'INFO_SIMULTANEOUS_MOISTURE_SURGE_DETECTED'
        : 'INFO_RAIN_EVENT_CALIBRATION_LOCKED';
    } else if (policy.allowPeer && exceedsThreshold) {
      if (isAmbiguous) {
        driftType = 'ambiguous';
        if (isPersistent) {
          driftStatus = 'manual_review';
          manualReviewFlag = true;
          reasonCode = 'AMBIGUOUS_TWO_NODE_DISCREPANCY_VERIFICATION_REQUIRED';
        } else {
          driftStatus = 'suspected_drift';
          reasonCode = 'WARN_TRANSIENT_TWO_NODE_DISCREPANCY';
        }
      } else if (isPersistent) {
        driftType = absDiscrepancy > 0.08 ? 'offset' : 'gradual';
        if (recalibrationConfidence >= 0.8 && policy.allowAutoCorrect && peersAgree) {
          driftStatus = 'suspected_drift';
          manualReviewFlag = false;
          reasonCode = 'ERR_PEER_DIVERGENCE_PERSISTENT_ELIGIBLE';
        } else {
          driftStatus = recalibrationConfidence >= 0.5 ? 'manual_review' : 'suspected_drift';
          manualReviewFlag = recalibrationConfidence >= 0.5 && !policy.allowAutoCorrect;
          reasonCode = 'ERR_PEER_DIVERGENCE_PERSISTENT_NO_PRECIP';
        }
      } else {
        driftType = 'offset';
        driftStatus = 'suspected_drift';
        reasonCode = 'WARN_MODERATE_PEER_DEVIATION';
      }
    }

    // 12. Step 5 & 6: Safe Gradual Capped Self-Calibration & Rollback Check
    let correctedVwc = initialVwc;
    let driftMagnitude = 0.0;
    let offsetApplied = this.offsetEstimates.get(normalizedNodeId) ?? 0.0;
    let calibrationAction = 'none';
    const peerImputedVwc = peerReferenceVwc;

    const eligibleForCalibration =
      policy.allowPeer &&
      policy.allowAutoCorrect &&
      !isAmbiguous &&
      activePeers.length >= 2 &&
      peersAgree &&
      isPersistent &&
      !weatherGated &&
      !ratioExceptionSuppressed &&
      !highVariability500m1h &&
      !isStuck &&
      !isNoisy &&
      !peersChangingWhileStatic &&
      Math.abs(smoothedDrift) > this.config.dMin;

    if (this.manualOffsets.has(normalizedNodeId)) {
      offsetApplied = this.manualOffsets.get(normalizedNodeId);
      correctedVwc = round3(clamp(initialVwc - offsetApplied, 0.02, 0.48));
      driftMagnitude = offsetApplied;
      calibrationAction = 'applied';
      manualReviewFlag = false;
      driftStatus = 'normal';
      reasonCode = 'USER_TRIGGERED_CONSENSUS_NASA_RECALIBRATED';
    } else if (eligibleForCalibration && recalibrationConfidence >= 0.8) {
      if (Math.abs(offsetApplied) >= this.config.bMaxOffset) {
        calibrationAction = 'blocked_bmax';
        manualReviewFlag = true;
        driftStatus = 'manual_review';
        reasonCode = 'ERR_OFFSET_LIMIT_BMAX_REACHED';
      } else {
        const clippedD = clamp(smoothedDrift, -this.config.bMaxOffset, this.config.bMaxOffset);
        const candidateOffset = round3(
          clamp(offsetApplied + this.config.alphaOffset * clippedD, -this.config.bMaxOffset, this.config.bMaxOffset)
        );
        const candidateVwc = round3(clamp(initialVwc - candidateOffset, 0.02, 0.48));

        // Step 6 Rollback: Ensure correction reduces peer residual
        if (Math.abs(candidateVwc - peerReferenceVwc) <= absDiscrepancy) {
          const prevOffset = offsetApplied;
          offsetApplied = candidateOffset;
          this.offsetEstimates.set(normalizedNodeId, offsetApplied);
          correctedVwc = candidateVwc;
          driftMagnitude = offsetApplied;
          calibrationAction = 'applied';
          reasonCode = 'AUTONOMOUS_PEER_CONSENSUS_COMPENSATED';
          this.offsetHistory.push({
            timestamp_utc: new Date(now).toISOString(),
            node_id: normalizedNodeId,
            old_offset: prevOffset,
            new_offset: offsetApplied,
            confidence: recalibrationConfidence,
            reason: reasonCode,
          });
          if (this.offsetHistory.length > 200) this.offsetHistory.shift();
        } else {
          // Roll back to previous offset
          correctedVwc = round3(clamp(initialVwc - offsetApplied, 0.02, 0.48));
          calibrationAction = 'rolled_back';
          reasonCode = 'WARN_CALIBRATION_ROLLED_BACK_ERROR_INCREASED';
        }
      }
    } else if (peersChangingWhileStatic && this.config.allowStuckPeerImputation && peerReferenceVwc !== null && !isAmbiguous) {
      // Static node exception: preserve raw reading, flag hardware check, and expose peer-imputed estimate
      correctedVwc = peerReferenceVwc;
      calibrationAction = 'peer_imputed';
    } else if (policy.allowPeer && !weatherGated && !ratioExceptionSuppressed && exceedsThreshold && recalibrationConfidence >= 0.5) {
      calibrationAction = 'alert_only';
    } else if (policy.allowPeer && !weatherGated && !ratioExceptionSuppressed && exceedsThreshold) {
      calibrationAction = 'logged_only';
    }

    // UI measurement reliability score (0-100%)
    let confidenceScore = Math.max(0.30, Math.min(0.99, 1.0 - driftScore * 0.55));
    if (calibrationAction === 'applied') {
      confidenceScore = Math.max(confidenceScore, 0.90);
    }
    confidenceScore = Math.round(confidenceScore * 100);

    return {
      experiment_case: this.config.experimentCase,
      initial_moisture_vwc: initialVwc,
      peer_reference_vwc: peerReferenceVwc,
      peer_spread_vwc: peerSpreadVwc,
      delta_peer: deltaPeer,
      smoothed_drift_vwc: smoothedDrift,
      peer_method: peerMethod,
      active_peer_count: activePeers.length,
      is_ambiguous: isAmbiguous,
      drift_score: driftScore,
      drift_status: driftStatus,
      drift_type: driftType,
      drift_magnitude: driftMagnitude,
      offset_b_hat: offsetApplied,
      calibration_action: calibrationAction,
      recalibration_confidence: recalibrationConfidence,
      smap_correlation: smapCorrelation,
      consecutive_discrepancy_count: currentConsecutive,
      is_persistent: isPersistent,
      is_stuck: isStuck,
      is_noisy: isNoisy,
      peers_changing_while_static: peersChangingWhileStatic,
      peer_imputed_vwc: peerImputedVwc,
      variability_events_1h: variabilityEvents1h,
      high_variability_500m_1h: highVariability500m1h,
      moist_dry_ratio: moistDryRatio,
      ratio_exception_suppressed: ratioExceptionSuppressed,
      simultaneous_surge: simultaneousSurge,
      weather_gated: weatherGated,
      environmental_context_available: rainContextAvailable,
      corrected_moisture_vwc: correctedVwc,
      confidence_score: confidenceScore,
      manual_review_flag: manualReviewFlag,
      reason_code: reasonCode,
      evaluation_timestamp_utc: new Date(now).toISOString(),
    };
  }
}
