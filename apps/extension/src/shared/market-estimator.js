/**
 * Client-side instant market estimator for BusinessLens Chrome Extension.
 * Used on first visit (or when offline) before 2+ historical snapshots unlock Historical Delta.
 * Always clearly labeled as a heuristic estimate — never claims to be actual competitor earnings.
 */
export function computeOpportunityScore({ estMonthlyUnits = 0, observedPrice = null, rating = null, reviewCount = 0 }) {
  let score = 35;
  if (estMonthlyUnits >= 300) score += 30;
  else if (estMonthlyUnits >= 120) score += 24;
  else if (estMonthlyUnits >= 50) score += 18;
  else if (estMonthlyUnits >= 20) score += 11;
  else if (estMonthlyUnits >= 5) score += 5;

  if (typeof observedPrice === 'number') {
    if (observedPrice >= 1500 && observedPrice <= 6000) score += 20;
    else if (observedPrice >= 600 && observedPrice < 1500) score += 14;
    else if (observedPrice > 6000) score += 12;
    else if (observedPrice >= 200) score += 7;
    else score += 3;
  }

  if (typeof rating === 'number') {
    if (rating >= 4.6) score += 15;
    else if (rating >= 4.2) score += 11;
    else if (rating >= 3.8) score += 6;
    else score -= 4;
  }

  if (typeof reviewCount === 'number') {
    if (reviewCount >= 1000) score -= 5;
    else if (reviewCount >= 15 && reviewCount <= 250) score += 5;
  }

  const finalScore = Math.max(10, Math.min(98, Math.round(score)));
  const label = finalScore >= 75 ? 'High Opportunity' : finalScore >= 55 ? 'Moderate' : 'Low / Niche';
  return { score: finalScore, label };
}

export function computeInstantMarketMetrics(snap) {
  if (!snap) return null;
  const price = typeof snap.observedPrice === 'number' && snap.observedPrice > 0 ? snap.observedPrice : null;
  const sold = typeof snap.displayedSoldValue === 'number' && snap.displayedSoldValue > 0 ? snap.displayedSoldValue : null;
  const reviews = typeof snap.reviewCount === 'number' && snap.reviewCount > 0 ? snap.reviewCount : null;
  const rating = typeof snap.rating === 'number' && snap.rating > 0 ? snap.rating : null;

  if (!sold && !reviews) return null;

  const multiplier = price !== null && price < 500 ? 12 : price !== null && price > 3000 ? 8 : 10;
  const lifetimeUnits = sold || Math.round(reviews * multiplier);
  const assumedMonths = lifetimeUnits >= 5000 ? 12 : lifetimeUnits >= 1500 ? 9 : lifetimeUnits >= 300 ? 6 : 4;
  const monthlyUnits = Math.max(1, Math.round(lifetimeUnits / assumedMonths));
  const weeklyUnits = Math.max(1, Math.round((monthlyUnits / 30) * 7));
  const dailyUnits = Math.round((monthlyUnits / 30) * 10) / 10;
  const monthlyRevenue = price !== null ? Math.round(monthlyUnits * price) : null;
  const weeklyRevenue = price !== null ? Math.round(weeklyUnits * price) : null;
  const opp = computeOpportunityScore({ estMonthlyUnits: monthlyUnits, observedPrice: price, rating, reviewCount: reviews || 0 });

  return {
    isProxyEstimate: true,
    method: sold ? 'proxy_sold_velocity' : 'proxy_review_velocity',
    methodLabel: sold ? 'Proxy (Displayed Sold Velocity)' : `Proxy (${reviews} reviews × ${multiplier}x)`,
    lifetimeUnits,
    monthlyUnits,
    weeklyUnits,
    dailyUnits,
    monthlyRevenue,
    weeklyRevenue,
    opportunityScore: opp.score,
    opportunityLabel: opp.label,
    note: sold
      ? `Instant proxy estimate from displayed sold count (${sold}) assuming ~${assumedMonths}-month run rate. Sync again after 6+ hrs for exact historical delta.`
      : `Instant proxy estimate from ${reviews} public reviews × ${multiplier}x Daraz order ratio (~${lifetimeUnits} lifetime est. orders over ~${assumedMonths} mos). Sync again after 6+ hrs for historical delta.`,
  };
}

/**
 * Computes full Market X-Ray summary & grouped seller/location breakdown
 * for a Daraz.pk home, search, category, or storefront page.
 */
