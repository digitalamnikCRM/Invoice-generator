const express = require('express');
const { getDb } = require('../db');
const { calculateInvoiceTotals } = require('../services/money');
const { enrichInvoice } = require('../services/statusEngine');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function formatDateInMonth(year, month, day) {
  const maxDay = new Date(year, month, 0).getDate();
  const clamped = Math.min(Math.max(1, Number(day || 1)), maxDay);
  return `${year}-${String(month).padStart(2, '0')}-${String(clamped).padStart(2, '0')}`;
}

async function carryForwardActiveClientsToMonth(tx, monthRow) {
  const settings = await tx.get('SELECT * FROM settings WHERE id = 1');
  const activeClients = await tx.all("SELECT * FROM clients WHERE status = 'Active' ORDER BY client_name ASC");
  const existingRows = await tx.all(
    'SELECT client_id FROM invoices WHERE month_id = ? AND client_id IS NOT NULL',
    [monthRow.id]
  );
  const existingClientIds = new Set(existingRows.map((r) => r.client_id));

  const invoiceDate = formatDateInMonth(monthRow.year, monthRow.month, 1);
  const now = new Date().toISOString();
  let added = 0;

  for (const client of activeClients) {
    if (existingClientIds.has(client.id)) continue;

    const applyGst = Boolean(settings.gst_enabled) && Boolean(client.apply_gst);
    const gstPercent = applyGst ? Number(settings.default_gst_percent || 0) : 0;
    const totals = calculateInvoiceTotals({
      quantity: 1,
      ratePaise: client.monthly_retainer_paise,
      applyGst,
      gstPercent,
    });
    const dueDate = formatDateInMonth(monthRow.year, monthRow.month, client.payment_due_day || 1);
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
        client.service_description || '360° Digital Marketing Retainer',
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

router.get(
  '/',
  asyncHandler(async (_req, res) => {
    const db = getDb();
    const months = await db.all('SELECT * FROM billing_months ORDER BY year ASC, month ASC');
    const invRows = await db.all('SELECT * FROM invoices');

    const summaryByMonth = new Map();
    for (const m of months) {
      summaryByMonth.set(m.id, {
        invoice_count: 0,
        generated_count: 0,
        paid_count: 0,
        overdue_count: 0,
        total_amount_paise: 0,
      });
    }

    for (const inv of invRows) {
      const bucket = summaryByMonth.get(inv.month_id);
      if (!bucket) continue;
      const enriched = enrichInvoice(inv);
      bucket.invoice_count += 1;
      if (inv.invoice_number !== null && inv.invoice_number !== undefined) bucket.generated_count += 1;
      if (enriched.is_paid) bucket.paid_count += 1;
      if (enriched.is_overdue) bucket.overdue_count += 1;
      bucket.total_amount_paise += Number(inv.total_amount_paise || 0);
    }

    return res.json({
      months: months.map((m) => {
        const s = summaryByMonth.get(m.id);
        return {
          ...m,
          ...s,
          total_amount: s.total_amount_paise / 100,
        };
      }),
    });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const year = Number(req.body?.year);
    const month = Number(req.body?.month);
    if (!Number.isInteger(year) || year < 2020 || year > 2100) {
      return res.status(400).json({ error: 'Valid year is required' });
    }
    if (!Number.isInteger(month) || month < 1 || month > 12) {
      return res.status(400).json({ error: 'Valid month (1-12) is required' });
    }

    const monthKey = `${year}-${String(month).padStart(2, '0')}`;
    const label = `${MONTH_NAMES[month - 1]} ${year}`;

    const existing = await db.get('SELECT * FROM billing_months WHERE month_key = ?', [monthKey]);
    if (existing) {
      return res.status(409).json({ error: `Month ${label} already exists` });
    }

    const result = await db.transaction(async (tx) => {
      const now = new Date().toISOString();
      const info = await tx.run(
        'INSERT INTO billing_months (month_key, label, year, month, created_at) VALUES (?, ?, ?, ?, ?)',
        [monthKey, label, year, month, now]
      );
      const createdMonth = await tx.get('SELECT * FROM billing_months WHERE id = ?', [info.lastInsertRowid]);
      const carriedCount = await carryForwardActiveClientsToMonth(tx, createdMonth);
      return { month: createdMonth, carriedCount };
    });

    return res.status(201).json(result);
  })
);

router.post(
  '/:id/sync-clients',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const monthRow = await db.get('SELECT * FROM billing_months WHERE id = ?', [req.params.id]);
    if (!monthRow) {
      return res.status(404).json({ error: 'Billing month not found' });
    }
    const added = await db.transaction((tx) => carryForwardActiveClientsToMonth(tx, monthRow));
    return res.json({ added, month: monthRow });
  })
);

module.exports = router;
