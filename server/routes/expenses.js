const express = require('express');
const { getDb } = require('../db');
const { rupeesToPaise, paiseToRupees } = require('../services/money');
const { getTodayDateStr } = require('../services/statusEngine');
const { calculateConnectedFinance, parseMonthIds } = require('../services/financeCalculator');
const { carryForwardRecurringExpensesToMonth } = require('../services/monthSync');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

const VALID_TYPES = new Set(['Fixed', 'Variable']);
const VALID_MODES = new Set(['Bank Transfer', 'UPI', 'Cash', 'Card', 'Other']);
const VALID_STATUSES = new Set(['Paid', 'Pending']);
const CUSTOM_COLORS = ['#0ea5e9', '#ec4899', '#14b8a6', '#8b5cf6', '#eab308', '#64748b'];

function formatExpenseRow(row) {
  if (!row) return null;
  return {
    ...row,
    amount: paiseToRupees(row.amount_paise),
    is_recurring: Boolean(row.is_recurring),
  };
}

router.get(
  '/categories',
  asyncHandler(async (_req, res) => {
    const db = getDb();
    const rows = await db.all('SELECT * FROM expense_categories ORDER BY is_default DESC, id ASC');
    return res.json({
      categories: rows.map((c) => ({
        ...c,
        is_recurring: Boolean(c.is_recurring),
        is_default: Boolean(c.is_default),
      })),
    });
  })
);

router.post(
  '/categories',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const body = req.body || {};
    const name = String(body.name || '').trim();
    if (!name) {
      return res.status(400).json({ error: 'Category name is required' });
    }

    const existing = await db.get('SELECT id FROM expense_categories WHERE LOWER(name) = LOWER(?)', [name]);
    if (existing) {
      return res.status(409).json({ error: `Category "${name}" already exists` });
    }

    const defaultType = VALID_TYPES.has(body.default_type) ? body.default_type : 'Variable';
    const isRecurring = body.is_recurring ? 1 : 0;
    const countRow = await db.get('SELECT COUNT(*) AS cnt FROM expense_categories');
    const color =
      /^#[0-9a-fA-F]{6}$/.test(String(body.color || ''))
        ? String(body.color)
        : CUSTOM_COLORS[Number(countRow?.cnt || 0) % CUSTOM_COLORS.length];
    const now = new Date().toISOString();

    const info = await db.run(
      `INSERT INTO expense_categories (name, default_type, is_recurring, is_default, color, created_at)
       VALUES (?, ?, ?, 0, ?, ?)`,
      [name, defaultType, isRecurring, color, now]
    );

    const created = await db.get('SELECT * FROM expense_categories WHERE id = ?', [info.lastInsertRowid]);
    return res.status(201).json({
      category: {
        ...created,
        is_recurring: Boolean(created.is_recurring),
        is_default: Boolean(created.is_default),
      },
    });
  })
);

router.delete(
  '/categories/:id',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const existing = await db.get('SELECT * FROM expense_categories WHERE id = ?', [req.params.id]);
    if (!existing) {
      return res.status(404).json({ error: 'Category not found' });
    }
    if (Number(existing.is_default) === 1) {
      return res.status(400).json({ error: 'Default categories cannot be deleted' });
    }
    await db.run('DELETE FROM expense_categories WHERE id = ?', [existing.id]);
    return res.json({ deleted: true, id: Number(req.params.id) });
  })
);

