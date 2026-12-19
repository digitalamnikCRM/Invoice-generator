const express = require('express');
const { getDb } = require('../db');
const { rupeesToPaise, calculateLineItemsTotals } = require('../services/money');
const { enrichInvoice } = require('../services/statusEngine');
const { assignInvoiceNumber, assignInvoiceNumbersBulk } = require('../services/invoiceNumber');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

function matchesStatusFilter(inv, filter) {
  if (!filter || filter === 'all') return true;
  if (filter === 'paid') return inv.is_paid;
  if (filter === 'overdue') return inv.is_overdue;
  if (filter === 'upcoming') return !inv.is_paid && (inv.is_upcoming || inv.is_grace_period);
  if (filter === 'partially_paid') return inv.is_partially_paid;
  if (filter === 'pending') return !inv.is_paid && !inv.is_overdue;
  return true;
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const {
      month_id,
      month_key,
      status = 'all',
      search = '',
      client_name = '',
      invoice_number = '',
      due_date = '',
      sort_by = 'due_date',
      sort_dir = 'asc',
      ref_date = '',
    } = req.query;

    let sql = `
      SELECT i.*, bm.month_key, bm.label AS month_label
      FROM invoices i
      JOIN billing_months bm ON bm.id = i.month_id
      WHERE 1=1
    `;
    const params = [];

    if (month_id && month_id !== 'all') {
      sql += ' AND i.month_id = ?';
      params.push(Number(month_id));
    }
    if (month_key && month_key !== 'all') {
      sql += ' AND bm.month_key = ?';
      params.push(String(month_key));
    }
    if (invoice_number && String(invoice_number).trim()) {
      sql += ' AND CAST(i.invoice_number AS TEXT) LIKE ?';
      params.push(`%${String(invoice_number).trim()}%`);
    }
    if (due_date && String(due_date).trim()) {
      sql += ' AND i.due_date = ?';
      params.push(String(due_date).trim());
    }
    if (client_name && String(client_name).trim()) {
      const q = `%${String(client_name).trim().toLowerCase()}%`;
      sql += ' AND (LOWER(i.client_name) LIKE ? OR LOWER(i.company_name) LIKE ?)';
      params.push(q, q);
    }
    if (search && String(search).trim()) {
      const q = `%${String(search).trim().toLowerCase()}%`;
      sql +=
        " AND (LOWER(i.client_name) LIKE ? OR LOWER(i.company_name) LIKE ? OR LOWER(i.service_description) LIKE ? OR CAST(COALESCE(CAST(i.invoice_number AS TEXT), '') AS TEXT) LIKE ?)";
      params.push(q, q, q, q);
    }

    const rawRows = await db.all(sql, params);
    const referenceDate = /^\d{4}-\d{2}-\d{2}$/.test(String(ref_date)) ? String(ref_date) : null;
    const enrichedAll = rawRows.map((r) => enrichInvoice(r, referenceDate));

    const counts = {
      all: enrichedAll.length,
      paid: enrichedAll.filter((i) => matchesStatusFilter(i, 'paid')).length,
      pending: enrichedAll.filter((i) => matchesStatusFilter(i, 'pending')).length,
      upcoming: enrichedAll.filter((i) => matchesStatusFilter(i, 'upcoming')).length,
      overdue: enrichedAll.filter((i) => matchesStatusFilter(i, 'overdue')).length,
      partially_paid: enrichedAll.filter((i) => matchesStatusFilter(i, 'partially_paid')).length,
    };

    const filtered = enrichedAll.filter((inv) => matchesStatusFilter(inv, status));

    const dir = sort_dir === 'desc' ? -1 : 1;
    filtered.sort((a, b) => {
      switch (sort_by) {
        case 'invoice_number': {
          const an = a.invoice_number ?? Number.MAX_SAFE_INTEGER;
          const bn = b.invoice_number ?? Number.MAX_SAFE_INTEGER;
          return (an - bn) * dir;
        }
        case 'client_name':
          return a.client_name.localeCompare(b.client_name) * dir;
        case 'total_amount':
          return (a.total_amount_paise - b.total_amount_paise) * dir;
        case 'status':
          return a.computed_status.localeCompare(b.computed_status) * dir;
        case 'due_date':
        default:
          return a.due_date.localeCompare(b.due_date) * dir || a.client_name.localeCompare(b.client_name);
      }
    });

    return res.json({ invoices: filtered, counts });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const row = await db.get(
      `SELECT i.*, bm.month_key, bm.label AS month_label
       FROM invoices i
       JOIN billing_months bm ON bm.id = i.month_id
       WHERE i.id = ?`,
      [req.params.id]
    );
    if (!row) {
      return res.status(404).json({ error: 'Invoice not found' });
    }
    const payments = (
      await db.all('SELECT * FROM payments WHERE invoice_id = ? ORDER BY payment_date DESC, id DESC', [row.id])
    ).map((p) => ({ ...p, amount: p.amount_paise / 100 }));
    return res.json({ invoice: enrichInvoice(row), payments });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    try {
      const db = getDb();
      const body = req.body || {};
      const monthId = Number(body.month_id);
      const monthRow = await db.get('SELECT * FROM billing_months WHERE id = ?', [monthId]);
      if (!monthRow) {
        return res.status(400).json({ error: 'Valid billing month is required' });
      }
      const settings = await db.get('SELECT * FROM settings WHERE id = 1');

      let client = null;
      if (body.client_id) {
        client = await db.get('SELECT * FROM clients WHERE id = ?', [Number(body.client_id)]);
      }

      const clientName = String(body.client_name || client?.client_name || '').trim();
      if (!clientName) {
        return res.status(400).json({ error: 'Client name is required' });
      }

      const quantity = Number(body.quantity ?? 1);
      const ratePaise =
        body.rate !== undefined && body.rate !== ''
          ? rupeesToPaise(body.rate)
          : client?.monthly_retainer_paise ?? 0;
      const applyGst =
        body.apply_gst !== undefined ? Boolean(body.apply_gst) : Boolean(settings.gst_enabled) && Boolean(client?.apply_gst);
      const gstPercent =
        body.gst_percent !== undefined && body.gst_percent !== ''
          ? Number(body.gst_percent)
          : Number(settings.default_gst_percent || 0);

      const totals = calculateLineItemsTotals({
        lineItems: body.line_items,
        quantity,
        ratePaise,
        applyGst,
        gstPercent,
      });
      const lineItemsJson = totals.items ? JSON.stringify(totals.items) : '';
      const serviceSummary =
        totals.summaryDescription ||
        String(body.service_description ?? client?.service_description ?? '360° Digital Marketing Retainer').trim();
      const cycleDay = client?.billing_cycle_day || client?.payment_due_day || 1;
      const dueDay = client?.payment_due_day || cycleDay || 1;
      const maxDay = new Date(monthRow.year, monthRow.month, 0).getDate();
      const defaultDate = `${monthRow.year}-${String(monthRow.month).padStart(2, '0')}-${String(
        Math.min(cycleDay, maxDay)
      ).padStart(2, '0')}`;
      const invoiceDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body.invoice_date || ''))
        ? body.invoice_date
        : defaultDate;
      const defaultDue = `${monthRow.year}-${String(monthRow.month).padStart(2, '0')}-${String(
        Math.min(dueDay, maxDay)
      ).padStart(2, '0')}`;
      const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body.due_date || '')) ? body.due_date : defaultDue;
      const gracePeriod = Math.max(0, Number(body.grace_period ?? client?.grace_period ?? settings.default_grace_period ?? 3));

      const now = new Date().toISOString();
      const info = await db.run(
        `INSERT INTO invoices (
          month_id, client_id, invoice_number, generated_at,
          client_name, company_name, billing_address, client_gstin, client_email, client_phone,
          service_description, quantity, rate_paise, subtotal_paise,
          apply_gst, gst_percent, gst_amount_paise, total_amount_paise, amount_paid_paise,
          invoice_date, due_date, grace_period, actual_payment_date, notes, line_items_json, created_at, updated_at
        ) VALUES (?, ?, NULL, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, NULL, ?, ?, ?, ?)`,
        [
          monthId,
          client ? client.id : null,
          clientName,
          String(body.company_name ?? client?.company_name ?? '').trim(),
          String(body.billing_address ?? client?.billing_address ?? '').trim(),
          String(body.client_gstin ?? client?.gstin ?? '').trim().toUpperCase(),
          String(body.client_email ?? client?.email ?? '').trim(),
          String(body.phone ?? body.client_phone ?? client?.phone ?? '').trim(),
          serviceSummary,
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
          String(body.notes || '').trim(),
          lineItemsJson,
          now,
          now,
        ]
      );

      if (body.generate_now) {
        await assignInvoiceNumber(db, info.lastInsertRowid);
      }

      const created = await db.get(
        `SELECT i.*, bm.month_key, bm.label AS month_label
         FROM invoices i JOIN billing_months bm ON bm.id = i.month_id
         WHERE i.id = ?`,
        [info.lastInsertRowid]
      );

      return res.status(201).json({ invoice: enrichInvoice(created) });
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
  })
);

