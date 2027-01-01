/**
 * Resilient, read-only Market X-Ray extractor for Daraz.pk multi-product pages
 * (home page, search results, category pages, flash sales, and seller storefronts).
 * Works purely on publicly visible DOM elements & JSON-LD — never mutates the page or bypasses protections.
 */
(function initCatalogExtractor(global) {
  const P = global.BusinessLensParser;

  const CITY_LOCATION_RE = /^(?:Lahore|Karachi|Islamabad|Rawalpindi|Faisalabad|Multan|Peshawar|Quetta|Sialkot|Gujranwala|Hyderabad|Pakistan|China|Overseas|Free Delivery|Mall)$/i;

  function findProductCardContainer(linkEl) {
    let cur = linkEl;
    for (let i = 0; i < 6 && cur && cur.parentElement; i++) {
      const parent = cur.parentElement;
      const productLinksInParent = parent.querySelectorAll('a[href*="/products/"]').length;
      const textLen = (cur.textContent || '').trim().length;
      // Stop right before moving up into the grid wrapper that contains multiple distinct cards
      if (parent.querySelectorAll('[data-qa-locator="product-item"]').length > 1) return cur;
      if (cur.getAttribute?.('data-qa-locator') === 'product-item') return cur;
      if (textLen >= 18 && productLinksInParent >= 3) return cur;
      cur = parent;
    }
    return linkEl.closest('[data-qa-locator="product-item"]') || linkEl.parentElement || linkEl;
  }

  function extractCardData(card, fallbackLink) {
    const link = card.querySelector('a[href*="/products/"]') || fallbackLink;
    if (!link?.href) return null;
    const rawUrl = link.href;
    const darazProductId = P.extractProductId(rawUrl);
    if (!darazProductId) return null;

    const img = card.querySelector('img');
    const titleEl = card.querySelector(
      '[data-qa-locator="product-title"], .RfADt a, .title--wFj93 a, .card-jfy-title, .card-fs-content-body-unit-title',
    );
    const title = (
      titleEl?.textContent?.trim() ||
      link.getAttribute('title')?.trim() ||
      img?.getAttribute('alt')?.trim() ||
      link.textContent?.trim() ||
      ''
    ).replace(/\s+/g, ' ');

    if (!title || title.length < 3) return null;

    const fullText = (card.innerText || card.textContent || '').replace(/\s+/g, ' ').trim();

    // Price extraction (handles "Rs. 1,499", "Rs.99", "PKR 2,350")
    const priceEl = card.querySelector(
      '[data-qa-locator="product-price"], .ooOxS, .currency--GVKjl, .price-second, .hp-mod-price-first-line .price',
    );
    let observedPrice = priceEl ? P.parsePrice(priceEl.textContent) : null;
    if (observedPrice === null) {
      const priceMatch = fullText.match(/(?:Rs\.?|PKR)\s*([\d,]+(?:\.\d{1,2})?)/i);
      if (priceMatch) observedPrice = P.parsePrice(priceMatch[1]);
    }

    // Displayed sold count (handles "1.2K sold", "438 Sold", "100+ sold", "Sold 45")
    const soldMatch = fullText.match(
      /(?:^|[\s|·•,(])(\d+(?:\.\d+)?\s*[kKmM]?\s*\+?\s*sold|sold\s+\d+(?:\.\d+)?\s*[kKmM]?\+?)(?:$|[\s|·•,)])/i,
    );
    const parsedSold = soldMatch ? P.parseSoldCount(soldMatch[1]) : { value: null, raw: null };

    // Review / rating count (Daraz cards show e.g. "(124)" right next to stars!)
    let reviewCount = null;
    const revMatch = fullText.match(/\((\d[\d,]*)\)/);
    if (revMatch) {
      reviewCount = Number(revMatch[1].replace(/,/g, ''));
    } else {
      const revWordMatch = fullText.match(/(\d[\d,]*)\s*(?:reviews?|ratings?)/i);
      if (revWordMatch) reviewCount = Number(revWordMatch[1].replace(/,/g, ''));
    }

    // Rating (if rendered explicitly like "4.7/5" or aria-label)
    let rating = null;
    const ratingMatch = fullText.match(/\b([1-5]\.\d)\s*(?:\/\s*5|★|star)?/i);
    if (ratingMatch) {
      const r = Number(ratingMatch[1]);
      if (r >= 1 && r <= 5) rating = r;
    } else {
      const starCount = card.querySelectorAll('.ic-dynamic-star, .star-fill, [class*="star--"]').length;
      if (starCount >= 3 && starCount <= 5) rating = starCount;
    }

    // Seller or Location (on search cards Daraz shows seller link OR ship-from city like Lahore/Karachi/China)
    const sellerLink = card.querySelector('a[href*="/shop/"]');
    let sellerName = sellerLink?.textContent?.trim() || null;
    const sellerUrl = sellerLink?.href || null;

    let location = null;
    for (const span of card.querySelectorAll('span, div')) {
      if (span.children.length > 0) continue;
      const t = (span.textContent || '').trim();
      if (t && CITY_LOCATION_RE.test(t) && !/free delivery/i.test(t)) {
        location = t;
        break;
      }
    }

    // Fall back to visible seller/location badge when Daraz hides seller name on search cards
    if (!sellerName) {
      sellerName = location ? `${location} Seller` : 'Daraz Seller';
    }

    return {
      darazProductId,
      productUrl: rawUrl.split('#')[0],
      title: title.slice(0, 220),
      observedPrice,
      displayedSoldCount: parsedSold.raw || parsedSold.value,
      displayedSoldValue: parsedSold.value,
      rating,
      reviewCount: Number.isFinite(reviewCount) ? reviewCount : null,
      sellerName,
      sellerUrl,
      darazSellerId: sellerUrl ? P.extractSellerSlug(sellerUrl) : null,
      location,
      isSponsored: /sponsored|ad\b/i.test(fullText.slice(0, 40)),
      imageUrl: img?.src || img?.getAttribute('data-src') || null,
    };
  }

  function extractFromJsonLdItemList() {
    const items = [];
    try {
      for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
        const parsed = JSON.parse(s.textContent || 'null');
        const list = Array.isArray(parsed) ? parsed : [parsed];
        for (const obj of list) {
          if (obj?.['@type'] === 'ItemList' && Array.isArray(obj.itemListElement)) {
            for (const el of obj.itemListElement) {
              const p = el.item || el;
              const url = p.url || el.url;
              if (!url || !/\/products\//i.test(url)) continue;
              const id = P.extractProductId(url);
              if (!id) continue;
              items.push({
                darazProductId: id,
                productUrl: url,
                title: p.name || 'Daraz Product',
                observedPrice: p.offers?.price ? P.parsePrice(p.offers.price) : null,
                displayedSoldCount: null,
                displayedSoldValue: null,
                rating: p.aggregateRating?.ratingValue ? Number(p.aggregateRating.ratingValue) : null,
                reviewCount: p.aggregateRating?.reviewCount ? Number(p.aggregateRating.reviewCount) : null,
                sellerName: p.offers?.seller?.name || 'Daraz Seller',
                sellerUrl: null,
                darazSellerId: null,
                location: null,
                isSponsored: false,
                imageUrl: Array.isArray(p.image) ? p.image[0] : p.image || null,
              });
            }
          }
        }
      }
    } catch { /* ignore */ }
    return items;
  }

  global.BusinessLensExtractCatalog = function extractCatalog({ maxItems = 80 } = {}) {
    const seen = new Set();
    const products = [];

    // 1. Prefer explicit Daraz product-item cards first
    const explicitCards = Array.from(
      document.querySelectorAll('[data-qa-locator="product-item"], .gridItem--Yd0sa, .card-jfy-item, .card-fs-content-body-unit'),
    );

    for (const card of explicitCards) {
      if (products.length >= maxItems) break;
      const item = extractCardData(card, card.querySelector('a[href*="/products/"]'));
      if (item && !seen.has(item.darazProductId)) {
        seen.add(item.darazProductId);
        products.push(item);
      }
    }

    // 2. Fallback: walk all visible /products/ anchor cards (catches home page, flash sales, dynamic class updates)
    if (products.length < 4) {
      const links = Array.from(document.querySelectorAll('a[href*="/products/"]'));
      for (const link of links) {
        if (products.length >= maxItems) break;
        const id = P.extractProductId(link.href);
        if (!id || seen.has(id)) continue;
        const card = findProductCardContainer(link);
        const item = extractCardData(card, link);
        if (item && !seen.has(item.darazProductId)) {
          seen.add(item.darazProductId);
          products.push(item);
        }
      }
    }

    // 3. Fallback: public JSON-LD ItemList
    if (products.length === 0) {
      for (const item of extractFromJsonLdItemList()) {
        if (products.length >= maxItems) break;
        if (!seen.has(item.darazProductId)) {
          seen.add(item.darazProductId);
          products.push(item);
        }
      }
    }

    const u = new URL(window.location.href);
    const searchQuery = u.searchParams.get('q') || null;
    const pageTitle = searchQuery
      ? `Search: "${searchQuery}"`
      : document.title?.replace(/\s*\|\s*Daraz.*$/i, '').trim() || 'Daraz.pk Catalog';

    return {
      pageType: 'catalog',
      url: window.location.href,
      pageTitle,
      searchQuery,
      productCount: products.length,
      products,
      capturedAt: new Date().toISOString(),
    };
  };
})(window);
