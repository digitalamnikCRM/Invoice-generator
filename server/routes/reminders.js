const express = require('express');
const { getDb } = require('../db');
const { enrichInvoice, diffDays, formatDisplayDate, getTodayDateStr } = require('../services/statusEngine');
const { formatINR } = require('../services/money');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

function normalizeWhatsAppPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  return digits;
}

function buildReminderMessage(inv, settings) {
  const prefix = settings.invoice_prefix !== undefined ? String(settings.invoice_prefix) : '';
  const invNum =
    inv.invoice_number !== null && inv.invoice_number !== undefined
      ? `${prefix}${inv.invoice_number}`
      : `Draft-${inv.id}`;
  const amountText = formatINR(inv.remaining_balance_paise, settings.currency_symbol || '₹').replace(/^₹/, '');
  const dueText = formatDisplayDate(inv.due_date);
  const bizName = settings.business_name || 'Digital Amnik';
  return `Hi ${inv.client_name}, this is a friendly reminder regarding Invoice #${invNum} for ₹${amountText}. The payment was due on ${dueText}. Kindly let us know when we can expect the payment. Thank you – ${bizName}.`;
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const settings = await db.get('SELECT * FROM settings WHERE id = 1');
    const referenceDate = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.ref_date || ''))
      ? String(req.query.ref_date)
      : getTodayDateStr();

    const rows = await db.all(
      `SELECT i.*, bm.month_key, bm.label AS month_label
       FROM invoices i
       JOIN billing_months bm ON bm.id = i.month_id
       ORDER BY i.due_date ASC, i.client_name ASC`
    );

    const openInvoices = rows
      .map((r) => enrichInvoice(r, referenceDate))
      .filter((inv) => !inv.is_paid && inv.remaining_balance_paise > 0)
      .map((inv) => {
        const daysUntilDue = diffDays(inv.due_date, referenceDate);
        const whatsappPhone = normalizeWhatsAppPhone(inv.client_phone);
        const message = buildReminderMessage(inv, settings);
        return {
          ...inv,
          days_until_due: daysUntilDue,
          whatsapp_phone: whatsappPhone,
          suggested_message: message,
        };
      });

    const dueToday = openInvoices.filter((i) => i.days_until_due === 0);
    const dueTomorrow = openInvoices.filter((i) => i.days_until_due === 1);
    const dueWithin3Days = openInvoices.filter((i) => i.days_until_due >= 0 && i.days_until_due <= 3);
    const overdue = openInvoices.filter((i) => i.is_overdue);

    const clientMap = new Map();
    for (const inv of openInvoices) {
      const key = inv.client_id ? `c_${inv.client_id}` : `n_${inv.client_name.toLowerCase()}`;
      if (!clientMap.has(key)) {
        clientMap.set(key, {
          key,
          client_name: inv.client_name,
          company_name: inv.company_name,
          client_phone: inv.client_phone,
          whatsapp_phone: inv.whatsapp_phone,
          client_email: inv.client_email,
          invoice_count: 0,
          outstanding_paise: 0,
          overdue_paise: 0,
          invoices: [],
        });
      }
      const entry = clientMap.get(key);
      entry.invoice_count += 1;
      entry.outstanding_paise += inv.remaining_balance_paise;
      if (inv.is_overdue) entry.overdue_paise += inv.remaining_balance_paise;
      entry.invoices.push(inv);
    }

    const outstandingClients = Array.from(clientMap.values())
      .map((c) => ({
        ...c,
        outstanding_amount: c.outstanding_paise / 100,
        overdue_amount: c.overdue_paise / 100,
      }))
      .sort((a, b) => b.outstanding_paise - a.outstanding_paise);

    return res.json({
      reference_date: referenceDate,
      counts: {
        due_today: dueToday.length,
        due_tomorrow: dueTomorrow.length,
        due_within_3_days: dueWithin3Days.length,
        overdue: overdue.length,
        outstanding_clients: outstandingClients.length,
        total_open: openInvoices.length,
      },
      due_today: dueToday,
      due_tomorrow: dueTomorrow,
      due_within_3_days: dueWithin3Days,
      overdue,
      outstanding_clients: outstandingClients,
      all_open: openInvoices,
    });
  })
);

module.exports = router;