router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    try {
      const db = getDb();
      const existing = await db.get('SELECT * FROM invoices WHERE id = ?', [req.params.id]);
      if (!existing) {
        return res.status(404).json({ error: 'Invoice not found' });
      }
      const body = req.body || {};

      const clientName = String(body.client_name ?? existing.client_name).trim();
      if (!clientName) {
        return res.status(400).json({ error: 'Client name is required' });
      }

      const quantity = body.quantity !== undefined ? Number(body.quantity) : existing.quantity;
      const ratePaise = body.rate !== undefined ? rupeesToPaise(body.rate) : existing.rate_paise;
      const applyGst = body.apply_gst !== undefined ? Boolean(body.apply_gst) : Boolean(existing.apply_gst);
      const gstPercent = body.gst_percent !== undefined ? Number(body.gst_percent) : existing.gst_percent;
      const hasLineItemsPayload = Array.isArray(body.line_items);
      const totals = calculateLineItemsTotals({
        lineItems: hasLineItemsPayload ? body.line_items : null,
        quantity,
        ratePaise,
        applyGst,
        gstPercent,
      });
      const lineItemsJson = hasLineItemsPayload
        ? JSON.stringify(totals.items || [])
        : existing.line_items_json || '';
      const serviceSummary =
        totals.summaryDescription ||
        String(body.service_description ?? existing.service_description).trim();

      const invoiceDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body.invoice_date || ''))
        ? body.invoice_date
        : existing.invoice_date;
      const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body.due_date || ''))
        ? body.due_date
        : existing.due_date;
      const gracePeriod = Math.max(0, Number(body.grace_period ?? existing.grace_period));

      const now = new Date().toISOString();
      await db.run(
        `UPDATE invoices SET
          client_name = ?, company_name = ?, billing_address = ?, client_gstin = ?, client_email = ?, client_phone = ?,
          service_description = ?, quantity = ?, rate_paise = ?, subtotal_paise = ?,
          apply_gst = ?, gst_percent = ?, gst_amount_paise = ?, total_amount_paise = ?,
          invoice_date = ?, due_date = ?, grace_period = ?, notes = ?, line_items_json = ?, updated_at = ?
        WHERE id = ?`,
        [
          clientName,
          String(body.company_name ?? existing.company_name).trim(),
          String(body.billing_address ?? existing.billing_address).trim(),
          String(body.client_gstin ?? existing.client_gstin).trim().toUpperCase(),
          String(body.client_email ?? existing.client_email).trim(),
          String(body.client_phone ?? existing.client_phone).trim(),
          serviceSummary,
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
          String(body.notes ?? existing.notes).trim(),
          lineItemsJson,
          now,
          existing.id,
        ]
      );

      const updated = await db.get(
        `SELECT i.*, bm.month_key, bm.label AS month_label
         FROM invoices i JOIN billing_months bm ON bm.id = i.month_id
         WHERE i.id = ?`,
        [existing.id]
      );

      return res.json({ invoice: enrichInvoice(updated) });
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
  })
);

