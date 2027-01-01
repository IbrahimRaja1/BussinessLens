(function initSellerExtractor(global) {
  const P = global.BusinessLensParser;
  global.BusinessLensExtractSeller = function extractSeller() {
    const url = window.location.href;
    const slug = P.extractSellerSlug(url);
    const sellerName = P.textFromSelectors(document, ['.seller-name', '[data-qa-locator="shop-name"]', 'h1']) || slug || null;
    const cardEls = Array.from(document.querySelectorAll('[data-qa-locator="product-item"], .gridItem--Yd0sa')).slice(0, 20);
    const products = cardEls.map((card) => {
      const link = card.querySelector('a[href*="/products/"]');
      if (!link) return null;
      const productUrl = link.href;
      const title = link.title || card.querySelector('img')?.alt || link.textContent?.trim();
      if (!title || title.length < 2) return null;
      const priceEl = card.querySelector('.currency--GVKjl, [data-qa-locator="product-price"]');
      const soldEl = Array.from(card.querySelectorAll('span')).find((s) => /sold/i.test(s.textContent || ''));
      return {
        darazProductId: P.extractProductId(productUrl),
        productUrl,
        title: title.slice(0, 250),
        observedPrice: priceEl ? P.parsePrice(priceEl.textContent) : null,
        displayedSoldCount: soldEl ? soldEl.textContent.trim() : null,
      };
    }).filter(Boolean);
    return { pageType: 'seller', darazSellerId: slug, sellerName, sellerUrl: url, observedProductCount: products.length > 0 ? products.length : null, rating: null, products, capturedAt: new Date().toISOString() };
  };
})(window);
