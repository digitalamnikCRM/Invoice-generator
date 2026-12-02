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
  formatINR,
  formatINRFixed,
};
