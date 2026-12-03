import React, { useEffect, useState } from 'react';
import { Download, FileSpreadsheet, FileText, Calendar } from 'lucide-react';
import { apiRequest, downloadFile, formatDate, formatINR } from '../api/client';

export default function ReportsPage({ settings }) {
  const [months, setMonths] = useState([]);
  const [monthId, setMonthId] = useState('all');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState('');

  const symbol = settings?.currency_symbol || '₹';

  useEffect(() => {
    apiRequest('/api/months').then((res) => setMonths(res.months || [])).catch(() => {});
  }, []);

  useEffect(() => {
    loadReport();
  }, [monthId]);

  async function loadReport() {
    setLoading(true);
    try {
      const data = await apiRequest(`/api/reports?month_id=${monthId}`);
      setReport(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  async function handleExport(format) {
    setExporting(format);
    try {
      await downloadFile(
        `/api/reports/export?format=${format}&month_id=${monthId}`,
        {},
        `Digital_Amnik_Report.${format}`
      );
    } finally {
      setExporting('');
    }
  }

  const s = report?.summary || {};
  const delay = report?.delay_analysis || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Reports &amp; Analytics</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Monthly revenue, collection rates, client-wise receivables, and payment delay analysis.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-3 py-2">
            <Calendar className="h-4 w-4 text-slate-500" />
            <select
              value={monthId}
              onChange={(e) => setMonthId(e.target.value)}
              className="text-xs font-semibold text-slate-900 bg-transparent focus:outline-none"
            >
              <option value="all">All Months</option>
              {months.map((m) => (
                <option key={m.id} value={String(m.id)}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            disabled={Boolean(exporting)}
            onClick={() => handleExport('xlsx')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
            {exporting === 'xlsx' ? 'Exporting...' : 'Export Excel'}
          </button>
          <button
            type="button"
            disabled={Boolean(exporting)}
            onClick={() => handleExport('pdf')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white disabled:opacity-50"
          >
            <FileText className="h-3.5 w-3.5" />
            {exporting === 'pdf' ? 'Rendering PDF...' : 'Export PDF'}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          Loading analytics...
        </div>
      ) : (
        <>
          {/* Summary Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-3.5">
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-[11px] font-semibold uppercase text-slate-500">Generated</div>
              <div className="text-xl font-bold text-slate-900 tabular-nums mt-1.5">
                {s.total_invoices_generated ?? 0}{' '}
                <span className="text-xs font-normal text-slate-400">/ {s.total_invoices ?? 0}</span>
              </div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-[11px] font-semibold uppercase text-slate-500">Revenue Invoiced</div>
              <div className="text-xl font-bold text-slate-900 tabular-nums mt-1.5">
                {formatINR(s.total_revenue_invoiced, symbol)}
              </div>
            </div>
            <div className="bg-white rounded-xl border border-emerald-200 p-4">
              <div className="text-[11px] font-semibold uppercase text-emerald-700">Received</div>
              <div className="text-xl font-bold text-emerald-700 tabular-nums mt-1.5">
                {formatINR(s.total_payments_received, symbol)}
              </div>
            </div>
            <div className="bg-white rounded-xl border border-orange-200 p-4">
              <div className="text-[11px] font-semibold uppercase text-orange-700">Outstanding</div>
              <div className="text-xl font-bold text-orange-600 tabular-nums mt-1.5">
                {formatINR(s.outstanding_receivables, symbol)}
              </div>
            </div>
            <div className="bg-white rounded-xl border border-red-200 p-4">
              <div className="text-[11px] font-semibold uppercase text-red-700">Overdue</div>
              <div className="text-xl font-bold text-red-600 tabular-nums mt-1.5">
                {formatINR(s.overdue_receivables, symbol)}
              </div>
            </div>
            <div className="bg-white rounded-xl border border-blue-200 p-4">
              <div className="text-[11px] font-semibold uppercase text-blue-700">Collection Rate</div>
              <div className="text-xl font-bold text-blue-700 tabular-nums mt-1.5">{s.collection_rate ?? 0}%</div>
            </div>
          </div>

          {/* Monthly Breakdown */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 font-semibold text-sm text-slate-900">
              Month-Wise Revenue &amp; Collection Breakdown
            </div>
            <div className="md:hidden divide-y divide-slate-100 text-xs tabular-nums">
              {(report?.monthly_breakdown || []).map((m) => (
                <div key={m.month_id} className="p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 text-sm">{m.label}</span>
                    <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-bold">
                      {m.collection_rate}%
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-slate-600">
                    <div>
                      Invoiced: <strong className="text-slate-900">{formatINR(m.revenue_invoiced, symbol)}</strong>
                    </div>
                    <div>
                      Received:{' '}
                      <strong className="text-emerald-700">{formatINR(m.payments_received, symbol)}</strong>
                    </div>
                    <div>
                      Outstanding: <strong className="text-orange-600">{formatINR(m.outstanding, symbol)}</strong>
                    </div>
                    <div>
                      Overdue: <strong className="text-red-600">{formatINR(m.overdue, symbol)}</strong>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Generated: {m.generated_invoices} / {m.total_invoices} invoices
                  </div>
                </div>
              ))}
            </div>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                    <th className="py-2.5 px-4">Month</th>
                    <th className="py-2.5 px-4 text-right">Generated</th>
                    <th className="py-2.5 px-4 text-right">Invoiced</th>
                    <th className="py-2.5 px-4 text-right">Received</th>
                    <th className="py-2.5 px-4 text-right">Outstanding</th>
                    <th className="py-2.5 px-4 text-right">Overdue</th>
                    <th className="py-2.5 px-4 text-right">Collection %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {(report?.monthly_breakdown || []).map((m) => (
                    <tr key={m.month_id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-semibold text-slate-900">{m.label}</td>
                      <td className="py-3 px-4 text-right text-slate-600">
                        {m.generated_invoices} / {m.total_invoices}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold">{formatINR(m.revenue_invoiced, symbol)}</td>
                      <td className="py-3 px-4 text-right text-emerald-700 font-semibold">
                        {formatINR(m.payments_received, symbol)}
                      </td>
                      <td className="py-3 px-4 text-right text-orange-600 font-semibold">
                        {formatINR(m.outstanding, symbol)}
                      </td>
                      <td className="py-3 px-4 text-right text-red-600 font-semibold">
                        {formatINR(m.overdue, symbol)}
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-slate-900">{m.collection_rate}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Client-Wise & Delay Analysis */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 font-semibold text-sm text-slate-900">
                Client-Wise Outstanding Balances
              </div>
              <div className="md:hidden divide-y divide-slate-100 text-xs tabular-nums">
                {(report?.client_outstanding || []).length === 0 ? (
                  <div className="py-6 text-center text-slate-500">No client invoice data in this scope.</div>
                ) : (
                  report.client_outstanding.map((c, idx) => (
                    <div key={idx} className="p-4 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 text-sm truncate">{c.client_name}</div>
                          {c.company_name && <div className="text-slate-500 truncate">{c.company_name}</div>}
                        </div>
                        <span className="font-bold text-orange-600 text-sm shrink-0">
                          {formatINR(c.outstanding_amount, symbol)}
                        </span>
                      </div>
                      <div className="flex justify-between text-slate-500">
                        <span>Invoiced: {formatINR(c.total_invoiced, symbol)}</span>
                        <span className="text-emerald-700">Received: {formatINR(c.total_received, symbol)}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                      <th className="py-2.5 px-4">Client</th>
                      <th className="py-2.5 px-4 text-right">Invoiced</th>
                      <th className="py-2.5 px-4 text-right">Received</th>
                      <th className="py-2.5 px-4 text-right">Outstanding</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {(report?.client_outstanding || []).length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-6 text-center text-slate-500">
                          No client invoice data in this scope.
                        </td>
                      </tr>
                    ) : (
                      report.client_outstanding.map((c, idx) => (
                        <tr key={idx} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900">{c.client_name}</div>
                            {c.company_name && <div className="text-slate-500">{c.company_name}</div>}
                          </td>
                          <td className="py-3 px-4 text-right">{formatINR(c.total_invoiced, symbol)}</td>
                          <td className="py-3 px-4 text-right text-emerald-700">
                            {formatINR(c.total_received, symbol)}
                          </td>
                          <td className="py-3 px-4 text-right font-bold text-orange-600">
                            {formatINR(c.outstanding_amount, symbol)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold text-sm text-slate-900">Payment Delay Analysis</h2>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                  Avg Delay: {delay.average_delay_days ?? 0} days
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center text-xs">
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
                  <div className="font-bold text-lg text-emerald-700">{delay.on_time_paid ?? 0}</div>
                  <div className="text-emerald-800">On Time</div>
                </div>
                <div className="p-3 rounded-lg bg-orange-50 border border-orange-200">
                  <div className="font-bold text-lg text-orange-700">{delay.grace_period_paid ?? 0}</div>
                  <div className="text-orange-800">Grace Paid</div>
                </div>
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200">
                  <div className="font-bold text-lg text-amber-700">{delay.late_paid ?? 0}</div>
                  <div className="text-amber-800">Late Paid</div>
                </div>
                <div className="p-3 rounded-lg bg-red-50 border border-red-200">
                  <div className="font-bold text-lg text-red-700">{delay.overdue_unpaid ?? 0}</div>
                  <div className="text-red-800">Overdue Unpaid</div>
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                      <th className="py-2 px-3">Client / Inv #</th>
                      <th className="py-2 px-3">Due</th>
                      <th className="py-2 px-3 text-right">Delay</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(delay.delayed_invoices || []).length === 0 ? (
                      <tr>
                        <td colSpan={3} className="py-5 text-center text-slate-500">
                          No delayed or overdue invoices!
                        </td>
                      </tr>
                    ) : (
                      delay.delayed_invoices.slice(0, 8).map((d) => (
                        <tr key={d.id}>
                          <td className="py-2.5 px-3">
                            <span className="font-semibold text-slate-900">{d.client_name}</span>{' '}
                            <span className="text-slate-400">
                              ({d.invoice_number ? `#${d.invoice_number}` : 'Draft'})
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-slate-600">{formatDate(d.due_date)}</td>
                          <td className="py-2.5 px-3 text-right font-bold text-red-600">{d.delay_days}d</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
