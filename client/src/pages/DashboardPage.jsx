import React, { useEffect, useState } from 'react';
import {
  IndianRupee,
  CheckCircle2,
  Clock,
  AlertCircle,
  FileCheck2,
  Percent,
  ArrowRight,
  Calendar,
  Wallet,
} from 'lucide-react';
import { apiRequest, formatDate, formatINR } from '../api/client';
import StatusBadge from '../components/StatusBadge';

export default function DashboardPage({ settings, onNavigateToMonth, onSwitchToExpenses }) {
  const [months, setMonths] = useState([]);
  const [selectedMonthId, setSelectedMonthId] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const symbol = settings?.currency_symbol || '₹';

  useEffect(() => {
    apiRequest('/api/months').then((mRes) => setMonths(mRes.months || [])).catch(() => {});
  }, []);

  useEffect(() => {
    loadDashboard(selectedMonthId);
  }, [selectedMonthId]);

  async function loadDashboard(monthId) {
    setLoading(true);
    try {
      const dRes = await apiRequest(`/api/dashboard${monthId ? `?month_id=${monthId}` : ''}`);
      setData(dRes);
      if (!monthId && dRes.selected_month_id) {
        setSelectedMonthId(String(dRes.selected_month_id));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  const m = data?.metrics || {
    total_invoiced: 0,
    total_received: 0,
    total_outstanding: 0,
    total_overdue: 0,
    invoices_total: 0,
    invoices_generated: 0,
    invoices_paid: 0,
    invoices_pending: 0,
    invoices_overdue: 0,
    collection_percentage: 0,
  };

  return (
    <div className="space-y-6">
      {/* Header & Month Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Dashboard</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Real-time monthly billing, collections, and payment status overview for{' '}
            {settings?.business_name || 'Digital Amnik'}.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 w-full sm:w-auto">
          <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-3 py-2 shadow-sm w-full sm:w-auto">
            <Calendar className="h-4 w-4 text-slate-500 shrink-0" />
            <select
              value={selectedMonthId}
              onChange={(e) => setSelectedMonthId(e.target.value)}
              className="text-sm font-semibold text-slate-900 bg-transparent focus:outline-none w-full"
            >
              <option value="all">All Months</option>
              {months.map((mo) => (
                <option key={mo.id} value={String(mo.id)}>
                  {mo.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => onNavigateToMonth(selectedMonthId !== 'all' ? selectedMonthId : months[0]?.id)}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold shadow-sm w-full sm:w-auto"
          >
            Manage Invoices
            <ArrowRight className="h-4 w-4" />
          </button>

          {onSwitchToExpenses && (
            <button
              type="button"
              onClick={onSwitchToExpenses}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-semibold shadow-sm w-full sm:w-auto"
            >
              <Wallet className="h-4 w-4 text-orange-600" />
              Expenses Dashboard
            </button>
          )}
        </div>
      </div>

      {/* Monthly Quick Tabs */}
      {months.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedMonthId('all')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors border ${
              selectedMonthId === 'all'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
            }`}
          >
            All Months
          </button>
          {months.map((mo) => (
            <button
              key={mo.id}
              type="button"
              onClick={() => setSelectedMonthId(String(mo.id))}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors border ${
                String(selectedMonthId) === String(mo.id)
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {mo.label}
              <span className="ml-1.5 opacity-75">({mo.invoice_count})</span>
            </button>
          ))}
        </div>
      )}

      {/* Primary Financial Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Monthly Invoice
            </span>
            <div className="p-2 rounded-lg bg-blue-50 text-blue-600">
              <IndianRupee className="h-4 w-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-slate-900 tabular-nums mt-3">
            {formatINR(m.total_invoiced, symbol)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {m.invoices_total} client billing{m.invoices_total === 1 ? '' : 's'}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-emerald-200 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
              Amount Received
            </span>
            <div className="p-2 rounded-lg bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-emerald-700 tabular-nums mt-3">
            {formatINR(m.total_received, symbol)}
          </div>
          <div className="text-xs text-emerald-600 mt-1">
            {m.invoices_paid} paid invoice{m.invoices_paid === 1 ? '' : 's'}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-orange-200 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-orange-700">
              Outstanding Amount
            </span>
            <div className="p-2 rounded-lg bg-orange-50 text-orange-600">
              <Clock className="h-4 w-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-orange-600 tabular-nums mt-3">
            {formatINR(m.total_outstanding, symbol)}
          </div>
          <div className="text-xs text-orange-600 mt-1">
            {m.invoices_pending} pending / upcoming
          </div>
        </div>

        <div className="bg-white rounded-xl border border-red-200 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-red-700">
              Overdue Amount
            </span>
            <div className="p-2 rounded-lg bg-red-50 text-red-600">
              <AlertCircle className="h-4 w-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-red-600 tabular-nums mt-3">
            {formatINR(m.total_overdue, symbol)}
          </div>
          <div className="text-xs text-red-600 mt-1">
            {m.invoices_overdue} overdue invoice{m.invoices_overdue === 1 ? '' : 's'}
          </div>
        </div>
      </div>

      {/* Secondary Count & Collection Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <FileCheck2 className="h-3.5 w-3.5 text-blue-600" />
            Invoices Generated
          </div>
          <div className="text-xl font-bold text-slate-900 tabular-nums mt-2">
            {m.invoices_generated}{' '}
            <span className="text-xs font-normal text-slate-400">/ {m.invoices_total}</span>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs font-semibold text-emerald-700">Invoices Paid</div>
          <div className="text-xl font-bold text-emerald-700 tabular-nums mt-2">{m.invoices_paid}</div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs font-semibold text-orange-700">Invoices Pending</div>
          <div className="text-xl font-bold text-orange-600 tabular-nums mt-2">{m.invoices_pending}</div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs font-semibold text-red-700">Overdue Invoices</div>
          <div className="text-xl font-bold text-red-600 tabular-nums mt-2">{m.invoices_overdue}</div>
        </div>

        <div className="col-span-2 sm:col-span-1 bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
            <Percent className="h-3.5 w-3.5 text-blue-600" />
            Collection Rate
          </div>
          <div className="text-xl font-bold text-slate-900 tabular-nums mt-2">
            {m.collection_percentage}%
          </div>
          <div className="w-full h-1.5 bg-slate-100 rounded-full mt-2 overflow-hidden">
            <div
              className="h-full bg-emerald-500 rounded-full transition-all"
              style={{ width: `${Math.min(100, m.collection_percentage)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Status Legend + Recent Invoices Table */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="font-semibold text-slate-900 text-sm">Month Invoice Snapshot</h2>
            <button
              type="button"
              onClick={() => onNavigateToMonth(selectedMonthId !== 'all' ? selectedMonthId : months[0]?.id)}
              className="text-xs font-semibold text-blue-600 hover:text-blue-700"
            >
              Open Full Table →
            </button>
          </div>
          {loading ? (
            <div className="p-8 text-center text-sm text-slate-500">Loading dashboard...</div>
          ) : !data?.invoices?.length ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No invoices in this period yet. Add clients and open Monthly Invoices to get started.
            </div>
          ) : (
            <>
              <div className="md:hidden divide-y divide-slate-100">
                {data.invoices.map((inv) => (
                  <div key={inv.id} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 text-sm truncate">{inv.client_name}</div>
                        {inv.company_name && (
                          <div className="text-xs text-slate-500 truncate">{inv.company_name}</div>
                        )}
                      </div>
                      <span className="text-xs font-bold text-slate-900 tabular-nums shrink-0">
                        {inv.invoice_number ? `#${inv.invoice_number}` : 'Draft'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-500">Due {formatDate(inv.due_date)}</span>
                      <span className="font-bold text-slate-900 tabular-nums text-sm">
                        {formatINR(inv.total_amount, symbol)}
                      </span>
                    </div>
                    <div>
                      <StatusBadge invoice={inv} />
                    </div>
                  </div>
                ))}
              </div>
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 px-4">Invoice #</th>
                      <th className="py-2.5 px-4">Client</th>
                      <th className="py-2.5 px-4">Due Date</th>
                      <th className="py-2.5 px-4 text-right">Amount</th>
                      <th className="py-2.5 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {data.invoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-semibold text-slate-900 tabular-nums">
                          {inv.invoice_number ? `#${inv.invoice_number}` : <span className="text-slate-400">Draft</span>}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900">{inv.client_name}</div>
                          {inv.company_name && <div className="text-xs text-slate-500">{inv.company_name}</div>}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">{formatDate(inv.due_date)}</td>
                        <td className="py-3 px-4 text-right font-semibold text-slate-900 tabular-nums">
                          {formatINR(inv.total_amount, symbol)}
                        </td>
                        <td className="py-3 px-4">
                          <StatusBadge invoice={inv} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        {/* Payment Status Colour System Legend */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
          <h2 className="font-semibold text-slate-900 text-sm">Automatic Payment Status Logic</h2>
          <div className="space-y-3 text-xs">
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
              <div className="font-bold text-emerald-800 flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                GREEN — Paid
              </div>
              <p className="text-emerald-700 mt-1 leading-relaxed">
                Full payment received regardless of payment date. Records whether payment arrived on time or within the grace period.
              </p>
            </div>
            <div className="p-3 rounded-lg bg-orange-50 border border-orange-200">
              <div className="font-bold text-orange-800 flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-orange-500" />
                ORANGE — Upcoming / Grace Period
              </div>
              <p className="text-orange-700 mt-1 leading-relaxed">
                Due date is approaching (within 7 days), payment is inside the grace period window, or partially paid.
              </p>
            </div>
            <div className="p-3 rounded-lg bg-red-50 border border-red-200">
              <div className="font-bold text-red-800 flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-red-500" />
                RED — Overdue
              </div>
              <p className="text-red-700 mt-1 leading-relaxed">
                Today&apos;s calendar date is past the Payment Due Date + Grace Period and balance remains unpaid.
              </p>
            </div>
            <div className="p-3 rounded-lg bg-blue-50 border border-blue-200">
              <div className="font-bold text-blue-800 flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-blue-500" />
                BLUE — Scheduled / Pending
              </div>
              <p className="text-blue-700 mt-1 leading-relaxed">
                Invoice scheduled for later in the month (&gt;7 days before due date). Updates automatically every day.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
