const express = require('express');
const { getDb } = require('../db');
const { enrichInvoice, getTodayDateStr } = require('../services/statusEngine');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const { month_id, ref_date } = req.query;
    const referenceDate = /^\d{4}-\d{2}-\d{2}$/.test(String(ref_date || ''))
      ? String(ref_date)
      : getTodayDateStr();

    const monthsPromise = db.all('SELECT * FROM billing_months ORDER BY year ASC, month ASC');

    let selectedMonthId = month_id;
    let months = [];
    if (!selectedMonthId) {
      months = await monthsPromise;
      if (months.length > 0) {
        const currentKey = referenceDate.slice(0, 7);
        const match = months.find((m) => m.month_key === currentKey);
        selectedMonthId = match ? String(match.id) : String(months[0].id);
      }
    }

    let sql = `
      SELECT i.*, bm.month_key, bm.label AS month_label
      FROM invoices i
      JOIN billing_months bm ON bm.id = i.month_id
      WHERE 1=1
    `;
    const params = [];
    if (selectedMonthId && selectedMonthId !== 'all') {
      sql += ' AND i.month_id = ?';
      params.push(Number(selectedMonthId));
    }

    const [rows] = await Promise.all([db.all(sql, params), monthsPromise]);
    const invoices = rows.map((r) => enrichInvoice(r, referenceDate));

    let totalInvoicedPaise = 0;
    let totalReceivedPaise = 0;
    let totalOutstandingPaise = 0;
    let totalOverduePaise = 0;
    let totalUpcomingPaise = 0;

    let invoicesGenerated = 0;
    let invoicesPaid = 0;
    let invoicesPending = 0;
    let invoicesOverdue = 0;
    let invoicesUpcoming = 0;
    let invoicesPartiallyPaid = 0;

    for (const inv of invoices) {
      totalInvoicedPaise += Number(inv.total_amount_paise || 0);
      totalReceivedPaise += Number(inv.amount_paid_paise || 0);
      totalOutstandingPaise += Number(inv.remaining_balance_paise || 0);

      if (inv.invoice_number !== null && inv.invoice_number !== undefined) {
        invoicesGenerated += 1;
      }
      if (inv.is_paid) {
        invoicesPaid += 1;
      } else if (inv.is_overdue) {
        invoicesOverdue += 1;
        totalOverduePaise += Number(inv.remaining_balance_paise || 0);
      } else {
        invoicesPending += 1;
        if (inv.is_upcoming || inv.is_grace_period) {
          invoicesUpcoming += 1;
          totalUpcomingPaise += Number(inv.remaining_balance_paise || 0);
        }
      }
      if (inv.is_partially_paid) {
        invoicesPartiallyPaid += 1;
      }
    }

    const collectionPercentage =
      totalInvoicedPaise > 0 ? Math.round((totalReceivedPaise / totalInvoicedPaise) * 1000) / 10 : 0;

    return res.json({
      selected_month_id: selectedMonthId || 'all',
      reference_date: referenceDate,
      metrics: {
        total_invoiced: totalInvoicedPaise / 100,
        total_received: totalReceivedPaise / 100,
        total_outstanding: totalOutstandingPaise / 100,
        total_overdue: totalOverduePaise / 100,
        total_upcoming: totalUpcomingPaise / 100,
        invoices_total: invoices.length,
        invoices_generated: invoicesGenerated,
        invoices_paid: invoicesPaid,
        invoices_pending: invoicesPending,
        invoices_overdue: invoicesOverdue,
        invoices_upcoming: invoicesUpcoming,
        invoices_partially_paid: invoicesPartiallyPaid,
        collection_percentage: collectionPercentage,
      },
      invoices: invoices.slice(0, 10),
    });
  })
);

module.exports = router;
