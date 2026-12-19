/**
 * Automatic calendar-date payment status, colour coding, and day calculations.
 *
 * Rules:
 * - GREEN (paid): Full payment received regardless of date. If paid after due_date and <= due_date + grace_period,
 *   flags paid_in_grace_period = true.
 * - ORANGE (upcoming / grace_period / partially_paid):
 *   - Pending and today > due_date && today <= due_date + grace_period => grace_period (orange)
 *   - Pending and today <= due_date && (due_date - today) <= 7 => upcoming (orange, approaching due date)
 *   - Partially paid and not overdue => partially_paid (orange)
 * - RED (overdue):
 *   - Today > due_date + grace_period and remaining_balance > 0 => overdue (red)
 * - BLUE (pending):
 *   - Pending and today <= due_date && (due_date - today) > 7 => pending (blue)
 */

function getTodayDateStr(referenceDate = null) {
  if (referenceDate && typeof referenceDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(referenceDate)) {
    return referenceDate;
  }
  const d = referenceDate instanceof Date ? referenceDate : new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseDateUTC(dateStr) {
  const [y, m, d] = String(dateStr).split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function diffDays(laterDateStr, earlierDateStr) {
  const msPerDay = 86400000;
  return Math.round((parseDateUTC(laterDateStr) - parseDateUTC(earlierDateStr)) / msPerDay);
}

function addDays(dateStr, days) {
  const msPerDay = 86400000;
  const dt = new Date(parseDateUTC(dateStr) + Number(days || 0) * msPerDay);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDisplayDate(dateStr) {
  if (!dateStr) return '-';
  const [y, m, d] = String(dateStr).split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function computeInvoiceStatus(invoice, referenceDate = null) {
  const today = getTodayDateStr(referenceDate);
  const totalPaise = Number(invoice.total_amount_paise || 0);
  const paidPaise = Number(invoice.amount_paid_paise || 0);
  const remainingPaise = Math.max(0, totalPaise - paidPaise);
  const graceDays = Math.max(0, Number(invoice.grace_period ?? 3));
  const dueDate = invoice.due_date;
  const graceEndDate = addDays(dueDate, graceDays);

  const isPaid = totalPaise > 0 ? paidPaise >= totalPaise : Boolean(invoice.actual_payment_date);
  const isPartiallyPaid = !isPaid && paidPaise > 0 && remainingPaise > 0;

  let status = 'pending';
  let color = 'blue';
  let badgeLabel = 'Pending';
  let statusDetail = '';
  let pendingDays = 0;
  let delayDays = 0;
  let paidInGracePeriod = false;
  let isOverdue = false;
  let isUpcoming = false;
  let isGracePeriod = false;

  if (isPaid) {
    status = 'paid';
    color = 'green';
    const paidDate = invoice.actual_payment_date || today;
    const daysAfterDue = diffDays(paidDate, dueDate);
    if (daysAfterDue > 0 && daysAfterDue <= graceDays) {
      paidInGracePeriod = true;
      delayDays = daysAfterDue;
      badgeLabel = 'Paid (Grace Period)';
      statusDetail = `Received ${daysAfterDue}d after due date (within grace period)`;
    } else if (daysAfterDue > graceDays) {
      delayDays = daysAfterDue;
      badgeLabel = 'Paid (Late)';
      statusDetail = `Received ${daysAfterDue}d after due date`;
    } else {
      badgeLabel = 'Paid';
      statusDetail = 'Paid on time';
    }
  } else {
    const daysSinceDue = diffDays(today, dueDate);
    const daysUntilDue = -daysSinceDue;
    const daysPastGrace = diffDays(today, graceEndDate);

    if (daysPastGrace > 0) {
      // Past due date + grace period => RED OVERDUE
      isOverdue = true;
      delayDays = daysSinceDue;
      pendingDays = daysSinceDue;
      color = 'red';
      if (isPartiallyPaid) {
        status = 'partially_paid';
        badgeLabel = `Partially Paid • Overdue (${delayDays}d)`;
        statusDetail = `₹${(remainingPaise / 100).toLocaleString('en-IN')} remaining, ${delayDays}d overdue`;
      } else {
        status = 'overdue';
        badgeLabel = `Overdue (${delayDays}d)`;
        statusDetail = `${delayDays} day${delayDays === 1 ? '' : 's'} past due date`;
      }
    } else if (daysSinceDue > 0) {
      // Within grace period (due_date < today <= grace_end_date) => ORANGE
      isGracePeriod = true;
      isUpcoming = true;
      delayDays = daysSinceDue;
      pendingDays = daysSinceDue;
      const graceRemaining = Math.max(0, diffDays(graceEndDate, today));
      color = 'orange';
      if (isPartiallyPaid) {
        status = 'partially_paid';
        badgeLabel = `Partially Paid • Grace (${graceRemaining}d left)`;
        statusDetail = `In grace period until ${formatDisplayDate(graceEndDate)}`;
      } else {
        status = 'grace_period';
        badgeLabel = `Grace Period (${graceRemaining}d left)`;
        statusDetail = `Due ${daysSinceDue}d ago • Grace ends ${formatDisplayDate(graceEndDate)}`;
      }
    } else if (daysUntilDue <= 7) {
      // Approaching due date (today <= due_date, <= 7 days away) => ORANGE
      isUpcoming = true;
      pendingDays = daysUntilDue;
      color = 'orange';
      if (isPartiallyPaid) {
        status = 'partially_paid';
        badgeLabel = daysUntilDue === 0 ? 'Partially Paid • Due Today' : `Partially Paid • Due in ${daysUntilDue}d`;
        statusDetail = `Remaining balance due ${formatDisplayDate(dueDate)}`;
      } else {
        status = 'upcoming';
        badgeLabel = daysUntilDue === 0 ? 'Due Today' : `Upcoming (${daysUntilDue}d)`;
        statusDetail = daysUntilDue === 0 ? 'Payment due today' : `Due in ${daysUntilDue} day${daysUntilDue === 1 ? '' : 's'}`;
      }
    } else {
      // Future pending (> 7 days away) => BLUE (or ORANGE if partially paid)
      pendingDays = daysUntilDue;
      if (isPartiallyPaid) {
        status = 'partially_paid';
        color = 'orange';
        badgeLabel = `Partially Paid`;
        statusDetail = `Remaining balance due in ${daysUntilDue}d`;
      } else {
        status = 'pending';
        color = 'blue';
        badgeLabel = `Pending (${daysUntilDue}d)`;
        statusDetail = `Due in ${daysUntilDue} days (${formatDisplayDate(dueDate)})`;
      }
    }
  }

  return {
    today,
    grace_end_date: graceEndDate,
    is_paid: isPaid,
    is_partially_paid: isPartiallyPaid,
    is_overdue: isOverdue,
    is_upcoming: isUpcoming,
    is_grace_period: isGracePeriod,
    paid_in_grace_period: paidInGracePeriod,
    computed_status: status,
    status_color: color,
    badge_label: badgeLabel,
    status_detail: statusDetail,
    pending_days: pendingDays,
    delay_days: delayDays,
    remaining_balance_paise: remainingPaise,
  };
}

function parseLineItems(row) {
  if (row.line_items_json) {
    try {
      const parsed = JSON.parse(row.line_items_json);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((it) => ({
          description: String(it.description || ''),
          month: String(it.month || ''),
          quantity: Number(it.quantity ?? 1),
          rate_paise: Number(it.rate_paise || 0),
          rate: Math.round(Number(it.rate_paise || 0)) / 100,
          amount_paise: Number(it.amount_paise ?? Math.round(Number(it.quantity ?? 1) * Number(it.rate_paise || 0))),
          amount: Math.round(Number(it.amount_paise ?? Math.round(Number(it.quantity ?? 1) * Number(it.rate_paise || 0)))) / 100,
        }));
      }
    } catch {
      // fall back to single item
    }
  }
  return [
    {
      description: row.service_description || 'Social media marketing',
      quantity: Number(row.quantity ?? 1),
      rate_paise: Number(row.rate_paise || 0),
      rate: Math.round(Number(row.rate_paise || 0)) / 100,
      amount_paise: Number(row.subtotal_paise || 0),
      amount: Math.round(Number(row.subtotal_paise || 0)) / 100,
    },
  ];
}

function enrichInvoice(row, referenceDate = null) {
  const statusInfo = computeInvoiceStatus(row, referenceDate);
  return {
    ...row,
    apply_gst: Boolean(row.apply_gst),
    line_items: parseLineItems(row),
    total_amount: Math.round(Number(row.total_amount_paise || 0)) / 100,
    subtotal: Math.round(Number(row.subtotal_paise || 0)) / 100,
    gst_amount: Math.round(Number(row.gst_amount_paise || 0)) / 100,
    rate: Math.round(Number(row.rate_paise || 0)) / 100,
    amount_paid: Math.round(Number(row.amount_paid_paise || 0)) / 100,
    remaining_balance: statusInfo.remaining_balance_paise / 100,
    ...statusInfo,
  };
}

module.exports = {
  getTodayDateStr,
  parseDateUTC,
  diffDays,
  addDays,
  formatDisplayDate,
  computeInvoiceStatus,
  enrichInvoice,
};