router.post(
  '/:id/generate',
  asyncHandler(async (req, res) => {
    try {
      const db = getDb();
      const { invoice, alreadyGenerated } = await assignInvoiceNumber(db, Number(req.params.id));
      const joined = await db.get(
        `SELECT i.*, bm.month_key, bm.label AS month_label
         FROM invoices i JOIN billing_months bm ON bm.id = i.month_id
         WHERE i.id = ?`,
        [invoice.id]
      );
      return res.json({ invoice: enrichInvoice(joined), alreadyGenerated });
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
  })
);

router.post(
  '/bulk-generate',
  asyncHandler(async (req, res) => {
    try {
      const db = getDb();
      const { month_id, invoice_ids } = req.body || {};
      let ids = [];
      if (Array.isArray(invoice_ids) && invoice_ids.length > 0) {
        ids = invoice_ids.map(Number).filter(Number.isInteger);
      } else if (month_id) {
        const rows = await db.all(
          'SELECT id FROM invoices WHERE month_id = ? ORDER BY due_date ASC, client_name ASC',
          [Number(month_id)]
        );
        ids = rows.map((r) => r.id);
      } else {
        return res.status(400).json({ error: 'Provide month_id or invoice_ids' });
      }

      const results = await assignInvoiceNumbersBulk(db, ids);
      const newlyGenerated = results.filter((r) => !r.alreadyGenerated).length;
      return res.json({
        total: results.length,
        newlyGenerated,
        alreadyGenerated: results.length - newlyGenerated,
        results,
      });
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const existing = await db.get('SELECT * FROM invoices WHERE id = ?', [req.params.id]);
    if (!existing) {
      return res.status(404).json({ error: 'Invoice not found' });
    }
    await db.run('DELETE FROM invoices WHERE id = ?', [existing.id]);
    return res.json({ deleted: true, id: existing.id });
  })
);

module.exports = router;
