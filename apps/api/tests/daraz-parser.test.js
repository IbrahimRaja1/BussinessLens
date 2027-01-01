import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyDarazPage, extractDarazProductId, extractDarazSellerSlug, extractDarazVariantId, isDarazUrl, parseDisplayedSoldCount, parsePkrPrice } from '@businesslens/shared';

test('classifies Daraz.pk product and seller URLs accurately', () => {
  assert.equal(isDarazUrl('https://www.daraz.pk/products/earbuds-i501928371-s234981101.html'), true);
  assert.equal(isDarazUrl('https://example.com/products/earbuds-i501928371.html'), false);
  assert.equal(classifyDarazPage('https://www.daraz.pk/products/earbuds-i501928371-s234981101.html'), 'product');
  assert.equal(classifyDarazPage('https://www.daraz.pk/shop/gadget-zone-pk/'), 'seller');
  assert.equal(classifyDarazPage('https://www.daraz.pk/cart/'), 'unsupported');
});

test('extracts product, variant, and seller IDs', () => {
  const url = 'https://www.daraz.pk/products/m10-pro-i501928371-s234981101.html?spm=a2a0e';
  assert.equal(extractDarazProductId(url), '501928371');
  assert.equal(extractDarazVariantId(url), '234981101');
  assert.equal(extractDarazSellerSlug('https://www.daraz.pk/shop/gadget-zone-pk/'), 'gadget-zone-pk');
});

test('parses PKR prices and sold counts without fabricating zeros', () => {
  assert.equal(parsePkrPrice('Rs. 1,499'), 1499);
  assert.equal(parsePkrPrice('PKR 2,500.50'), 2500.5);
  assert.equal(parsePkrPrice(''), null);
  assert.equal(parsePkrPrice('Unavailable'), null);
  assert.deepEqual(parseDisplayedSoldCount('438 Sold'), { value: 438, isRounded: false, rawText: '438 Sold' });
  assert.deepEqual(parseDisplayedSoldCount('1.2K sold'), { value: 1200, isRounded: true, rawText: '1.2K sold' });
  assert.equal(parseDisplayedSoldCount(null).value, null);
});
