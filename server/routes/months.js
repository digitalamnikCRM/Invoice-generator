const express = require('express');
const { getDb } = require('../db');
const { enrichInvoice } = require('../services/statusEngine');
const { carryForwardActiveClientsToMonth, carryForwardRecurringExpensesToMonth } = require('../services/monthSync');
const { allocateNextNumberInTx } = require('../services/invoiceNumber');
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

router.get(
  '/',
  asyncHandler(async (_req, res) => {
    const db = getDb();
    const [months, invRows] = await Promise.all([
      db.all('SELECT * FROM billing_months ORDER BY year ASC, month ASC'),
      db.all(
        'SELECT month_id, invoice_number, total_amount_paise, amount_paid_paise, due_date, grace_period, actual_payment_date FROM invoices'
      ),
    ]);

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

    const autoGenerate = Boolean(req.body?.auto_generate);
    const result = await db.transaction(async (tx) => {
      const now = new Date().toISOString();
      const info = await tx.run(
        'INSERT INTO billing_months (month_key, label, year, month, created_at) VALUES (?, ?, ?, ?, ?)',
        [monthKey, label, year, month, now]
      );
      const createdMonth = await tx.get('SELECT * FROM billing_months WHERE id = ?', [info.lastInsertRowid]);
      const carriedCount = await carryForwardActiveClientsToMonth(tx, createdMonth);
      await carryForwardRecurringExpensesToMonth(tx, createdMonth);

      let generatedCount = 0;
      if (autoGenerate && carriedCount > 0) {
        const drafts = await tx.all(
          'SELECT id FROM invoices WHERE month_id = ? AND invoice_number IS NULL ORDER BY id ASC',
          [createdMonth.id]
        );
        for (const d of drafts) {
          const nextNum = await allocateNextNumberInTx(tx);
          await tx.run('UPDATE invoices SET invoice_number = ?, generated_at = ?, updated_at = ? WHERE id = ?', [
            nextNum,
            now,
            now,
            d.id,
          ]);
          generatedCount += 1;
        }
      }

      return { month: createdMonth, carriedCount, generatedCount };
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