router.get(
  '/summary',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const data = await calculateConnectedFinance(db, {
      monthIdsRaw: req.query.month_ids || req.query.month_id,
      yearRaw: req.query.year,
    });
    return res.json(data);
  })
);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const { month_ids, month_id, year, category, status, expense_type, search } = req.query;
    const allMonths = await db.all('SELECT * FROM billing_months ORDER BY year ASC, month ASC');
    const { selectedIds } = parseMonthIds(month_ids || month_id, allMonths, year);

    // If a single empty future month is viewed and an earlier month has recurring items (e.g. Salary, Rents),
    // automatically carry them forward as Pending so Salary continues seamlessly unless modified.
    if (selectedIds.length === 1) {
      const targetId = selectedIds[0];
      const countRow = await db.get('SELECT COUNT(*) AS cnt FROM expenses WHERE month_id = ?', [targetId]);
      if (Number(countRow?.cnt || 0) === 0) {
        const targetMonth = allMonths.find((m) => Number(m.id) === targetId);
        if (targetMonth) {
          await db.transaction(async (tx) => {
            await carryForwardRecurringExpensesToMonth(tx, targetMonth);
          });
        }
      }
    }

    let expenses = [];
    if (selectedIds.length > 0) {
      const placeholders = selectedIds.map(() => '?').join(', ');
      let sql = `
        SELECT e.*, bm.month_key, bm.label AS month_label
        FROM expenses e
        JOIN billing_months bm ON bm.id = e.month_id
        WHERE e.month_id IN (${placeholders})
      `;
      const params = [...selectedIds];

      if (category && category !== 'all') {
        sql += ' AND e.category = ?';
        params.push(String(category));
      }
      if (status && status !== 'all') {
        sql += ' AND e.status = ?';
        params.push(String(status));
      }
      if (expense_type && expense_type !== 'all') {
        sql += ' AND e.expense_type = ?';
        params.push(String(expense_type));
      }
      if (search && String(search).trim()) {
        const q = `%${String(search).trim().toLowerCase()}%`;
        sql += ' AND (LOWER(e.title) LIKE ? OR LOWER(e.vendor) LIKE ? OR LOWER(e.category) LIKE ? OR LOWER(e.notes) LIKE ?)';
        params.push(q, q, q, q);
      }

      sql += ' ORDER BY e.expense_date DESC, e.id DESC';
      const rows = await db.all(sql, params);
      expenses = rows.map(formatExpenseRow);
    }

    const calculator = await calculateConnectedFinance(db, {
      monthIdsRaw: month_ids || month_id,
      yearRaw: year,
    });

    return res.json({
      expenses,
      ...calculator,
    });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const body = req.body || {};
    const title = String(body.title || '').trim();
    const monthId = Number(body.month_id);
    const amountPaise = rupeesToPaise(body.amount);

    if (!title) {
      return res.status(400).json({ error: 'Expense title is required' });
    }
    if (!Number.isInteger(monthId)) {
      return res.status(400).json({ error: 'Valid month_id is required' });
    }
    if (amountPaise <= 0) {
      return res.status(400).json({ error: 'Expense amount must be greater than 0' });
    }

    const monthRow = await db.get('SELECT id FROM billing_months WHERE id = ?', [monthId]);
    if (!monthRow) {
      return res.status(404).json({ error: 'Billing month not found' });
    }

    const category = String(body.category || 'General').trim() || 'General';
    const vendor = String(body.vendor || '').trim();
    const expenseType = VALID_TYPES.has(body.expense_type) ? body.expense_type : 'Variable';
    const expenseDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body.expense_date || ''))
      ? body.expense_date
      : getTodayDateStr();
    const paymentMode = VALID_MODES.has(body.payment_mode) ? body.payment_mode : 'UPI';
    const status = VALID_STATUSES.has(body.status) ? body.status : 'Paid';
    const isRecurring = body.is_recurring ? 1 : 0;
    const notes = String(body.notes || '').trim();
    const now = new Date().toISOString();

    const info = await db.run(
      `INSERT INTO expenses (
        month_id, title, category, vendor, expense_type, amount_paise,
        expense_date, payment_mode, status, is_recurring, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        monthId,
        title,
        category,
        vendor,
        expenseType,
        amountPaise,
        expenseDate,
        paymentMode,
        status,
        isRecurring,
        notes,
        now,
        now,
      ]
    );

    const created = await db.get(
      `SELECT e.*, bm.month_key, bm.label AS month_label
       FROM expenses e JOIN billing_months bm ON bm.id = e.month_id
       WHERE e.id = ?`,
      [info.lastInsertRowid]
    );

    return res.status(201).json({ expense: formatExpenseRow(created) });
  })
);

router.post(
  '/copy-recurring',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const sourceMonthId = Number(req.body?.source_month_id);
    const targetMonthId = Number(req.body?.target_month_id);

    if (!Number.isInteger(sourceMonthId) || !Number.isInteger(targetMonthId)) {
      return res.status(400).json({ error: 'Both source_month_id and target_month_id are required' });
    }
    if (sourceMonthId === targetMonthId) {
      return res.status(400).json({ error: 'Source and target month must be different' });
    }

    const targetMonth = await db.get('SELECT * FROM billing_months WHERE id = ?', [targetMonthId]);
    if (!targetMonth) {
      return res.status(404).json({ error: 'Target billing month not found' });
    }

    const result = await db.transaction(async (tx) => {
      const sourceRecurring = await tx.all(
        'SELECT * FROM expenses WHERE month_id = ? AND is_recurring = 1',
        [sourceMonthId]
      );
      const existingTarget = await tx.all(
        'SELECT title, category FROM expenses WHERE month_id = ?',
        [targetMonthId]
      );
      const existingKeys = new Set(
        existingTarget.map((e) => `${String(e.title).toLowerCase()}::${String(e.category).toLowerCase()}`)
      );

      const now = new Date().toISOString();
      const defaultDate = `${targetMonth.year}-${String(targetMonth.month).padStart(2, '0')}-01`;
      let copiedCount = 0;

      for (const exp of sourceRecurring) {
        const key = `${String(exp.title).toLowerCase()}::${String(exp.category).toLowerCase()}`;
        if (existingKeys.has(key)) continue;
        existingKeys.add(key);
        await tx.run(
          `INSERT INTO expenses (
            month_id, title, category, vendor, expense_type, amount_paise,
            expense_date, payment_mode, status, is_recurring, notes, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            targetMonthId,
            exp.title,
            exp.category,
            exp.vendor,
            exp.expense_type,
            exp.amount_paise,
            defaultDate,
            exp.payment_mode,
            'Pending',
            1,
            exp.notes,
            now,
            now,
          ]
        );
        copiedCount += 1;
      }

      return { copiedCount };
    });

    return res.json({
      copied_count: result.copiedCount,
      message:
        result.copiedCount > 0
          ? `Copied ${result.copiedCount} recurring expense(s) to ${targetMonth.label}`
          : `No new recurring expenses to copy into ${targetMonth.label}`,
    });
  })
);

