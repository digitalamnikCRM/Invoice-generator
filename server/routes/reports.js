const express = require('express');
const XLSX = require('xlsx');
const { getDb } = require('../db');
const { enrichInvoice, formatDisplayDate, getTodayDateStr } = require('../services/statusEngine');
const { formatINRFixed } = require('../services/money');
const { escapeHtml } = require('../services/invoiceTemplate');
const { htmlToPdfBuffer } = require('../services/renderer');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

async function buildReportData(db, monthId = 'all', refDate = null) {
  const referenceDate = refDate || getTodayDateStr();
  const months = await db.all('SELECT * FROM billing_months ORDER BY year ASC, month ASC');
  const allRaw = await db.all(
    `SELECT i.*, bm.month_key, bm.label AS month_label
     FROM invoices i JOIN billing_months bm ON bm.id = i.month_id
     ORDER BY bm.year ASC, bm.month ASC, i.due_date ASC`
  );
  const allEnriched = allRaw.map((r) => enrichInvoice(r, referenceDate));

  const scoped =
    monthId && monthId !== 'all'
      ? allEnriched.filter((i) => String(i.month_id) === String(monthId))
      : allEnriched;

  let totalInvoicedPaise = 0;
  let totalReceivedPaise = 0;
  let outstandingPaise = 0;
  let overduePaise = 0;
  let generatedCount = 0;

  let onTimeCount = 0;
  let gracePaidCount = 0;
  let latePaidCount = 0;
  let overdueUnpaidCount = 0;
  let delaySum = 0;
  let delayedCount = 0;

  const clientAgg = new Map();
  const delayedList = [];

  for (const inv of scoped) {
    totalInvoicedPaise += Number(inv.total_amount_paise);
    totalReceivedPaise += Number(inv.amount_paid_paise);
    outstandingPaise += Number(inv.remaining_balance_paise);
    if (inv.invoice_number !== null && inv.invoice_number !== undefined) generatedCount += 1;
    if (inv.is_overdue) {
      overduePaise += Number(inv.remaining_balance_paise);
      overdueUnpaidCount += 1;
    }

    if (inv.is_paid) {
      if (inv.paid_in_grace_period) {
        gracePaidCount += 1;
      } else if (inv.delay_days > 0) {
        latePaidCount += 1;
      } else {
        onTimeCount += 1;
      }
    }

    if (inv.delay_days > 0) {
      delaySum += inv.delay_days;
      delayedCount += 1;
      delayedList.push({
        id: inv.id,
        invoice_number: inv.invoice_number,
        client_name: inv.client_name,
        company_name: inv.company_name,
        month_label: inv.month_label,
        due_date: inv.due_date,
        actual_payment_date: inv.actual_payment_date,
        delay_days: inv.delay_days,
        total_amount: inv.total_amount,
        remaining_balance: inv.remaining_balance,
        badge_label: inv.badge_label,
        status_color: inv.status_color,
      });
    }

    const cKey = inv.client_id ? `c_${inv.client_id}` : `n_${inv.client_name.toLowerCase()}`;
    if (!clientAgg.has(cKey)) {
      clientAgg.set(cKey, {
        client_name: inv.client_name,
        company_name: inv.company_name,
        invoice_count: 0,
        total_invoiced_paise: 0,
        total_received_paise: 0,
        outstanding_paise: 0,
        overdue_paise: 0,
      });
    }
    const c = clientAgg.get(cKey);
    c.invoice_count += 1;
    c.total_invoiced_paise += Number(inv.total_amount_paise);
    c.total_received_paise += Number(inv.amount_paid_paise);
    c.outstanding_paise += Number(inv.remaining_balance_paise);
    if (inv.is_overdue) c.overdue_paise += Number(inv.remaining_balance_paise);
  }

  const monthlyBreakdown = months.map((m) => {
    const items = allEnriched.filter((i) => i.month_id === m.id);
    const invoiced = items.reduce((s, i) => s + Number(i.total_amount_paise), 0);
    const received = items.reduce((s, i) => s + Number(i.amount_paid_paise), 0);
    const outstanding = items.reduce((s, i) => s + Number(i.remaining_balance_paise), 0);
    const overdue = items
      .filter((i) => i.is_overdue)
      .reduce((s, i) => s + Number(i.remaining_balance_paise), 0);
    const generated = items.filter((i) => i.invoice_number !== null && i.invoice_number !== undefined).length;
    return {
      month_id: m.id,
      month_key: m.month_key,
      label: m.label,
      total_invoices: items.length,
      generated_invoices: generated,
      revenue_invoiced: invoiced / 100,
      payments_received: received / 100,
      outstanding: outstanding / 100,
      overdue: overdue / 100,
      collection_rate: invoiced > 0 ? Math.round((received / invoiced) * 1000) / 10 : 0,
    };
  });

  const clientOutstanding = Array.from(clientAgg.values())
    .map((c) => ({
      ...c,
      total_invoiced: c.total_invoiced_paise / 100,
      total_received: c.total_received_paise / 100,
      outstanding_amount: c.outstanding_paise / 100,
      overdue_amount: c.overdue_paise / 100,
    }))
    .sort((a, b) => b.outstanding_paise - a.outstanding_paise);

  const collectionRate =
    totalInvoicedPaise > 0 ? Math.round((totalReceivedPaise / totalInvoicedPaise) * 1000) / 10 : 0;

  return {
    scope_label:
      monthId && monthId !== 'all'
        ? months.find((m) => String(m.id) === String(monthId))?.label || 'Selected Month'
        : 'All Months',
    reference_date: referenceDate,
    summary: {
      total_invoices: scoped.length,
      total_invoices_generated: generatedCount,
      total_revenue_invoiced: totalInvoicedPaise / 100,
      total_payments_received: totalReceivedPaise / 100,
      outstanding_receivables: outstandingPaise / 100,
      overdue_receivables: overduePaise / 100,
      collection_rate: collectionRate,
    },
    delay_analysis: {
      on_time_paid: onTimeCount,
      grace_period_paid: gracePaidCount,
      late_paid: latePaidCount,
      overdue_unpaid: overdueUnpaidCount,
      average_delay_days: delayedCount > 0 ? Math.round((delaySum / delayedCount) * 10) / 10 : 0,
      delayed_invoices: delayedList.sort((a, b) => b.delay_days - a.delay_days),
    },
    client_outstanding: clientOutstanding,
    monthly_breakdown: monthlyBreakdown,
    invoices: scoped,
  };
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const { month_id = 'all', ref_date } = req.query;
    const referenceDate = /^\d{4}-\d{2}-\d{2}$/.test(String(ref_date || '')) ? String(ref_date) : null;
    const report = await buildReportData(db, month_id, referenceDate);
    return res.json(report);
  })
);

