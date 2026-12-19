/**
 * Decimal-safe currency helpers using integer paise (1 INR = 100 paise).
 */

function rupeesToPaise(val) {
  if (val === null || val === undefined || val === '') return 0;
  const num = typeof val === 'number' ? val : Number(String(val).replace(/,/g, '').trim());
  if (!Number.isFinite(num)) {
    throw new Error(`Invalid monetary value: ${val}`);
  }
  return Math.round(num * 100);
}

function paiseToRupees(paise) {
  const n = Number(paise || 0);
  return Math.round(n) / 100;
}

function calculateInvoiceTotals({ quantity = 1, ratePaise = 0, applyGst = false, gstPercent = 0 }) {
  const qty = Number(quantity);
  if (!Number.isFinite(qty) || qty < 0) {
    throw new Error('Quantity must be a non-negative number');
  }
  const rate = Math.round(Number(ratePaise || 0));
  if (!Number.isFinite(rate) || rate < 0) {
    throw new Error('Rate must be a non-negative amount');
  }
  const subtotalPaise = Math.round(qty * rate);
  const effectiveGstPercent = applyGst ? Math.max(0, Number(gstPercent || 0)) : 0;
  const gstAmountPaise = applyGst ? Math.round((subtotalPaise * effectiveGstPercent) / 100) : 0;
  const totalAmountPaise = subtotalPaise + gstAmountPaise;
  return {
    quantity: qty,
    ratePaise: rate,
    subtotalPaise,
    applyGst: Boolean(applyGst),
    gstPercent: effectiveGstPercent,
    gstAmountPaise,
    totalAmountPaise,
  };
}

function calculateLineItemsTotals({ lineItems, quantity = 1, ratePaise = 0, applyGst = false, gstPercent = 0 }) {
  if (!Array.isArray(lineItems) || lineItems.length === 0) {
    const single = calculateInvoiceTotals({ quantity, ratePaise, applyGst, gstPercent });
    return {
      ...single,
      items: null,
      summaryDescription: null,
    };
  }

  const normalized = [];
  let subtotalPaise = 0;

  for (const raw of lineItems) {
    const description = String(raw?.description || raw?.service_description || '').trim();
    if (!description) continue;
    const qty = Number(raw?.quantity ?? 1);
    if (!Number.isFinite(qty) || qty < 0) {
      throw new Error('Each service quantity must be a non-negative number');
    }
    const itemRatePaise =
      raw?.rate_paise !== undefined
        ? Math.round(Number(raw.rate_paise || 0))
        : rupeesToPaise(raw?.rate ?? 0);
    if (!Number.isFinite(itemRatePaise) || itemRatePaise < 0) {
      throw new Error('Each service rate must be a non-negative amount');
    }
    const amountPaise = Math.round(qty * itemRatePaise);
    const month = String(raw?.month || '').trim();
    subtotalPaise += amountPaise;
    normalized.push({
      description,
      month,
      quantity: qty,
      rate_paise: itemRatePaise,
      amount_paise: amountPaise,
    });
  }

  if (normalized.length === 0) {
    throw new Error('At least one service description is required');
  }

  const effectiveGstPercent = applyGst ? Math.max(0, Number(gstPercent || 0)) : 0;
  const gstAmountPaise = applyGst ? Math.round((subtotalPaise * effectiveGstPercent) / 100) : 0;
  const totalAmountPaise = subtotalPaise + gstAmountPaise;
  const summaryDescription = normalized.map((it) => it.description).join(', ');

  return {
    items: normalized,
    summaryDescription,
    quantity: normalized.length === 1 ? normalized[0].quantity : 1,
    ratePaise: normalized.length === 1 ? normalized[0].rate_paise : subtotalPaise,
    subtotalPaise,
    applyGst: Boolean(applyGst),
    gstPercent: effectiveGstPercent,
    gstAmountPaise,
    totalAmountPaise,
  };
}

function formatINR(paise, symbol = '₹') {
  const amount = paiseToRupees(paise);
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);
  return `${symbol}${formatted}`;
}

function formatINRFixed(paise, symbol = '₹') {
  const amount = paiseToRupees(paise);
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
  return `${symbol}${formatted}`;
}

module.exports = {
  rupeesToPaise,
  paiseToRupees,
  calculateInvoiceTotals,
  calculateLineItemsTotals,
  formatINR,
  formatINRFixed,
};
