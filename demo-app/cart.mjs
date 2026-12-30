/**
 * Deterministic checkout, coupon, shipping, and tax calculator for Checkmate demo-app
 * (used for both the "Best Save" PR and the optional $1,000 Firedrill Side Track).
 */

export const FREE_SHIPPING_THRESHOLD_CENTS = 5000;
export const STANDARD_SHIPPING_CENTS = 599;
export const TAX_RATE_BPS = 800; // 8.00%

export const CATALOG = Object.freeze([
  { sku: 'GUARD-PRO', name: 'MicroVM Guard License', unitPriceCents: 2900 },
  { sku: 'MCP-KIT', name: 'Agent MCP Starter Kit', unitPriceCents: 1900 },
  { sku: 'AUDIT-BOOK', name: 'Supply Chain Field Guide', unitPriceCents: 1500 }
]);

export const COUPONS = Object.freeze({
  SAVE20: { type: 'percent', value: 20, minSubtotalCents: 0, label: '20% off subtotal' },
  FLAT15: { type: 'fixed', valueCents: 1500, minSubtotalCents: 4000, label: '$15 off orders $40+' },
  FREESHIP: { type: 'freeship', minSubtotalCents: 0, label: 'Free standard shipping' }
});

export function normalizeCouponCode(code) {
  if (!code || typeof code !== 'string') return '';
  return code.trim().toUpperCase();
}

export function formatUsd(cents) {
  const safe = Number.isFinite(cents) ? cents : 0;
  const sign = safe < 0 ? '-' : '';
  return `${sign}$${(Math.abs(safe) / 100).toFixed(2)}`;
}

export function calculateCheckoutTotal({ items = [], couponCode = '' } = {}) {
  if (!Array.isArray(items)) {
    throw new TypeError('items must be an array');
  }

  let subtotalCents = 0;
  let itemCount = 0;

  for (const item of items) {
    if (!item || typeof item !== 'object') {
      throw new TypeError('Each cart item must be an object');
    }
    const qty = Number(item.qty);
    const unitPriceCents = Number(item.unitPriceCents);
    if (!Number.isInteger(qty) || qty < 0 || qty > 99) {
      throw new RangeError(`Invalid quantity for ${item.sku || 'item'}: must be an integer 0..99`);
    }
    if (!Number.isInteger(unitPriceCents) || unitPriceCents < 0) {
      throw new RangeError(`Invalid unitPriceCents for ${item.sku || 'item'}`);
    }
    subtotalCents += unitPriceCents * qty;
    itemCount += qty;
  }

  const normalizedCode = normalizeCouponCode(couponCode);
  let discountCents = 0;
  let freeShippingCoupon = false;
  let couponStatus = 'none';
  let couponMessage = '';

  if (normalizedCode) {
    const coupon = COUPONS[normalizedCode];
    if (!coupon) {
      couponStatus = 'invalid';
      couponMessage = `Unknown coupon code "${normalizedCode}". Try SAVE20, FLAT15, or FREESHIP.`;
    } else if (subtotalCents < coupon.minSubtotalCents) {
      couponStatus = 'ineligible';
      couponMessage = `${normalizedCode} requires a minimum subtotal of ${formatUsd(coupon.minSubtotalCents)}.`;
    } else {
      couponStatus = 'applied';
      couponMessage = `Applied ${normalizedCode}: ${coupon.label}.`;
      if (coupon.type === 'percent') {
        discountCents = Math.min(subtotalCents, Math.round((subtotalCents * coupon.value) / 100));
      } else if (coupon.type === 'fixed') {
        discountCents = Math.min(subtotalCents, coupon.valueCents);
      } else if (coupon.type === 'freeship') {
        freeShippingCoupon = true;
      }
    }
  }

  const discountedSubtotalCents = Math.max(0, subtotalCents - discountCents);
  const qualifiesFreeShipping =
    itemCount === 0 ||
    freeShippingCoupon ||
    discountedSubtotalCents >= FREE_SHIPPING_THRESHOLD_CENTS;
  const shippingCents = qualifiesFreeShipping ? 0 : STANDARD_SHIPPING_CENTS;
  const taxCents = Math.round((discountedSubtotalCents * TAX_RATE_BPS) / 10000);
  const totalCents = discountedSubtotalCents + shippingCents + taxCents;

  return {
    itemCount,
    subtotalCents,
    discountCents,
    discountedSubtotalCents,
    shippingCents,
    taxCents,
    totalCents,
    couponCode: normalizedCode,
    couponStatus,
    couponMessage
  };
}