router.get(
  '/export',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const { format = 'xlsx', month_id = 'all' } = req.query;
    const settings = await db.get('SELECT * FROM settings WHERE id = 1');
    const report = await buildReportData(db, month_id);
    const symbol = settings.currency_symbol || '₹';

    if (format === 'pdf') {
      const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8" />
<style>
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; padding: 32px; font-size: 12px; }
  h1 { font-size: 22px; margin: 0 0 4px; color: #0f172a; }
  .sub { color: #64748b; margin-bottom: 20px; font-size: 12px; }
  .kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 24px; }
  .kpi { border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; background: #f8fafc; }
  .kpi-label { font-size: 10px; text-transform: uppercase; color: #64748b; font-weight: 700; }
  .kpi-val { font-size: 18px; font-weight: 800; margin-top: 4px; color: #0f172a; }
  h2 { font-size: 14px; margin: 22px 0 8px; border-bottom: 2px solid #0f172a; padding-bottom: 4px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
  th { background: #0f172a; color: #fff; text-align: left; padding: 8px; font-size: 10.5px; text-transform: uppercase; }
  td { padding: 7px 8px; border-bottom: 1px solid #e2e8f0; font-size: 11px; }
  .num { text-align: right; }
</style>
</head>
<body>
  <h1>${escapeHtml(settings.business_name || 'Digital Amnik')} — Financial & Receivables Report</h1>
  <div class="sub">Scope: ${escapeHtml(report.scope_label)} • Generated on ${escapeHtml(formatDisplayDate(report.reference_date))}</div>
  <div class="kpis">
    <div class="kpi"><div class="kpi-label">Revenue Invoiced</div><div class="kpi-val">${escapeHtml(formatINRFixed(report.summary.total_revenue_invoiced * 100, symbol))}</div></div>
    <div class="kpi"><div class="kpi-label">Payments Received</div><div class="kpi-val" style="color:#15803d">${escapeHtml(formatINRFixed(report.summary.total_payments_received * 100, symbol))}</div></div>
    <div class="kpi"><div class="kpi-label">Collection Rate</div><div class="kpi-val">${report.summary.collection_rate}%</div></div>
    <div class="kpi"><div class="kpi-label">Outstanding Receivables</div><div class="kpi-val" style="color:#c2410c">${escapeHtml(formatINRFixed(report.summary.outstanding_receivables * 100, symbol))}</div></div>
    <div class="kpi"><div class="kpi-label">Overdue Receivables</div><div class="kpi-val" style="color:#b91c1c">${escapeHtml(formatINRFixed(report.summary.overdue_receivables * 100, symbol))}</div></div>
    <div class="kpi"><div class="kpi-label">Invoices Generated</div><div class="kpi-val">${report.summary.total_invoices_generated} / ${report.summary.total_invoices}</div></div>
  </div>

  <h2>Monthly Breakdown</h2>
  <table>
    <thead><tr><th>Month</th><th class="num">Generated</th><th class="num">Invoiced</th><th class="num">Received</th><th class="num">Outstanding</th><th class="num">Overdue</th><th class="num">Rate</th></tr></thead>
    <tbody>
      ${report.monthly_breakdown
        .map(
          (m) => `<tr>
            <td>${escapeHtml(m.label)}</td>
            <td class="num">${m.generated_invoices} / ${m.total_invoices}</td>
            <td class="num">${escapeHtml(formatINRFixed(m.revenue_invoiced * 100, symbol))}</td>
            <td class="num">${escapeHtml(formatINRFixed(m.payments_received * 100, symbol))}</td>
            <td class="num">${escapeHtml(formatINRFixed(m.outstanding * 100, symbol))}</td>
            <td class="num">${escapeHtml(formatINRFixed(m.overdue * 100, symbol))}</td>
            <td class="num">${m.collection_rate}%</td>
          </tr>`
        )
        .join('')}
    </tbody>
  </table>

  <h2>Client-Wise Receivables</h2>
  <table>
    <thead><tr><th>Client</th><th>Company</th><th class="num">Invoices</th><th class="num">Invoiced</th><th class="num">Received</th><th class="num">Outstanding</th><th class="num">Overdue</th></tr></thead>
    <tbody>
      ${report.client_outstanding
        .map(
          (c) => `<tr>
            <td>${escapeHtml(c.client_name)}</td>
            <td>${escapeHtml(c.company_name || '-')}</td>
            <td class="num">${c.invoice_count}</td>
            <td class="num">${escapeHtml(formatINRFixed(c.total_invoiced_paise, symbol))}</td>
            <td class="num">${escapeHtml(formatINRFixed(c.total_received_paise, symbol))}</td>
            <td class="num">${escapeHtml(formatINRFixed(c.outstanding_paise, symbol))}</td>
            <td class="num">${escapeHtml(formatINRFixed(c.overdue_paise, symbol))}</td>
          </tr>`
        )
        .join('')}
    </tbody>
  </table>
</body>
</html>`;
      try {
        const pdf = await htmlToPdfBuffer(html, { margin: { top: '8mm', bottom: '8mm', left: '8mm', right: '8mm' } });
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', 'attachment; filename="Digital_Amnik_Report.pdf"');
        return res.send(pdf);
      } catch (err) {
        return res.status(500).json({ error: `Failed to export PDF report: ${err.message}` });
      }
    }

    const wb = XLSX.utils.book_new();
    const summaryRows = [
      { Metric: 'Scope', Value: report.scope_label },
      { Metric: 'Total Invoices', Value: report.summary.total_invoices },
      { Metric: 'Invoices Generated', Value: report.summary.total_invoices_generated },
      { Metric: 'Total Revenue Invoiced', Value: report.summary.total_revenue_invoiced },
      { Metric: 'Total Payments Received', Value: report.summary.total_payments_received },
      { Metric: 'Outstanding Receivables', Value: report.summary.outstanding_receivables },
      { Metric: 'Overdue Receivables', Value: report.summary.overdue_receivables },
      { Metric: 'Collection Rate (%)', Value: report.summary.collection_rate },
      { Metric: 'Average Payment Delay (Days)', Value: report.delay_analysis.average_delay_days },
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Summary');

    const monthRows = report.monthly_breakdown.map((m) => ({
      Month: m.label,
      'Total Invoices': m.total_invoices,
      'Invoices Generated': m.generated_invoices,
      'Revenue Invoiced': m.revenue_invoiced,
      'Payments Received': m.payments_received,
      Outstanding: m.outstanding,
      Overdue: m.overdue,
      'Collection Rate (%)': m.collection_rate,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(monthRows), 'Monthly Breakdown');

    const clientRows = report.client_outstanding.map((c) => ({
      'Client Name': c.client_name,
      Company: c.company_name,
      Invoices: c.invoice_count,
      'Total Invoiced': c.total_invoiced,
      'Total Received': c.total_received,
      Outstanding: c.outstanding_amount,
      Overdue: c.overdue_amount,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(clientRows), 'Client Outstanding');

    const delayRows = report.delay_analysis.delayed_invoices.map((d) => ({
      'Invoice #': d.invoice_number ?? 'Draft',
      Client: d.client_name,
      Month: d.month_label,
      'Due Date': d.due_date,
      'Paid Date': d.actual_payment_date || 'Pending',
      'Delay Days': d.delay_days,
      Amount: d.total_amount,
      Remaining: d.remaining_balance,
      Status: d.badge_label,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(delayRows), 'Delay Analysis');

    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="Digital_Amnik_Report.xlsx"');
    return res.send(buf);
  })
);

module.exports = router;
