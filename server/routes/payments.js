const express = require('express');
const { getDb } = require('../db');
const { rupeesToPaise, paiseToRupees } = require('../services/money');
const { enrichInvoice, getTodayDateStr } = require('../services/statusEngine');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

const VALID_MODES = new Set(['Bank Transfer', 'UPI', 'Cash', 'Other']);

router.get(
  '/invoice/:invoiceId',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const payments = (
      await db.all('SELECT * FROM payments WHERE invoice_id = ? ORDER BY payment_date DESC, id DESC', [
        req.params.invoiceId,
      ])
    ).map((p) => ({
      ...p,
      amount: paiseToRupees(p.amount_paise),
    }));
    return res.json({ payments });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    try {
      const db = getDb();
      const body = req.body || {};
      const invoiceId = Number(body.invoice_id);
      const paymentDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body.payment_date || ''))
        ? body.payment_date
        : getTodayDateStr();
      const amountPaise = rupeesToPaise(body.amount);
      const paymentMode = VALID_MODES.has(body.payment_mode) ? body.payment_mode : 'Bank Transfer';
      const transactionRef = String(body.transaction_ref || '').trim();
      const notes = String(body.notes || '').trim();

      if (!Number.isInteger(invoiceId)) {
        return res.status(400).json({ error: 'Valid invoice_id is required' });
      }
      if (amountPaise <= 0) {
        return res.status(400).json({ error: 'Amount received must be greater than 0' });
      }

      const result = await db.transaction(async (tx) => {
        const inv = await tx.get('SELECT * FROM invoices WHERE id = ?', [invoiceId]);
        if (!inv) {
          throw new Error('Invoice not found');
        }

        const remaining = Math.max(0, Number(inv.total_amount_paise) - Number(inv.amount_paid_paise));
        if (remaining <= 0) {
          throw new Error('This invoice is already fully paid');
        }
        if (amountPaise > remaining) {
          throw new Error(
            `Payment exceeds remaining balance of ₹${paiseToRupees(remaining).toLocaleString('en-IN')}`
          );
        }

        const now = new Date().toISOString();
        const payInfo = await tx.run(
          `INSERT INTO payments (invoice_id, payment_date, amount_paise, payment_mode, transaction_ref, notes, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [invoiceId, paymentDate, amountPaise, paymentMode, transactionRef, notes, now]
        );

        const sumRow = await tx.get(
          'SELECT COALESCE(SUM(amount_paise), 0) AS total_paid, MAX(payment_date) AS latest_date FROM payments WHERE invoice_id = ?',
          [invoiceId]
        );

        const newPaidPaise = Number(sumRow.total_paid || 0);
        const isNowPaid = newPaidPaise >= Number(inv.total_amount_paise);
        const actualPaymentDate = isNowPaid ? sumRow.latest_date : inv.actual_payment_date;

        await tx.run('UPDATE invoices SET amount_paid_paise = ?, actual_payment_date = ?, updated_at = ? WHERE id = ?', [
          newPaidPaise,
          actualPaymentDate,
          now,
          invoiceId,
        ]);

        const updatedInv = await tx.get(
          `SELECT i.*, bm.month_key, bm.label AS month_label
           FROM invoices i JOIN billing_months bm ON bm.id = i.month_id
           WHERE i.id = ?`,
          [invoiceId]
        );
        const createdPayment = await tx.get('SELECT * FROM payments WHERE id = ?', [payInfo.lastInsertRowid]);

        return {
          payment: { ...createdPayment, amount: paiseToRupees(createdPayment.amount_paise) },
          invoice: enrichInvoice(updatedInv),
        };
      });

      return res.status(201).json(result);
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    try {
      const db = getDb();
      const result = await db.transaction(async (tx) => {
        const payment = await tx.get('SELECT * FROM payments WHERE id = ?', [req.params.id]);
        if (!payment) {
          throw new Error('Payment record not found');
        }
        await tx.run('DELETE FROM payments WHERE id = ?', [payment.id]);

        const inv = await tx.get('SELECT * FROM invoices WHERE id = ?', [payment.invoice_id]);
        const sumRow = await tx.get(
          'SELECT COALESCE(SUM(amount_paise), 0) AS total_paid, MAX(payment_date) AS latest_date FROM payments WHERE invoice_id = ?',
          [payment.invoice_id]
        );

        const newPaidPaise = Number(sumRow.total_paid || 0);
        const actualPaymentDate = newPaidPaise >= Number(inv.total_amount_paise) ? sumRow.latest_date : null;

        await tx.run(
          'UPDATE invoices SET amount_paid_paise = ?, actual_payment_date = ?, updated_at = ? WHERE id = ?',
          [newPaidPaise, actualPaymentDate, new Date().toISOString(), payment.invoice_id]
        );

        const updatedInv = await tx.get(
          `SELECT i.*, bm.month_key, bm.label AS month_label
           FROM invoices i JOIN billing_months bm ON bm.id = i.month_id
           WHERE i.id = ?`,
          [payment.invoice_id]
        );

        return { deleted: true, invoice: enrichInvoice(updatedInv) };
      });

      return res.json(result);
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
  })
);

module.exports = router;
