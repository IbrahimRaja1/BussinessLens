(function initDetector() {
  const P = window.BusinessLensParser;
  let lastUrl = window.location.href;

  function captureCurrentPage() {
    const pageType = P.classifyDarazUrl(window.location.href);
    if (pageType === 'product' && typeof window.BusinessLensExtractProduct === 'function') {
      return window.BusinessLensExtractProduct();
    }
    if (pageType === 'seller' && typeof window.BusinessLensExtractSeller === 'function') {
      const seller = window.BusinessLensExtractSeller();
      if (typeof window.BusinessLensExtractCatalog === 'function') {
        const cat = window.BusinessLensExtractCatalog();
        if (cat.products?.length > (seller.products?.length || 0)) {
          seller.products = cat.products.map((p) => ({
            ...p,
            sellerName: p.sellerName && p.sellerName !== 'Daraz Seller' ? p.sellerName : seller.sellerName,
            darazSellerId: seller.darazSellerId,
            sellerUrl: seller.sellerUrl,
          }));
          seller.observedProductCount = seller.products.length;
        }
      }
      return seller;
    }
    if (pageType === 'catalog' && typeof window.BusinessLensExtractCatalog === 'function') {
      return window.BusinessLensExtractCatalog();
    }
    return { pageType: 'unsupported', url: window.location.href };
  }

  function notifyBackground() {
    try {
      chrome.runtime.sendMessage({ type: 'PAGE_DETECTED', payload: captureCurrentPage() }).catch(() => {});
    } catch { /* ignore */ }
  }

  setTimeout(notifyBackground, 700);

  const observer = new MutationObserver(() => {
    if (window.location.href !== lastUrl) {
      lastUrl = window.location.href;
      setTimeout(notifyBackground, 900);
    }
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === 'EXTRACT_CURRENT_PAGE') {
      sendResponse({ ok: true, payload: captureCurrentPage() });
      return true;
    }
    return false;
  });
})();
