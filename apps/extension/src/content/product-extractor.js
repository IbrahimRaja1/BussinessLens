(function initProductExtractor(global) {
  const P = global.BusinessLensParser;

  function readJsonLdProduct() {
    try {
      for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
        const parsed = JSON.parse(s.textContent || 'null');
        for (const item of Array.isArray(parsed) ? parsed : [parsed]) {
          if (item && item['@type'] === 'Product') return item;
        }
      }
    } catch { /* ignore */ }
    return null;
  }

  function findSoldCountText() {
    const direct = P.textFromSelectors(document, [
      '.pdp-mod-review .sold-count',
      '[data-qa-locator="product-sold-count"]',
      '.sold-count',
      '.pdp-review-summary__sold',
      '.item-sold-count',
    ]);
    if (direct && /\d/.test(direct) && /sold/i.test(direct)) return direct;

    // Scan visible leaf elements in the product detail area for common Daraz sold formats:
    // e.g. "438 Sold", "1.2K sold", "100+ Sold", "| 50 sold", "Sold 438", "45 sold recently"
    const soldPattern = /(?:^|[\s|·•,])(\d+(?:\.\d+)?\s*[kKmM]?\s*\+?\s*sold|sold\s+\d+(?:\.\d+)?\s*[kKmM]?\+?)(?:$|[\s|·•,])/i;
    const roots = [
      document.querySelector('.pdp-product-detail, #module_product_review_star_1, #container, main'),
      document.body,
    ].filter(Boolean);

    for (const root of roots) {
      for (const el of root.querySelectorAll('span, div, a, p')) {
        if (el.children.length > 2) continue;
        const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
        if (!t || t.length > 48) continue;
        const match = t.match(soldPattern);
        if (match) return match[1].trim();
      }
    }

    // Check publicly rendered inline product metadata if present (e.g. "soldCount":123 or "sold":"1.2K")
    try {
      for (const script of document.querySelectorAll('script:not([src])')) {
        const text = script.textContent || '';
        if (text.length > 500_000 || !/sold/i.test(text)) continue;
        const m = text.match(/"(?:soldCount|sold_count|itemSoldCount|orderCount)"\s*:\s*"?(\d+(?:\.\d+)?[kKmM]?\+?)"?/i);
        if (m && m[1]) return `${m[1]} sold`;
      }
    } catch { /* ignore */ }

    return null;
  }

  function findReviewCount(ld) {
    const elText = P.textFromSelectors(document, [
      '.pdp-review-summary__link',
      '[data-qa-locator="review-count"]',
      '.count',
    ]);
    if (elText) {
      const m = elText.replace(/,/g, '').match(/(\d+)\s*(?:rating|review)/i);
      if (m) return Number(m[1]);
      const n = P.parseFirstNumber(elText);
      if (n !== null) return Math.round(n);
    }
    if (ld?.aggregateRating?.reviewCount) {
      const n = Number(ld.aggregateRating.reviewCount);
      if (Number.isFinite(n)) return Math.round(n);
    }
    return null;
  }

  global.BusinessLensExtractProduct = function extractProduct() {
    const url = window.location.href;
    const ld = readJsonLdProduct();
    const title =
      P.textFromSelectors(document, [
        'h1.pdp-mod-product-badge-title',
        '.pdp-mod-product-badge-title',
        'h1',
      ]) ||
      ld?.name ||
      document.title?.replace(/\s*\|\s*Daraz.*$/i, '').trim() ||
      null;
    const priceText =
      P.textFromSelectors(document, [
        '.pdp-price_type_normal',
        '.pdp-product-price .pdp-price',
        '[data-qa-locator="product-price"]',
      ]) || (ld?.offers?.price ? String(ld.offers.price) : null);
    const sellerLinkEl = document.querySelector(
      '.seller-name__detail a, .seller-name__detail-name, a[href*="/shop/"]',
    );
    const sellerName =
      sellerLinkEl?.textContent?.trim() ||
      P.textFromSelectors(document, ['.seller-name__detail', '[data-qa-locator="seller-name"]']) ||
      null;
    const sellerUrl = sellerLinkEl?.href || null;
    const soldText = findSoldCountText();
    const parsedSold = P.parseSoldCount(soldText);
    const ratingText =
      P.textFromSelectors(document, ['.score-average']) ||
      (ld?.aggregateRating?.ratingValue ? String(ld.aggregateRating.ratingValue) : null);
    const availability =
      P.textFromSelectors(document, ['.quantity-content-default', '.stock-status']) ||
      (ld?.offers?.availability ? String(ld.offers.availability).split('/').pop() : null);

    const rawRating = P.parseFirstNumber(ratingText);
    const rating = rawRating !== null && rawRating >= 0 && rawRating <= 5 ? rawRating : null;
    const validSellerUrl = sellerUrl && /^https?:\/\//i.test(sellerUrl) ? sellerUrl : null;

    return {
      pageType: 'product',
      darazProductId: P.extractProductId(url),
      variantIdentifier: P.extractVariantId(url),
      productUrl: url,
      title: title ? title.slice(0, 290) : null,
      observedPrice: P.parsePrice(priceText),
      displayedSoldCount: parsedSold.raw || parsedSold.value,
      displayedSoldValue: parsedSold.value,
      rating,
      reviewCount: findReviewCount(ld),
      availability: availability ? availability.slice(0, 60) : null,
      sellerName: sellerName ? sellerName.slice(0, 115) : null,
      sellerUrl: validSellerUrl,
      darazSellerId: validSellerUrl ? (P.extractSellerSlug(validSellerUrl) || '').slice(0, 75) || null : null,
      capturedAt: new Date().toISOString(),
    };
  };
})(window);