export function analyzeCatalogMarket(rawProducts = []) {
  const enriched = rawProducts.map((p) => {
    const est = computeInstantMarketMetrics(p);
    return {
      ...p,
      estMonthlyUnits: est?.monthlyUnits ?? null,
      estWeeklyUnits: est?.weeklyUnits ?? null,
      estDailyUnits: est?.dailyUnits ?? null,
      estMonthlyRevenue: est?.monthlyRevenue ?? null,
      estLifetimeUnits: est?.lifetimeUnits ?? null,
      opportunityScore: est?.opportunityScore ?? null,
      opportunityLabel: est?.opportunityLabel ?? null,
      estMethod: est?.methodLabel ?? 'No public sold/review signal',
    };
  });

  const prices = enriched.map((p) => p.observedPrice).filter((v) => typeof v === 'number' && v > 0);
  const ratings = enriched.map((p) => p.rating).filter((v) => typeof v === 'number' && v > 0);
  const reviews = enriched.map((p) => p.reviewCount).filter((v) => typeof v === 'number' && v >= 0);
  const salesList = enriched.map((p) => p.estMonthlyUnits).filter((v) => typeof v === 'number' && v > 0);
  const revList = enriched.map((p) => p.estMonthlyRevenue).filter((v) => typeof v === 'number' && v > 0);
  const scores = enriched.map((p) => p.opportunityScore).filter((v) => typeof v === 'number' && v > 0);

  const avg = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null);
  const sum = (arr) => arr.reduce((a, b) => a + b, 0);

  const totalMonthlyRevenue = Math.round(sum(revList));
  const totalMonthlySales = Math.round(sum(salesList));
  const avgPrice = avg(prices) !== null ? Math.round(avg(prices)) : null;
  const avgMonthlySales = avg(salesList) !== null ? Math.round(avg(salesList)) : null;
  const avgMonthlyRevenue = avg(revList) !== null ? Math.round(avg(revList)) : null;
  const avgRating = avg(ratings) !== null ? Math.round(avg(ratings) * 10) / 10 : null;
  const avgReviews = avg(reviews) !== null ? Math.round(avg(reviews)) : null;
  const marketOpportunityScore = avg(scores) !== null ? Math.round(avg(scores)) : null;

  // Group by sellerName (or location-based seller label when Daraz search omits store name)
  const sellerMap = new Map();
  for (const p of enriched) {
    const key = p.sellerName || (p.location ? `${p.location} Seller` : 'Daraz Seller');
    if (!sellerMap.has(key)) {
      sellerMap.set(key, {
        sellerName: key,
        sellerUrl: p.sellerUrl || null,
        location: p.location || null,
        listings: 0,
        totalMonthlySales: 0,
        totalMonthlyRevenue: 0,
        totalReviews: 0,
        _prices: [],
        _ratings: [],
      });
    }
    const bucket = sellerMap.get(key);
    bucket.listings += 1;
    if (p.estMonthlyUnits) bucket.totalMonthlySales += p.estMonthlyUnits;
    if (p.estMonthlyRevenue) bucket.totalMonthlyRevenue += p.estMonthlyRevenue;
    if (p.reviewCount) bucket.totalReviews += p.reviewCount;
    if (typeof p.observedPrice === 'number' && p.observedPrice > 0) bucket._prices.push(p.observedPrice);
    if (typeof p.rating === 'number' && p.rating > 0) bucket._ratings.push(p.rating);
  }

  const sellers = [...sellerMap.values()]
    .map((s) => ({
      sellerName: s.sellerName,
      sellerUrl: s.sellerUrl,
      location: s.location,
      listings: s.listings,
      avgPrice: avg(s._prices) !== null ? Math.round(avg(s._prices)) : null,
      avgRating: avg(s._ratings) !== null ? Math.round(avg(s._ratings) * 10) / 10 : null,
      totalReviews: s.totalReviews,
      totalMonthlySales: Math.round(s.totalMonthlySales),
      totalMonthlyRevenue: Math.round(s.totalMonthlyRevenue),
      avgMonthlyRevenue: s.listings ? Math.round(s.totalMonthlyRevenue / s.listings) : 0,
      marketSharePct:
        totalMonthlyRevenue > 0
          ? Math.round((s.totalMonthlyRevenue / totalMonthlyRevenue) * 1000) / 10
          : 0,
    }))
    .sort((a, b) => b.totalMonthlyRevenue - a.totalMonthlyRevenue || b.listings - a.listings);

  return {
    products: enriched,
    sellers,
    summary: {
      totalListings: enriched.length,
      listingsWithEstimates: salesList.length,
      uniqueSellers: sellers.length,
      avgPrice,
      minPrice: prices.length ? Math.round(Math.min(...prices)) : null,
      maxPrice: prices.length ? Math.round(Math.max(...prices)) : null,
      totalMonthlySales,
      avgMonthlySales,
      totalMonthlyRevenue,
      avgMonthlyRevenue,
      avgRating,
      avgReviews,
      marketOpportunityScore,
      marketOpportunityLabel:
        marketOpportunityScore >= 75
          ? 'High Opportunity'
          : marketOpportunityScore >= 55
            ? 'Moderate'
            : 'Competitive / Low',
    },
  };
}
