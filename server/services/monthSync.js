const { calculateInvoiceTotals } = require('./money');
const { getTodayDateStr } = require('./statusEngine');

function formatDateInMonth(year, month, day) {
  const maxDay = new Date(year, month, 0).getDate();
  const clamped = Math.min(Math.max(1, Number(day || 1)), maxDay);
  return `${year}-${String(month).padStart(2, '0')}-${String(clamped).padStart(2, '0')}`;
}

function formatBillingCycleLabel(day) {
  const d = Number(day || 1);
  if (d === 1) return '1–1 (1st to 1st)';
  if (d === 15) return '15–15 (15th to 15th)';
  return `${d}–${d} (Day ${d})`;
}

async function carryForwardActiveClientsToMonth(tx, monthRow) {
  const settings = await tx.get('SELECT * FROM settings WHERE id = 1');
  const activeClients = await tx.all("SELECT * FROM clients WHERE status = 'Active' ORDER BY client_name ASC");
  const existingRows = await tx.all(
    'SELECT client_id FROM invoices WHERE month_id = ? AND client_id IS NOT NULL',
    [monthRow.id]
  );
  const existingClientIds = new Set(existingRows.map((r) => r.client_id));

  const now = new Date().toISOString();
  let added = 0;

  for (const client of activeClients) {
    if (existingClientIds.has(client.id)) continue;

    const cycleDay = client.billing_cycle_day || client.payment_due_day || 1;
    const dueDay = client.payment_due_day || cycleDay || 1;
    const applyGst = Boolean(settings.gst_enabled) && Boolean(client.apply_gst);
    const gstPercent = applyGst ? Number(settings.default_gst_percent || 0) : 0;
    const totals = calculateInvoiceTotals({
      quantity: 1,
      ratePaise: client.monthly_retainer_paise,
      applyGst,
      gstPercent,
    });
    const invoiceDate = formatDateInMonth(monthRow.year, monthRow.month, cycleDay);
    const dueDate = formatDateInMonth(monthRow.year, monthRow.month, dueDay);
    const gracePeriod = client.grace_period ?? settings.default_grace_period ?? 3;

    await tx.run(
      `INSERT INTO invoices (
        month_id, client_id, invoice_number, generated_at,
        client_name, company_name, billing_address, client_gstin, client_email, client_phone,
        service_description, quantity, rate_paise, subtotal_paise,
        apply_gst, gst_percent, gst_amount_paise, total_amount_paise, amount_paid_paise,
        invoice_date, due_date, grace_period, actual_payment_date, notes, created_at, updated_at
      ) VALUES (?, ?, NULL, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, NULL, '', ?, ?)`,
      [
        monthRow.id,
        client.id,
        client.client_name,
        client.company_name || '',
        client.billing_address || '',
        client.gstin || '',
        client.email || '',
        client.phone || '',
        client.service_description || 'Social media marketing',
        totals.quantity,
        totals.ratePaise,
        totals.subtotalPaise,
        totals.applyGst ? 1 : 0,
        totals.gstPercent,
        totals.gstAmountPaise,
        totals.totalAmountPaise,
        invoiceDate,
        dueDate,
        gracePeriod,
        now,
        now,
      ]
    );
    added += 1;
  }

  return added;
}

/**
 * Automatically syncs an Active client into current & future billing months
 * (never touches past closed months or already-generated/paid invoices).
 */
async function syncClientToOpenMonths(tx, client, { updateExistingDrafts = false } = {}) {
  if (!client || client.status !== 'Active') return 0;

  const settings = await tx.get('SELECT * FROM settings WHERE id = 1');
  const today = getTodayDateStr();
  const [curYear, curMonth] = today.split('-').map(Number);

  const openMonths = await tx.all(
    'SELECT * FROM billing_months WHERE (year > ? OR (year = ? AND month >= ?)) ORDER BY year ASC, month ASC',
    [curYear, curYear, curMonth]
  );

  const cycleDay = client.billing_cycle_day || client.payment_due_day || 1;
  const dueDay = client.payment_due_day || cycleDay || 1;
  const applyGst = Boolean(settings.gst_enabled) && Boolean(client.apply_gst);
  const gstPercent = applyGst ? Number(settings.default_gst_percent || 0) : 0;
  const totals = calculateInvoiceTotals({
    quantity: 1,
    ratePaise: client.monthly_retainer_paise,
    applyGst,
    gstPercent,
  });
  const gracePeriod = client.grace_period ?? settings.default_grace_period ?? 3;
  const now = new Date().toISOString();

  let synced = 0;
  for (const m of openMonths) {
    const existingInv = await tx.get(
      'SELECT * FROM invoices WHERE month_id = ? AND client_id = ?',
      [m.id, client.id]
    );
    const invoiceDate = formatDateInMonth(m.year, m.month, cycleDay);
    const dueDate = formatDateInMonth(m.year, m.month, dueDay);

    if (!existingInv) {
      await tx.run(
        `INSERT INTO invoices (
          month_id, client_id, invoice_number, generated_at,
          client_name, company_name, billing_address, client_gstin, client_email, client_phone,
          service_description, quantity, rate_paise, subtotal_paise,
          apply_gst, gst_percent, gst_amount_paise, total_amount_paise, amount_paid_paise,
          invoice_date, due_date, grace_period, actual_payment_date, notes, created_at, updated_at
        ) VALUES (?, ?, NULL, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, NULL, '', ?, ?)`,
        [
          m.id,
          client.id,
          client.client_name,
          client.company_name || '',
          client.billing_address || '',
          client.gstin || '',
          client.email || '',
          client.phone || '',
          client.service_description || 'Social media marketing',
          totals.quantity,
          totals.ratePaise,
          totals.subtotalPaise,
          totals.applyGst ? 1 : 0,
          totals.gstPercent,
          totals.gstAmountPaise,
          totals.totalAmountPaise,
          invoiceDate,
          dueDate,
          gracePeriod,
          now,
          now,
        ]
      );
      synced += 1;
    } else if (
      updateExistingDrafts &&
      (existingInv.invoice_number === null || existingInv.invoice_number === undefined) &&
      Number(existingInv.amount_paid_paise || 0) === 0
    ) {
      await tx.run(
        `UPDATE invoices SET
          client_name = ?, company_name = ?, billing_address = ?, client_gstin = ?, client_email = ?, client_phone = ?,
          service_description = ?, quantity = ?, rate_paise = ?, subtotal_paise = ?,
          apply_gst = ?, gst_percent = ?, gst_amount_paise = ?, total_amount_paise = ?,
          invoice_date = ?, due_date = ?, grace_period = ?, updated_at = ?
         WHERE id = ?`,
        [
          client.client_name,
          client.company_name || '',
          client.billing_address || '',
          client.gstin || '',
          client.email || '',
          client.phone || '',
          client.service_description || 'Social media marketing',
          totals.quantity,
          totals.ratePaise,
          totals.subtotalPaise,
          totals.applyGst ? 1 : 0,
          totals.gstPercent,
          totals.gstAmountPaise,
          totals.totalAmountPaise,
          invoiceDate,
          dueDate,
          gracePeriod,
          now,
          existingInv.id,
        ]
      );
    }
  }

  return synced;
}

module.exports = {
  formatDateInMonth,
  formatBillingCycleLabel,
  carryForwardActiveClientsToMonth,
  syncClientToOpenMonths,
};