router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const existing = await db.get('SELECT * FROM expenses WHERE id = ?', [req.params.id]);
    if (!existing) {
      return res.status(404).json({ error: 'Expense not found' });
    }

    const body = req.body || {};
    const title = body.title !== undefined ? String(body.title).trim() : existing.title;
    if (!title) {
      return res.status(400).json({ error: 'Expense title is required' });
    }

    const monthId = body.month_id !== undefined ? Number(body.month_id) : existing.month_id;
    const amountPaise = body.amount !== undefined ? rupeesToPaise(body.amount) : Number(existing.amount_paise);
    if (amountPaise <= 0) {
      return res.status(400).json({ error: 'Expense amount must be greater than 0' });
    }

    const category = body.category !== undefined ? String(body.category).trim() || 'General' : existing.category;
    const vendor = body.vendor !== undefined ? String(body.vendor).trim() : existing.vendor;
    const expenseType = VALID_TYPES.has(body.expense_type) ? body.expense_type : existing.expense_type;
    const expenseDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body.expense_date || ''))
      ? body.expense_date
      : existing.expense_date;
    const paymentMode = VALID_MODES.has(body.payment_mode) ? body.payment_mode : existing.payment_mode;
    const status = VALID_STATUSES.has(body.status) ? body.status : existing.status;
    const isRecurring = body.is_recurring !== undefined ? (body.is_recurring ? 1 : 0) : existing.is_recurring;
    const notes = body.notes !== undefined ? String(body.notes).trim() : existing.notes;
    const now = new Date().toISOString();

    await db.run(
      `UPDATE expenses SET
        month_id = ?, title = ?, category = ?, vendor = ?, expense_type = ?,
        amount_paise = ?, expense_date = ?, payment_mode = ?, status = ?,
        is_recurring = ?, notes = ?, updated_at = ?
       WHERE id = ?`,
      [
        monthId,
        title,
        category,
        vendor,
        expenseType,
        amountPaise,
        expenseDate,
        paymentMode,
        status,
        isRecurring,
        notes,
        now,
        existing.id,
      ]
    );

    const updated = await db.get(
      `SELECT e.*, bm.month_key, bm.label AS month_label
       FROM expenses e JOIN billing_months bm ON bm.id = e.month_id
       WHERE e.id = ?`,
      [existing.id]
    );

    return res.json({ expense: formatExpenseRow(updated) });
  })
);

router.patch(
  '/:id/toggle-status',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const existing = await db.get('SELECT * FROM expenses WHERE id = ?', [req.params.id]);
    if (!existing) {
      return res.status(404).json({ error: 'Expense not found' });
    }
    const nextStatus = existing.status === 'Paid' ? 'Pending' : 'Paid';
    const now = new Date().toISOString();
    await db.run('UPDATE expenses SET status = ?, updated_at = ? WHERE id = ?', [
      nextStatus,
      now,
      existing.id,
    ]);
    const updated = await db.get(
      `SELECT e.*, bm.month_key, bm.label AS month_label
       FROM expenses e JOIN billing_months bm ON bm.id = e.month_id
       WHERE e.id = ?`,
      [existing.id]
    );
    return res.json({ expense: formatExpenseRow(updated) });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const existing = await db.get('SELECT id FROM expenses WHERE id = ?', [req.params.id]);
    if (!existing) {
      return res.status(404).json({ error: 'Expense not found' });
    }
    await db.run('DELETE FROM expenses WHERE id = ?', [existing.id]);
    return res.json({ deleted: true, id: Number(req.params.id) });
  })
);

module.exports = router;
