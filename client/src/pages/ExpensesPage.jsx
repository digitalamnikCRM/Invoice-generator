import React, { useEffect, useState } from 'react';
import {
  Wallet,
  TrendingUp,
  TrendingDown,
  PieChart,
  Plus,
  Calendar,
  ArrowLeftRight,
  Search,
  Layers,
  Repeat,
  FileSpreadsheet,
  Info,
  X,
} from 'lucide-react';
import { apiRequest, formatINR } from '../api/client';

const SAMPLE_CATEGORIES = [
  { name: 'Team Salaries & Payroll', tag: 'Fixed', color: 'bg-blue-50 text-blue-700 border-blue-200' },
  { name: 'Office Rent & Utilities', tag: 'Fixed', color: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  { name: 'Software & Subscriptions', tag: 'Recurring', color: 'bg-purple-50 text-purple-700 border-purple-200' },
  { name: 'Freelancers & Editors', tag: 'Variable', color: 'bg-orange-50 text-orange-700 border-orange-200' },
  { name: 'Client Ad Spend & Shoots', tag: 'Variable', color: 'bg-amber-50 text-amber-700 border-amber-200' },
  { name: 'Travel, Food & Misc', tag: 'Variable', color: 'bg-slate-100 text-slate-700 border-slate-200' },
];

export default function ExpensesPage({
  activeTab = 'expense-dashboard',
  settings,
  onSwitchToIncome,
}) {
  const [months, setMonths] = useState([]);
  const [selectedMonthId, setSelectedMonthId] = useState('');
  const [incomeMetrics, setIncomeMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [previewModalOpen, setPreviewModalOpen] = useState(false);

  const symbol = settings?.currency_symbol || '₹';

  useEffect(() => {
    apiRequest('/api/months')
      .then((res) => {
        const list = res.months || [];
        setMonths(list);
        if (!selectedMonthId && list.length > 0) {
          setSelectedMonthId(String(list[0].id));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadIncomeBridge(selectedMonthId);
  }, [selectedMonthId]);

  async function loadIncomeBridge(monthId) {
    setLoading(true);
    try {
      const dRes = await apiRequest(`/api/dashboard${monthId ? `?month_id=${monthId}` : ''}`);
      setIncomeMetrics(dRes.metrics || null);
      if (!monthId && dRes.selected_month_id) {
        setSelectedMonthId(String(dRes.selected_month_id));
      }
    } catch {
      setIncomeMetrics(null);
    } finally {
      setLoading(false);
    }
  }

  const totalInvoiced = Number(incomeMetrics?.total_invoiced || 0);
  const totalReceived = Number(incomeMetrics?.total_received || 0);
  const totalExpenses = 0;
  const netOnInvoiced = totalInvoiced - totalExpenses;
  const netOnReceived = totalReceived - totalExpenses;

  return (
    <div className="space-y-6">
      {/* Header & Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-orange-50 border border-orange-200 text-[11px] font-semibold text-orange-700 mb-2">
            <Info className="h-3.5 w-3.5" />
            Expense Layout Ready • Add expenses when ready
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            {activeTab === 'expense-list'
              ? 'Monthly Expenses'
              : activeTab === 'expense-categories'
              ? 'Categories & Vendors'
              : activeTab === 'expense-pnl'
              ? 'Income vs Expense (P&L)'
              : 'Expenses Dashboard'}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Track monthly agency expenses, fixed recurring bills, and net profit against your live invoice income.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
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
            onClick={() => setPreviewModalOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold shadow-sm"
          >
            <Plus className="h-4 w-4" />
            Add Expense
          </button>

          <button
            type="button"
            onClick={onSwitchToIncome}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-semibold shadow-sm"
          >
            <ArrowLeftRight className="h-4 w-4 text-blue-600" />
            Switch to Income
          </button>
        </div>
      </div>

      {/* Month Quick Tabs */}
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
            </button>
          ))}
        </div>
      )}

      {/* Top Financial KPI Bridge Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-emerald-200 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
              Total Income (Live)
            </span>
            <div className="p-2 rounded-lg bg-emerald-50 text-emerald-600">
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-emerald-700 tabular-nums mt-3">
            {loading ? '...' : formatINR(totalInvoiced, symbol)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Cash Received: <strong className="text-emerald-700">{formatINR(totalReceived, symbol)}</strong>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-red-200 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-red-700">
              Total Monthly Expenses
            </span>
            <div className="p-2 rounded-lg bg-red-50 text-red-600">
              <TrendingDown className="h-4 w-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-red-600 tabular-nums mt-3">
            {formatINR(totalExpenses, symbol)}
          </div>
          <div className="text-xs text-slate-500 mt-1">Paid: ₹0 • Pending: ₹0</div>
        </div>

        <div className="bg-white rounded-xl border border-blue-200 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-blue-700">
              Net Profit (Projected)
            </span>
            <div className="p-2 rounded-lg bg-blue-50 text-blue-600">
              <Wallet className="h-4 w-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-slate-900 tabular-nums mt-3">
            {loading ? '...' : formatINR(netOnInvoiced, symbol)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Cash-in-Hand Net: <strong className="text-slate-800">{formatINR(netOnReceived, symbol)}</strong>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Fixed vs Variable
            </span>
            <div className="p-2 rounded-lg bg-slate-100 text-slate-700">
              <PieChart className="h-4 w-4" />
            </div>
          </div>
          <div className="text-2xl font-extrabold text-slate-900 tabular-nums mt-3">0% / 0%</div>
          <div className="text-xs text-slate-500 mt-1">Fixed: ₹0 • Variable: ₹0</div>
        </div>
      </div>

      {/* Category Breakdown & Recurring Bills Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-slate-600" />
              <h2 className="font-semibold text-slate-900 text-sm">Expense Categories Breakdown</h2>
            </div>
            <span className="text-xs text-slate-500">6 default agency categories</span>
          </div>
          <div className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {SAMPLE_CATEGORIES.map((cat) => (
              <div
                key={cat.name}
                className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 text-sm truncate">{cat.name}</div>
                  <span
                    className={`inline-flex mt-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${cat.color}`}
                  >
                    {cat.tag}
                  </span>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-bold text-slate-900 text-sm tabular-nums">{formatINR(0, symbol)}</div>
                  <div className="text-[11px] text-slate-400">0 entries</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Repeat className="h-4 w-4 text-orange-600" />
              <h2 className="font-semibold text-slate-900 text-sm">Monthly Recurring Bills</h2>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Just like Monthly Invoices, fixed agency expenses (Office Rent, Team Salaries, SaaS Tools, WiFi) will carry
              forward automatically every new month.
            </p>
            <div className="space-y-2 pt-1">
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs flex justify-between">
                <span className="font-semibold text-emerald-800">Paid Expenses</span>
                <span className="font-bold text-emerald-700 tabular-nums">₹0</span>
              </div>
              <div className="p-3 rounded-lg bg-orange-50 border border-orange-200 text-xs flex justify-between">
                <span className="font-semibold text-orange-800">Upcoming / Due Soon</span>
                <span className="font-bold text-orange-700 tabular-nums">₹0</span>
              </div>
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs flex justify-between">
                <span className="font-semibold text-red-800">Overdue Bills</span>
                <span className="font-bold text-red-700 tabular-nums">₹0</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setPreviewModalOpen(true)}
            className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
          >
            <Plus className="h-3.5 w-3.5" />
            Preview Add Expense Form
          </button>
        </div>
      </div>

      {/* Expense Register Layout (Filter Bar + Table / Mobile Empty Layout) */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-4 sm:px-5 py-4 border-b border-slate-100 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <h2 className="font-semibold text-slate-900 text-sm">Monthly Expense Register</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search vendor or note..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="all">All Categories</option>
              {SAMPLE_CATEGORIES.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="all">All Statuses</option>
              <option value="paid">Paid</option>
              <option value="pending">Pending</option>
              <option value="recurring">Recurring</option>
            </select>
          </div>
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Expense / Vendor</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Mode</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
          </table>
        </div>

        <div className="p-8 sm:p-10 text-center space-y-3">
          <div className="mx-auto h-11 w-11 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center">
            <FileSpreadsheet className="h-5 w-5" />
          </div>
          <div className="text-sm font-semibold text-slate-900">Expenses Layout Ready</div>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            No expenses added yet. Once you confirm this layout, we will connect the PostgreSQL database so you can add
            daily/monthly expenses, recurring salaries/rent, receipts, and auto-calculate net agency profit.
          </p>
        </div>
      </div>

      {/* Add Expense Preview Modal */}
      {previewModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-[1px]">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-slate-900 text-base">Add Expense (Layout Preview)</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Preview of the expense entry form — database saving will be enabled when you say go.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Expense Title / Vendor</label>
                  <input
                    type="text"
                    placeholder="e.g. Office Rent / Meta Ads / Editor"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Amount ({symbol})</label>
                  <input
                    type="number"
                    placeholder="e.g. 15000"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Category</label>
                  <select className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                    {SAMPLE_CATEGORIES.map((c) => (
                      <option key={c.name}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Payment Mode</label>
                  <select className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                    <option>UPI</option>
                    <option>Bank Transfer</option>
                    <option>Cash</option>
                    <option>Card</option>
                  </select>
                </div>
              </div>
              <label className="flex items-center gap-2 font-medium text-slate-700 pt-1">
                <input type="checkbox" className="rounded border-slate-300" />
                Recurring monthly fixed expense (carry forward every month)
              </label>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPreviewModalOpen(false)}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
