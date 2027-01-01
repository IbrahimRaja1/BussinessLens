import { CONFIDENCE_LEVELS, ESTIMATE_PERIODS } from '@businesslens/shared';

const DAY_MS = 86400_000;

function median(nums) {
  if (!nums.length) return null;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

/**
 * Computes a transparent Opportunity Score (0–100) from public listing signals.
 */
export function calculateOpportunityScore({
  estMonthlyUnits = 0,
  observedPrice = null,
  rating = null,
  reviewCount = 0,
}) {
  let score = 35;

  // Demand signal (0–30 pts)
  if (estMonthlyUnits >= 300) score += 30;
  else if (estMonthlyUnits >= 120) score += 24;
  else if (estMonthlyUnits >= 50) score += 18;
  else if (estMonthlyUnits >= 20) score += 11;
  else if (estMonthlyUnits >= 5) score += 5;

  // Price / margin room signal (0–20 pts)
  if (typeof observedPrice === 'number') {
    if (observedPrice >= 1500 && observedPrice <= 6000) score += 20;
    else if (observedPrice >= 600 && observedPrice < 1500) score += 14;
    else if (observedPrice > 6000) score += 12;
    else if (observedPrice >= 200) score += 7;
    else score += 3;
  }

  // Quality & satisfaction signal (0–15 pts)
  if (typeof rating === 'number') {
    if (rating >= 4.6) score += 15;
    else if (rating >= 4.2) score += 11;
    else if (rating >= 3.8) score += 6;
    else score -= 4;
  }

  // Competition saturation tweak (-5 to +5 pts)
  if (typeof reviewCount === 'number') {
    if (reviewCount >= 1000) score -= 5;
    else if (reviewCount >= 15 && reviewCount <= 250) score += 5;
  }

  const finalScore = Math.max(10, Math.min(98, Math.round(score)));
  const label =
    finalScore >= 75 ? 'High Opportunity' : finalScore >= 55 ? 'Moderate' : 'Low / Niche';
  return { score: finalScore, label };
}

/**
 * Instant Proxy Estimator (used on first visit before 2+ historical snapshots exist).
 * Uses only publicly visible signals: displayedSoldCount, reviewCount, observedPrice, rating.
 * Always clearly marked as a heuristic proxy estimate (low confidence).
 */
export function calculateInstantProxyEstimate({
  latestObservation = null,
  period = ESTIMATE_PERIODS.THIRTY_DAYS,
  now = new Date(),
}) {
  if (!latestObservation) return null;
  const nowMs = now instanceof Date ? now.getTime() : Date.parse(now);
  const price =
    typeof latestObservation.observedPrice === 'number' && latestObservation.observedPrice > 0
      ? latestObservation.observedPrice
      : null;
  const sold =
    typeof latestObservation.displayedSoldCount === 'number' && latestObservation.displayedSoldCount >= 0
      ? latestObservation.displayedSoldCount
      : null;
  const reviews =
    typeof latestObservation.reviewCount === 'number' && latestObservation.reviewCount >= 0
      ? latestObservation.reviewCount
      : null;
  const rating =
    typeof latestObservation.rating === 'number' && latestObservation.rating >= 0
      ? latestObservation.rating
      : null;

  if ((sold === null || sold === 0) && (reviews === null || reviews === 0)) {
    return null;
  }

  // Conservative Daraz Pakistan review-to-order multiplier by price tier
  const reviewMultiplier = price !== null && price < 500 ? 12 : price !== null && price > 3000 ? 8 : 10;

  let estimatedLifetimeUnits = null;
  let method = 'proxy_review_velocity';
  let note = '';

  if (sold !== null && sold > 0) {
    estimatedLifetimeUnits = sold;
    method = 'proxy_sold_velocity';
    note = `Instant proxy estimate modeled from public displayed sold count (${sold}) assuming ~6-month average listing velocity. Sync again after 6+ hours to unlock exact historical delta tracking.`;
  } else {
    estimatedLifetimeUnits = Math.round(reviews * reviewMultiplier);
    method = 'proxy_review_velocity';
    note = `Instant proxy estimate modeled from ${reviews} public reviews × ${reviewMultiplier}x typical Daraz review-to-order ratio (~${estimatedLifetimeUnits} est. lifetime orders). Sync again after 6+ hours to upgrade to historical delta tracking.`;
  }

  // Assume ~6-month active window for conservative monthly run-rate (higher for very mature listings)
  const assumedMonths =
    estimatedLifetimeUnits >= 5000 ? 12 : estimatedLifetimeUnits >= 1500 ? 9 : estimatedLifetimeUnits >= 300 ? 6 : 4;
  const estMonthlyUnits = Math.max(1, Math.round(estimatedLifetimeUnits / assumedMonths));
  const estUnitsForPeriod =
    period === ESTIMATE_PERIODS.SEVEN_DAYS
      ? Math.max(1, Math.round((estMonthlyUnits / 30) * 7))
      : estMonthlyUnits;

  const estimatedGrossRevenue = price !== null ? round2(estUnitsForPeriod * price) : null;
  const opp = calculateOpportunityScore({
    estMonthlyUnits,
    observedPrice: price,
    rating,
    reviewCount: reviews || 0,
  });

  return {
    period,
    estimatedUnitsSold: estUnitsForPeriod,
    estimatedGrossRevenue,
    estimatedDailyUnits: round2(estMonthlyUnits / 30),
    estimatedLifetimeUnits,
    representativePrice: price,
    opportunityScore: opp.score,
    opportunityLabel: opp.label,
    estimationMethod: method,
    isProxyEstimate: true,
    confidenceLevel: CONFIDENCE_LEVELS.LOW,
    confidenceScore: sold !== null && sold > 0 ? 38 : 28,
    isRoundedDataUsed: Boolean(latestObservation.isSoldCountRounded),
    dataQualityNotes: [
      note,
      'Heuristic estimate only — not actual competitor orders, earnings, or profit.',
    ],
    observationStart: latestObservation.observedAt || new Date(nowMs).toISOString(),
    observationEnd: latestObservation.observedAt || new Date(nowMs).toISOString(),
    observationCount: 1,
    calculatedAt: new Date(nowMs).toISOString(),
  };
}

/**
 * Strict Historical-Delta Estimation Engine (SRS FR-11, FR-12, FR-14).
 */
export function calculatePeriodEstimate({
  observations = [],
  period = ESTIMATE_PERIODS.SEVEN_DAYS,
  now = new Date(),
}) {
  const periodDays = period === ESTIMATE_PERIODS.THIRTY_DAYS ? 30 : 7;
  const nowMs = now instanceof Date ? now.getTime() : Date.parse(now);
  const windowStartMs = nowMs - periodDays * DAY_MS;

  const validTime = observations
    .map((o) => ({ ...o, _ts: Date.parse(o.observedAt) }))
    .filter((o) => Number.isFinite(o._ts))
    .sort((a, b) => a._ts - b._ts);

  const withSold = validTime.filter(
    (o) => typeof o.displayedSoldCount === 'number' && Number.isFinite(o.displayedSoldCount),
  );

  const notes = [];

  if (withSold.length < 2) {
    return {
      period,
      estimatedUnitsSold: null,
      estimatedGrossRevenue: null,
      representativePrice: computeRepresentativePrice(validTime, windowStartMs, nowMs),
      estimationMethod: 'insufficient_history',
      confidenceLevel: CONFIDENCE_LEVELS.INSUFFICIENT,
      confidenceScore: 0,
      isRoundedDataUsed: withSold.some((o) => o.isSoldCountRounded),
      dataQualityNotes: [
        withSold.length === 0
          ? 'No numeric displayed sold-count observations recorded yet.'
          : 'Only 1 sold-count observation exists. At least 2 snapshots over time are required to estimate period sales.',
      ],
      observationStart: withSold[0]?.observedAt || validTime[0]?.observedAt || null,
      observationEnd:
        withSold[withSold.length - 1]?.observedAt ||
        validTime[validTime.length - 1]?.observedAt ||
        null,
      observationCount: withSold.length,
      calculatedAt: new Date(nowMs).toISOString(),
    };
  }

  const inWindow = withSold.filter((o) => o._ts >= windowStartMs && o._ts <= nowMs + DAY_MS);
  const priorBaseline = [...withSold].reverse().find((o) => o._ts < windowStartMs) || null;

  let sample = inWindow;
  if (sample.length < 2 && priorBaseline && inWindow.length === 1) {
    sample = [priorBaseline, inWindow[0]];
    notes.push('Window baseline borrowed from the nearest prior observation.');
  }

  if (sample.length < 2) {
    return {
      period,
      estimatedUnitsSold: null,
      estimatedGrossRevenue: null,
      representativePrice: computeRepresentativePrice(validTime, windowStartMs, nowMs),
      estimationMethod: 'insufficient_window_coverage',
      confidenceLevel: CONFIDENCE_LEVELS.INSUFFICIENT,
      confidenceScore: 10,
      isRoundedDataUsed: withSold.some((o) => o.isSoldCountRounded),
      dataQualityNotes: [
        `Not enough observations within the ${periodDays}-day window to calculate a reliable delta.`,
      ],
      observationStart: withSold[0].observedAt,
      observationEnd: withSold[withSold.length - 1].observedAt,
      observationCount: sample.length,
      calculatedAt: new Date(nowMs).toISOString(),
    };
  }

  const first = sample[0];
  const last = sample[sample.length - 1];
  const elapsedDays = (last._ts - first._ts) / DAY_MS;

  if (elapsedDays < 0.25) {
    return {
      period,
      estimatedUnitsSold: null,
      estimatedGrossRevenue: null,
      representativePrice: computeRepresentativePrice(sample, first._ts, last._ts),
      estimationMethod: 'interval_too_short',
      confidenceLevel: CONFIDENCE_LEVELS.INSUFFICIENT,
      confidenceScore: 15,
      isRoundedDataUsed: sample.some((o) => o.isSoldCountRounded),
      dataQualityNotes: [
        'Observations are less than 6 hours apart; wait for a later snapshot before estimating period sales.',
      ],
      observationStart: first.observedAt,
      observationEnd: last.observedAt,
      observationCount: sample.length,
      calculatedAt: new Date(nowMs).toISOString(),
    };
  }

  const rawDelta = last.displayedSoldCount - first.displayedSoldCount;
  if (rawDelta < 0) {
    return {
      period,
      estimatedUnitsSold: null,
      estimatedGrossRevenue: null,
      representativePrice: computeRepresentativePrice(sample, first._ts, last._ts),
      estimationMethod: 'negative_delta_anomaly',
      confidenceLevel: CONFIDENCE_LEVELS.INSUFFICIENT,
      confidenceScore: 5,
      isRoundedDataUsed: sample.some((o) => o.isSoldCountRounded),
      dataQualityNotes: [
        `Displayed sold count decreased (${first.displayedSoldCount} -> ${last.displayedSoldCount}), possibly due to listing reset, rolling window, or variant change.`,
      ],
      observationStart: first.observedAt,
      observationEnd: last.observedAt,
      observationCount: sample.length,
      calculatedAt: new Date(nowMs).toISOString(),
    };
  }

  const coverageRatio = Math.min(1, elapsedDays / periodDays);
  let method = 'sold_count_delta_direct';
  let estimatedUnitsSold = Math.round(rawDelta);

  if (elapsedDays >= periodDays * 0.85) {
    method = 'sold_count_delta_direct';
    estimatedUnitsSold = Math.round(rawDelta);
  } else if (elapsedDays >= periodDays * 0.4) {
    method = 'sold_count_delta_scaled';
    estimatedUnitsSold = Math.round((rawDelta / elapsedDays) * periodDays);
    notes.push(`Scaled proportionally from ${round2(elapsedDays)} observed days to a ${periodDays}-day period.`);
  } else {
    method = 'sold_count_delta_partial';
    estimatedUnitsSold = Math.round(rawDelta);
    notes.push(`Only ${round2(elapsedDays)} days of ${periodDays}-day coverage available; showing observed delta without scaling.`);
  }

  const isRoundedDataUsed = Boolean(first.isSoldCountRounded || last.isSoldCountRounded);
  if (isRoundedDataUsed) {
    notes.push('Daraz displays a rounded sold count (e.g., 1.2K); actual unit movement may differ by ±50 to ±500 units.');
  }

  let maxGapDays = 0;
  for (let i = 1; i < sample.length; i++) {
    const gap = (sample[i]._ts - sample[i - 1]._ts) / DAY_MS;
    if (gap > maxGapDays) maxGapDays = gap;
  }
  if (maxGapDays > Math.max(4, periodDays * 0.35)) {
    notes.push(`Observation gap of ${round2(maxGapDays)} days detected in this interval.`);
  }

  const representativePrice = computeRepresentativePrice(validTime, first._ts, last._ts);
  let estimatedGrossRevenue = null;
  if (representativePrice !== null) {
    estimatedGrossRevenue = round2(estimatedUnitsSold * representativePrice);
  } else {
    notes.push('Price observation missing in interval; gross revenue cannot be estimated.');
  }

  let score = 40;
  if (coverageRatio >= 0.85) score += 25;
  else if (coverageRatio >= 0.5) score += 12;
  if (sample.length >= 6) score += 20;
  else if (sample.length >= 3) score += 10;
  if (representativePrice !== null) score += 10;
  if (maxGapDays <= 3) score += 5;
  if (isRoundedDataUsed) score -= 25;
  if (maxGapDays > periodDays * 0.5) score -= 15;
  if (rawDelta === 0 && isRoundedDataUsed) {
    score -= 10;
    notes.push('Zero delta on a rounded sold count may simply mean sales stayed inside the same rounding bucket.');
  }
  score = Math.max(10, Math.min(95, Math.round(score)));

  let confidenceLevel = CONFIDENCE_LEVELS.LOW;
  if (score >= 75) confidenceLevel = CONFIDENCE_LEVELS.HIGH;
  else if (score >= 50) confidenceLevel = CONFIDENCE_LEVELS.MEDIUM;

  const estMonthly = period === ESTIMATE_PERIODS.THIRTY_DAYS ? estimatedUnitsSold : Math.round((estimatedUnitsSold / 7) * 30);
  const opp = calculateOpportunityScore({
    estMonthlyUnits: estMonthly,
    observedPrice: representativePrice,
    rating: last.rating,
    reviewCount: last.reviewCount || 0,
  });

  return {
    period,
    estimatedUnitsSold,
    estimatedGrossRevenue,
    estimatedDailyUnits: round2(estimatedUnitsSold / periodDays),
    representativePrice,
    opportunityScore: opp.score,
    opportunityLabel: opp.label,
    estimationMethod: method,
    isProxyEstimate: false,
    confidenceLevel,
    confidenceScore: score,
    isRoundedDataUsed,
    dataQualityNotes: notes,
    observationStart: first.observedAt,
    observationEnd: last.observedAt,
    observationCount: sample.length,
    calculatedAt: new Date(nowMs).toISOString(),
  };
}

function computeRepresentativePrice(observations, startMs, endMs) {
  const prices = observations
    .filter(
      (o) =>
        o._ts >= startMs &&
        o._ts <= endMs &&
        typeof o.observedPrice === 'number' &&
        Number.isFinite(o.observedPrice) &&
        o.observedPrice > 0,
    )
    .map((o) => o.observedPrice);
  const med = median(prices);
  return med === null ? null : round2(med);
}

/**
 * Hybrid Market Estimator:
 * Uses Historical Delta whenever 2+ snapshots over time exist,
 * and falls back to clearly-labeled Instant Proxy Estimate (from reviews / sold count) on first visit.
 */
export function calculateAllEstimates(observations = [], now = new Date()) {
  const sorted = [...observations].sort((a, b) => Date.parse(a.observedAt) - Date.parse(b.observedAt));
  const latest = sorted[sorted.length - 1] || null;

  const result = {};
  for (const period of [ESTIMATE_PERIODS.SEVEN_DAYS, ESTIMATE_PERIODS.THIRTY_DAYS]) {
    const deltaEst = calculatePeriodEstimate({ observations, period, now });
    if (
      deltaEst.estimatedUnitsSold === null &&
      deltaEst.estimationMethod !== 'negative_delta_anomaly'
    ) {
      const proxy = calculateInstantProxyEstimate({ latestObservation: latest, period, now });
      result[period] = proxy || deltaEst;
    } else {
      result[period] = deltaEst;
    }
  }
  return result;
}
