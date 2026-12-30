import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateCheckoutTotal,
  formatUsd,
  normalizeCouponCode,
  STANDARD_SHIPPING_CENTS
} from './cart.mjs';

test('calculates standard checkout with shipping under free-shipping threshold', () => {
  const res = calculateCheckoutTotal({
    items: [{ sku: 'GUARD-PRO', unitPriceCents: 2900, qty: 1 }]
  });
  assert.strictEqual(res.subtotalCents, 2900);
  assert.strictEqual(res.discountCents, 0);
  assert.strictEqual(res.shippingCents, STANDARD_SHIPPING_CENTS);
  assert.strictEqual(res.taxCents, 232);
  assert.strictEqual(res.totalCents, 3731);
});

test('applies SAVE20 coupon accurately and computes tax on discounted subtotal', () => {
  const res = calculateCheckoutTotal({
    items: [{ sku: 'GUARD-PRO', unitPriceCents: 4000, qty: 2 }],
    couponCode: '  save20 '
  });
  assert.strictEqual(res.couponStatus, 'applied');
  assert.strictEqual(res.subtotalCents, 8000);
  assert.strictEqual(res.discountCents, 1600);
  assert.strictEqual(res.shippingCents, 0);
  assert.strictEqual(res.taxCents, 512);
  assert.strictEqual(res.totalCents, 6912);
});

test('enforces FLAT15 minimum subtotal threshold cleanly', () => {
  const under = calculateCheckoutTotal({
    items: [{ sku: 'MCP-KIT', unitPriceCents: 1900, qty: 1 }],
    couponCode: 'FLAT15'
  });
  assert.strictEqual(under.couponStatus, 'ineligible');
  assert.strictEqual(under.discountCents, 0);

  const eligible = calculateCheckoutTotal({
    items: [{ sku: 'MCP-KIT', unitPriceCents: 2000, qty: 2 }],
    couponCode: 'FLAT15'
  });
  assert.strictEqual(eligible.couponStatus, 'applied');
  assert.strictEqual(eligible.discountCents, 1500);
  assert.strictEqual(eligible.discountedSubtotalCents, 2500);
});

test('handles FREESHIP coupon and empty cart without charging shipping', () => {
  const free = calculateCheckoutTotal({
    items: [{ sku: 'AUDIT-BOOK', unitPriceCents: 1500, qty: 1 }],
    couponCode: 'FREESHIP'
  });
  assert.strictEqual(free.shippingCents, 0);
  assert.strictEqual(free.couponStatus, 'applied');

  const empty = calculateCheckoutTotal({ items: [] });
  assert.strictEqual(empty.totalCents, 0);
  assert.strictEqual(empty.shippingCents, 0);
});

test('returns actionable message on invalid coupon and throws on negative qty', () => {
  const badCoupon = calculateCheckoutTotal({
    items: [{ sku: 'AUDIT-BOOK', unitPriceCents: 1500, qty: 1 }],
    couponCode: 'NOPE99'
  });
  assert.strictEqual(badCoupon.couponStatus, 'invalid');
  assert.match(badCoupon.couponMessage, /SAVE20/);

  assert.throws(
    () => calculateCheckoutTotal({ items: [{ sku: 'X', unitPriceCents: 100, qty: -1 }] }),
    RangeError
  );
});

test('normalizes coupon codes and formats USD cents', () => {
  assert.strictEqual(normalizeCouponCode(' flat15 '), 'FLAT15');
  assert.strictEqual(formatUsd(0), '$0.00');
  assert.strictEqual(formatUsd(6912), '$69.12');
});
