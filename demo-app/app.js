import { CATALOG, calculateCheckoutTotal, formatUsd } from './cart.mjs';

const quantities = new Map(CATALOG.map((item, idx) => [item.sku, idx === 0 ? 1 : 0]));
let activeCoupon = '';

const catalogEl = document.getElementById('catalog-list');
const couponInput = document.getElementById('coupon-input');
const applyBtn = document.getElementById('apply-coupon');
const couponFeedback = document.getElementById('coupon-feedback');
const checkoutBtn = document.getElementById('checkout-btn');
const orderStatus = document.getElementById('order-status');

function renderCatalog() {
  catalogEl.textContent = '';
  for (const item of CATALOG) {
    const row = document.createElement('div');
    row.className = 'item-row';

    const meta = document.createElement('div');
    meta.className = 'item-meta';
    const title = document.createElement('strong');
    title.textContent = item.name;
    const price = document.createElement('span');
    price.textContent = `${formatUsd(item.unitPriceCents)} · SKU ${item.sku}`;
    meta.append(title, price);

    const qtyWrap = document.createElement('div');
    const lbl = document.createElement('label');
    lbl.setAttribute('for', `qty-${item.sku}`);
    lbl.textContent = 'Qty ';
    const input = document.createElement('input');
    input.id = `qty-${item.sku}`;
    input.className = 'qty-input';
    input.type = 'number';
    input.min = '0';
    input.max = '99';
    input.value = String(quantities.get(item.sku) || 0);
    input.addEventListener('input', () => {
      const parsed = Number.parseInt(input.value, 10);
      quantities.set(item.sku, Number.isInteger(parsed) && parsed >= 0 && parsed <= 99 ? parsed : 0);
      recalculate();
    });
    qtyWrap.append(lbl, input);
    row.append(meta, qtyWrap);
    catalogEl.append(row);
  }
}

function recalculate() {
  const items = CATALOG.map((item) => ({
    sku: item.sku,
    unitPriceCents: item.unitPriceCents,
    qty: quantities.get(item.sku) || 0
  }));

  const summary = calculateCheckoutTotal({ items, couponCode: activeCoupon });
  document.getElementById('sum-subtotal').textContent = formatUsd(summary.subtotalCents);
  document.getElementById('sum-discount').textContent = `-${formatUsd(summary.discountCents)}`;
  document.getElementById('sum-shipping').textContent =
    summary.shippingCents === 0 ? 'Free ($0.00)' : formatUsd(summary.shippingCents);
  document.getElementById('sum-tax').textContent = formatUsd(summary.taxCents);
  document.getElementById('sum-total').textContent = formatUsd(summary.totalCents);

  couponFeedback.textContent = summary.couponMessage;
  couponFeedback.className =
    summary.couponStatus === 'applied'
      ? 'feedback ok'
      : summary.couponStatus === 'none'
        ? 'feedback'
        : 'feedback err';
  return summary;
}

applyBtn.addEventListener('click', () => {
  activeCoupon = couponInput.value;
  orderStatus.textContent = '';
  recalculate();
});

checkoutBtn.addEventListener('click', () => {
  const summary = recalculate();
  if (summary.itemCount === 0) {
    orderStatus.textContent = 'Add at least one item before placing a test order.';
    orderStatus.className = 'feedback err';
    return;
  }
  orderStatus.textContent = `Test order confirmed for ${summary.itemCount} item(s): ${formatUsd(summary.totalCents)} total.`;
  orderStatus.className = 'feedback ok';
});

renderCatalog();
recalculate();
