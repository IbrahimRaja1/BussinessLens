import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAllEstimates,
  calculateInstantProxyEstimate,
  calculatePeriodEstimate,
} from '../src/features/estimation/estimation.engine.js';

const DAY = 86400_000;
const NOW = new Date('2026-12-29T12:00:00.000Z');

test('returns insufficient history when fewer than 2 observations exist', () => {
  const est = calculatePeriodEstimate({
    period: '7d', now: NOW,
    observations: [{ observedAt: new Date(NOW.getTime() - DAY).toISOString(), displayedSoldCount: 500, observedPrice: 1200, isSoldCountRounded: false }],
  });
  assert.equal(est.estimatedUnitsSold, null);
  assert.equal(est.estimatedGrossRevenue, null);
  assert.equal(est.confidenceLevel, 'insufficient');
});

test('calculates exact 7d delta and gross revenue using median observed price', () => {
  const observations = [
    { observedAt: new Date(NOW.getTime() - 7 * DAY).toISOString(), displayedSoldCount: 1000, observedPrice: 1500, isSoldCountRounded: false },
    { observedAt: new Date(NOW.getTime() - 5 * DAY).toISOString(), displayedSoldCount: 1020, observedPrice: 1500, isSoldCountRounded: false },
    { observedAt: new Date(NOW.getTime() - 4 * DAY).toISOString(), displayedSoldCount: 1035, observedPrice: 1600, isSoldCountRounded: false },
    { observedAt: new Date(NOW.getTime() - 2 * DAY).toISOString(), displayedSoldCount: 1055, observedPrice: 1500, isSoldCountRounded: false },
    { observedAt: new Date(NOW.getTime() - 1 * DAY).toISOString(), displayedSoldCount: 1070, observedPrice: 1550, isSoldCountRounded: false },
    { observedAt: NOW.toISOString(), displayedSoldCount: 1080, observedPrice: 1500, isSoldCountRounded: false },
  ];
  const est = calculatePeriodEstimate({ observations, period: '7d', now: NOW });
  assert.equal(est.estimatedUnitsSold, 80);
  assert.equal(est.representativePrice, 1500);
  assert.equal(est.estimatedGrossRevenue, 120000);
  assert.equal(est.confidenceLevel, 'high');
});

test('flags rounded Daraz sold counts and lowers confidence', () => {
  const observations = [
    { observedAt: new Date(NOW.getTime() - 7 * DAY).toISOString(), displayedSoldCount: 1200, observedPrice: 2000, isSoldCountRounded: true },
    { observedAt: NOW.toISOString(), displayedSoldCount: 1300, observedPrice: 2000, isSoldCountRounded: true },
  ];
  const est = calculatePeriodEstimate({ observations, period: '7d', now: NOW });
  assert.equal(est.isRoundedDataUsed, true);
  assert.ok(est.confidenceScore < 75);
  assert.ok(est.dataQualityNotes.some((n) => /rounded/i.test(n)));
});

test('never fabricates gross revenue when price observations are missing', () => {
  const observations = [
    { observedAt: new Date(NOW.getTime() - 7 * DAY).toISOString(), displayedSoldCount: 200, observedPrice: null, isSoldCountRounded: false },
    { observedAt: NOW.toISOString(), displayedSoldCount: 240, observedPrice: null, isSoldCountRounded: false },
  ];
  const est = calculatePeriodEstimate({ observations, period: '7d', now: NOW });
  assert.equal(est.estimatedUnitsSold, 40);
  assert.equal(est.representativePrice, null);
  assert.equal(est.estimatedGrossRevenue, null);
});

test('rejects negative delta anomaly instead of returning negative sales', () => {
  const observations = [
    { observedAt: new Date(NOW.getTime() - 7 * DAY).toISOString(), displayedSoldCount: 500, observedPrice: 900, isSoldCountRounded: false },
    { observedAt: NOW.toISOString(), displayedSoldCount: 420, observedPrice: 900, isSoldCountRounded: false },
  ];
  const est = calculatePeriodEstimate({ observations, period: '7d', now: NOW });
  assert.equal(est.estimatedUnitsSold, null);
  assert.equal(est.estimationMethod, 'negative_delta_anomaly');
});

test('calculates instant proxy estimate from public reviews when no sold count exists', () => {
  const est = calculateInstantProxyEstimate({
    period: '30d',
    now: NOW,
    latestObservation: {
      observedAt: NOW.toISOString(),
      observedPrice: 99,
      displayedSoldCount: null,
      reviewCount: 120,
      rating: 4.6,
    },
  });
  assert.equal(est.isProxyEstimate, true);
  assert.equal(est.estimationMethod, 'proxy_review_velocity');
  assert.ok(est.estimatedUnitsSold > 0);
  assert.ok(est.estimatedGrossRevenue > 0);
  assert.equal(est.confidenceLevel, 'low');
  assert.ok(est.opportunityScore >= 10 && est.opportunityScore <= 98);
});

test('hybrid calculateAllEstimates uses proxy on single snapshot and upgrades to delta with history', () => {
  const single = [{ observedAt: NOW.toISOString(), displayedSoldCount: 600, observedPrice: 1000, reviewCount: 50, rating: 4.5 }];
  const hybrid1 = calculateAllEstimates(single, NOW);
  assert.equal(hybrid1['30d'].isProxyEstimate, true);
  assert.ok(hybrid1['30d'].estimatedUnitsSold > 0);

  const history = [
    { observedAt: new Date(NOW.getTime() - 7 * DAY).toISOString(), displayedSoldCount: 500, observedPrice: 1000, reviewCount: 40, rating: 4.5 },
    { observedAt: NOW.toISOString(), displayedSoldCount: 580, observedPrice: 1000, reviewCount: 50, rating: 4.5 },
  ];
  const hybrid2 = calculateAllEstimates(history, NOW);
  assert.equal(hybrid2['7d'].isProxyEstimate, false);
  assert.equal(hybrid2['7d'].estimatedUnitsSold, 80);
});
