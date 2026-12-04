import React, { useEffect, useState } from 'react';
import {
  Plus,
  Search,
  Hash,
  Download,
  FileText,
  FileImage,
  Archive,
  CheckCircle2,
  Edit2,
  Trash2,
  Eye,
  RefreshCw,
  ChevronDown,
  ArrowUpDown,
} from 'lucide-react';
import { apiRequest, downloadFile, formatDate, formatINR } from '../api/client';
import StatusBadge from '../components/StatusBadge';
import PaymentModal from '../components/PaymentModal';
import InvoiceModal from '../components/InvoiceModal';
import InvoicePreviewModal from '../components/InvoicePreviewModal';
import ConfirmModal from '../components/ConfirmModal';

const MONTH_OPTIONS = [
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

const STATUS_TABS = [
  { id: 'all', label: 'All Invoices' },
  { id: 'paid', label: 'Paid' },
  { id: 'pending', label: 'Pending' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'partially_paid', label: 'Partially Paid' },
];

export default function InvoicesPage({ settings, initialMonthId }) {
  const [months, setMonths] = useState([]);
  const [activeMonthId, setActiveMonthId] = useState(initialMonthId ? String(initialMonthId) : '');
  const [clients, setClients] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [counts, setCounts] = useState({ all: 0, paid: 0, pending: 0, upcoming: 0, overdue: 0, partially_paid: 0 });
  const [loading, setLoading] = useState(true);

  // Filters & sorting
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [invoiceNumFilter, setInvoiceNumFilter] = useState('');
  const [dueDateFilter, setDueDateFilter] = useState('');
  const [sortBy, setSortBy] = useState('due_date');
  const [sortDir, setSortDir] = useState('asc');

  // Selection & bulk actions
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [zipMenuOpen, setZipMenuOpen] = useState(false);
  const [busyMessage, setBusyMessage] = useState('');
  const [toast, setToast] = useState(null);

  // Modals
  const [newMonthOpen, setNewMonthOpen] = useState(false);
  const [newMonthYear, setNewMonthYear] = useState(2027);
  const [newMonthNum, setNewMonthNum] = useState(3);
  const [newMonthAutoGen, setNewMonthAutoGen] = useState(true);
  const [invoiceModalState, setInvoiceModalState] = useState({ open: false, invoice: null });
  const [paymentModalInvoice, setPaymentModalInvoice] = useState(null);
  const [previewInvoice, setPreviewInvoice] = useState(null);
  const [confirmState, setConfirmState] = useState({ open: false, title: '', message: '', onConfirm: null });

  const symbol = settings?.currency_symbol || '₹';

  useEffect(() => {
    if (initialMonthId) setActiveMonthId(String(initialMonthId));
  }, [initialMonthId]);

  useEffect(() => {
    loadInitial();
  }, []);

  useEffect(() => {
    if (activeMonthId) {
      loadInvoices();
    }
  }, [activeMonthId, statusFilter, search, invoiceNumFilter, dueDateFilter, sortBy, sortDir]);

  function showToast(msg, type = 'success') {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  }

  async function loadInitial() {
    try {
      const [mRes, cRes] = await Promise.all([apiRequest('/api/months'), apiRequest('/api/clients')]);
      const monthList = mRes.months || [];
      setMonths(monthList);
      setClients(cRes.clients || []);
      if (!activeMonthId && monthList.length > 0) {
        setActiveMonthId(String(monthList[0].id));
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function loadInvoices() {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        month_id: activeMonthId,
        status: statusFilter,
        sort_by: sortBy,
        sort_dir: sortDir,
      });
      if (search.trim()) params.set('search', search.trim());
      if (invoiceNumFilter.trim()) params.set('invoice_number', invoiceNumFilter.trim());
      if (dueDateFilter) params.set('due_date', dueDateFilter);

      const data = await apiRequest(`/api/invoices?${params.toString()}`);
      setInvoices(data.invoices || []);
      setCounts(data.counts || {});
      setSelectedIds(new Set());
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function refreshAll() {
    const mRes = await apiRequest('/api/months');
    setMonths(mRes.months || []);
    await loadInvoices();
  }

  function toggleSelect(id) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAll() {
    if (selectedIds.size === invoices.length && invoices.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(invoices.map((i) => i.id)));
    }
  }

  async function handleCreateMonth(e) {
    e.preventDefault();
    setBusyMessage('Creating month and carrying forward active clients...');
    try {
      const res = await apiRequest('/api/months', {
        method: 'POST',
        body: { year: Number(newMonthYear), month: Number(newMonthNum), auto_generate: newMonthAutoGen },
      });
      setNewMonthOpen(false);
      await loadInitial();
      setActiveMonthId(String(res.month.id));
      showToast(
        `${res.month.label} created with ${res.carriedCount} active client${res.carriedCount === 1 ? '' : 's'}${
          res.generatedCount ? ` & ${res.generatedCount} sequential invoices generated` : ''
        }.`
      );
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusyMessage('');
    }
  }

  async function handleSyncClients() {
    if (!activeMonthId || activeMonthId === 'all') return;
    setBusyMessage('Syncing active clients...');
    try {
      const res = await apiRequest(`/api/months/${activeMonthId}/sync-clients`, { method: 'POST' });
      await refreshAll();
      showToast(`Added ${res.added} active client${res.added === 1 ? '' : 's'} to this month.`);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusyMessage('');
    }
  }

  async function handleGenerateSingle(inv) {
    setBusyMessage(`Generating invoice number for ${inv.client_name}...`);
    try {
      const res = await apiRequest(`/api/invoices/${inv.id}/generate`, { method: 'POST' });
      await refreshAll();
      showToast(
        res.alreadyGenerated
          ? `Invoice #${res.invoice.invoice_number} is already generated.`
          : `Assigned Invoice #${res.invoice.invoice_number} to ${inv.client_name}.`
      );
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusyMessage('');
    }
  }

  async function handleBulkGenerate() {
    const targetIds = selectedIds.size > 0 ? Array.from(selectedIds) : invoices.map((i) => i.id);
    if (targetIds.length === 0) return;

    setConfirmState({
      open: true,
      title: 'Generate All Invoices',
      message: `Assign sequential invoice numbers to ${
        selectedIds.size > 0 ? `${selectedIds.size} selected` : `all ${targetIds.length}`
      } client invoices in this view? Already-generated invoices will keep their existing numbers.`,
      confirmLabel: 'Generate Invoices',
      variant: 'primary',
      onConfirm: async () => {
        setConfirmState((s) => ({ ...s, open: false }));
        setBusyMessage('Generating sequential invoice numbers...');
        try {
          const res = await apiRequest('/api/invoices/bulk-generate', {
            method: 'POST',
            body: { invoice_ids: targetIds },
          });
          await refreshAll();
          showToast(
            `Generated ${res.newlyGenerated} new invoice${res.newlyGenerated === 1 ? '' : 's'} (${res.alreadyGenerated} already numbered).`
          );
        } catch (err) {
          showToast(err.message, 'error');
        } finally {
          setBusyMessage('');
        }
      },
    });
  }

  async function handleBulkZip(format) {
    setZipMenuOpen(false);
    const targetIds = selectedIds.size > 0 ? Array.from(selectedIds) : invoices.map((i) => i.id);
    if (targetIds.length === 0) {
      showToast('No invoices available to package', 'error');
      return;
    }
    setBusyMessage(`Rendering ${targetIds.length} invoice(s) as ${format.toUpperCase()} & building ZIP...`);
    try {
      const filename = await downloadFile(
        '/api/downloads/bulk-zip',
        {
          method: 'POST',
          body: {
            month_id: activeMonthId !== 'all' ? Number(activeMonthId) : undefined,
            invoice_ids: targetIds,
            format,
          },
        },
        `Digital_Amnik_${format.toUpperCase()}.zip`
      );
      await refreshAll();
      showToast(`Downloaded ${filename}`);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusyMessage('');
    }
  }

  async function handleDownloadSingle(inv, type) {
    setBusyMessage(`Rendering ${type.toUpperCase()} for ${inv.client_name}...`);
    try {
      const endpoint =
        type === 'pdf'
          ? `/api/downloads/invoice/${inv.id}/pdf`
          : `/api/downloads/invoice/${inv.id}/image?format=jpg`;
      const filename = await downloadFile(endpoint, {}, `Invoice_${inv.invoice_number || inv.id}.${type}`);
      await refreshAll();
      showToast(`Downloaded ${filename}`);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusyMessage('');
    }
  }

  function handleDeleteInvoice(inv) {
    setConfirmState({
      open: true,
      title: 'Delete Invoice Record',
      message: `Are you sure you want to delete ${
        inv.invoice_number ? `Invoice #${inv.invoice_number}` : 'this draft invoice'
      } for ${inv.client_name}? Any linked payment records for this entry will also be removed.`,
      confirmLabel: 'Delete',
      variant: 'danger',
      onConfirm: async () => {
        setConfirmState((s) => ({ ...s, open: false }));
        try {
          await apiRequest(`/api/invoices/${inv.id}`, { method: 'DELETE' });
          await refreshAll();
          showToast('Invoice deleted');
        } catch (err) {
          showToast(err.message, 'error');
        }
      },
    });
  }

  return (
    <div className="space-y-5">
      {toast && (
        <div
          className={`fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-md z-50 px-4 py-3 rounded-xl shadow-lg border text-sm font-medium ${
            toast.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-slate-900 border-slate-800 text-white'
          }`}
        >
          {toast.msg}
        </div>
      )}

      {busyMessage && (
        <div className="px-4 py-2.5 rounded-lg bg-blue-50 border border-blue-200 text-xs font-semibold text-blue-800 flex items-center gap-2">
          <RefreshCw className="h-3.5 w-3.5 animate-spin shrink-0" />
          <span>{busyMessage}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Monthly Invoices</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Sequential invoice numbering (starts at #{settings?.invoice_start_number || 55}), payment status &amp; bulk PDF/JPG ZIP export.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
          {activeMonthId !== 'all' && (
            <>
              <button
                type="button"
                onClick={handleSyncClients}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50"
              >
                <RefreshCw className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Carry Forward</span>
              </button>
              <button
                type="button"
                onClick={() => setInvoiceModalState({ open: true, invoice: null })}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-white border border-slate-300 text-slate-800 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Add Invoice</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleBulkGenerate}
            disabled={invoices.length === 0 || Boolean(busyMessage)}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50"
          >
            <Hash className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              {selectedIds.size > 0 ? `Generate (${selectedIds.size})` : 'Generate All'}
            </span>
          </button>

          <div className="relative">
            <button
              type="button"
              disabled={invoices.length === 0 || Boolean(busyMessage)}
              onClick={() => setZipMenuOpen((v) => !v)}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white disabled:opacity-50"
            >
              <Archive className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                {selectedIds.size > 0 ? `ZIP (${selectedIds.size})` : 'Download ZIP'}
              </span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0" />
            </button>
            {zipMenuOpen && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setZipMenuOpen(false)} />
                <div className="absolute right-0 mt-1.5 w-56 max-w-[calc(100vw-2rem)] bg-white rounded-xl border border-slate-200 shadow-xl py-1.5 z-20">
                  <button
                    type="button"
                    onClick={() => handleBulkZip('jpg')}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                  >
                    <FileImage className="h-3.5 w-3.5 text-blue-600" />
                    JPG ZIP (High-Res Images)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleBulkZip('pdf')}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                  >
                    <FileText className="h-3.5 w-3.5 text-red-600" />
                    PDF ZIP (Print-Ready)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleBulkZip('both')}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                  >
                    <Download className="h-3.5 w-3.5 text-emerald-600" />
                    Both JPG &amp; PDF ZIP
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Month Tabs Bar */}
      <div className="flex flex-wrap items-center gap-2 bg-white p-2 rounded-xl border border-slate-200 shadow-sm">
        {months.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setActiveMonthId(String(m.id))}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
              String(activeMonthId) === String(m.id)
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {m.label}
            <span className="ml-1.5 text-[11px] opacity-75">({m.invoice_count})</span>
          </button>
        ))}
        <button
          type="button"
          onClick={() => setActiveMonthId('all')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
            activeMonthId === 'all' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          All Months
        </button>
        <button
          type="button"
          onClick={() => setNewMonthOpen(true)}
          className="ml-auto inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-semibold text-blue-600 hover:bg-blue-50 border border-blue-200"
        >
          <Plus className="h-3.5 w-3.5" />
          New Month
        </button>
      </div>

      {/* Status Filter Pills + Search Controls */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors border ${
                statusFilter === tab.id
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {tab.label} ({counts[tab.id] ?? 0})
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div className="relative lg:col-span-2">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search client, company, or service..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-8 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
            />
          </div>
          <input
            type="text"
            placeholder="Filter by Invoice #"
            value={invoiceNumFilter}
            onChange={(e) => setInvoiceNumFilter(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
          />
          <input
            type="date"
            value={dueDateFilter}
            onChange={(e) => setDueDateFilter(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
          />
          <div className="flex items-center gap-1.5">
            <ArrowUpDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            <select
              value={`${sortBy}:${sortDir}`}
              onChange={(e) => {
                const [by, dir] = e.target.value.split(':');
                setSortBy(by);
                setSortDir(dir);
              }}
              className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="due_date:asc">Due Date (Earliest)</option>
              <option value="due_date:desc">Due Date (Latest)</option>
              <option value="invoice_number:asc">Invoice # (Low → High)</option>
              <option value="invoice_number:desc">Invoice # (High → Low)</option>
              <option value="client_name:asc">Client Name (A → Z)</option>
              <option value="total_amount:desc">Amount (High → Low)</option>
              <option value="status:asc">Payment Status</option>
            </select>
          </div>
        </div>
      </div>

      {/* Ungenerated drafts prompt banner */}
      {!loading && invoices.some((i) => !i.invoice_number) && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="text-xs text-blue-900">
            <strong>{invoices.filter((i) => !i.invoice_number).length} client(s)</strong> in this view do not have
            sequential invoice numbers yet (continues automatically from{' '}
            <strong>
              {settings?.invoice_prefix ?? 'DA\\26-27\\'}
              {Math.max(
                Number(settings?.last_invoice_number || 0) + 1,
                Number(settings?.invoice_start_number || 61)
              )}
            </strong>
            ).
          </div>
          <button
            type="button"
            onClick={handleBulkGenerate}
            disabled={Boolean(busyMessage)}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shrink-0"
          >
            <Hash className="h-3.5 w-3.5" />
            Generate Numbers Now
          </button>
        </div>
      )}

      {/* Invoices List: Mobile Cards + Desktop Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading invoices...</div>
        ) : invoices.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <div className="text-sm font-medium text-slate-700">No invoices match your current filter.</div>
            <p className="text-xs text-slate-500">
              Add active clients in the Clients tab and click &ldquo;Carry Forward&rdquo;, or click &ldquo;Add Invoice&rdquo;.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Card View */}
            <div className="md:hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
                <label className="inline-flex items-center gap-2 font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={selectedIds.size === invoices.length && invoices.length > 0}
                    onChange={toggleSelectAll}
                    className="rounded border-slate-300"
                  />
                  Select All ({invoices.length})
                </label>
                {selectedIds.size > 0 && (
                  <span className="text-blue-600 font-semibold">{selectedIds.size} selected</span>
                )}
              </div>

              <div className="divide-y divide-slate-100">
                {invoices.map((inv) => {
                  const rowTint = inv.is_paid
                    ? 'bg-emerald-50/35'
                    : inv.is_overdue
                    ? 'bg-red-50/30'
                    : '';
                  return (
                    <div key={inv.id} className={`p-4 space-y-3 ${rowTint}`}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={selectedIds.has(inv.id)}
                            onChange={() => toggleSelect(inv.id)}
                            className="rounded border-slate-300 mt-1 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 text-sm truncate">{inv.client_name}</div>
                            {inv.company_name && (
                              <div className="text-xs text-slate-600 font-medium truncate">{inv.company_name}</div>
                            )}
                            <div className="text-xs text-slate-500 mt-0.5 line-clamp-1">{inv.service_description}</div>
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          {inv.invoice_number ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-900 text-white text-xs font-bold tabular-nums">
                              #{inv.invoice_number}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleGenerateSingle(inv)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 text-xs font-semibold"
                            >
                              <Hash className="h-3 w-3" />
                              Generate
                            </button>
                          )}
                          {activeMonthId === 'all' && (
                            <div className="text-[11px] text-slate-400 mt-1">{inv.month_label}</div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="text-slate-600 space-y-0.5">
                          <div>
                            Inv: <span className="text-slate-700">{formatDate(inv.invoice_date)}</span> • Due:{' '}
                            <strong className="text-slate-800">{formatDate(inv.due_date)}</strong>
                          </div>
                          <div className="text-[11px] text-slate-500">Grace: {inv.grace_period}d</div>
                          {inv.actual_payment_date && (
                            <div className="text-[11px] text-emerald-700 font-medium">
                              Paid: {formatDate(inv.actual_payment_date)}
                            </div>
                          )}
                        </div>
                        <div className="text-right tabular-nums shrink-0">
                          <div className="font-bold text-slate-900 text-sm">
                            {formatINR(inv.total_amount, symbol)}
                          </div>
                          {inv.amount_paid > 0 && inv.remaining_balance > 0 && (
                            <div className="text-[11px] text-orange-600 font-semibold">
                              Bal: {formatINR(inv.remaining_balance, symbol)}
                            </div>
                          )}
                        </div>
                      </div>

                      <div>
                        <StatusBadge invoice={inv} />
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 text-xs">
                        <button
                          type="button"
                          onClick={() => setPaymentModalInvoice(inv)}
                          className={`flex-1 min-w-[120px] inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg font-semibold ${
                            inv.is_paid
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-emerald-600 text-white'
                          }`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {inv.is_paid ? 'Payments' : 'MARK AS PAID'}
                        </button>
                        <button
                          type="button"
                          title="Preview"
                          onClick={() => setPreviewInvoice(inv)}
                          className="p-2 rounded-lg border border-slate-200 text-slate-600 bg-white"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadSingle(inv, 'pdf')}
                          className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-slate-200 text-slate-700 bg-white font-medium"
                        >
                          <FileText className="h-3.5 w-3.5 text-red-600" />
                          PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadSingle(inv, 'jpg')}
                          className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-slate-200 text-slate-700 bg-white font-medium"
                        >
                          <FileImage className="h-3.5 w-3.5 text-blue-600" />
                          JPG
                        </button>
                        <button
                          type="button"
                          title="Edit"
                          onClick={() => setInvoiceModalState({ open: true, invoice: inv })}
                          className="p-2 rounded-lg border border-slate-200 text-slate-600 bg-white"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Delete"
                          onClick={() => handleDeleteInvoice(inv)}
                          className="p-2 rounded-lg border border-slate-200 text-slate-500 hover:text-red-600 bg-white"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-3 w-9">
                      <input
                        type="checkbox"
                        checked={selectedIds.size === invoices.length && invoices.length > 0}
                        onChange={toggleSelectAll}
                        className="rounded border-slate-300"
                      />
                    </th>
                    <th className="py-3 px-3">Inv #</th>
                    <th className="py-3 px-3">Client / Service</th>
                    <th className="py-3 px-3">Dates &amp; Grace</th>
                    <th className="py-3 px-3 text-right">Amount</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {invoices.map((inv) => {
                    const rowTint = inv.is_paid
                      ? 'bg-emerald-50/35'
                      : inv.is_overdue
                      ? 'bg-red-50/30'
                      : '';
                    return (
                      <tr key={inv.id} className={`hover:bg-slate-50/80 transition-colors ${rowTint}`}>
                        <td className="py-3.5 px-3 align-top">
                          <input
                            type="checkbox"
                            checked={selectedIds.has(inv.id)}
                            onChange={() => toggleSelect(inv.id)}
                            className="rounded border-slate-300 mt-1"
                          />
                        </td>
                        <td className="py-3.5 px-3 align-top whitespace-nowrap">
                          {inv.invoice_number ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-900 text-white font-bold tabular-nums">
                              #{inv.invoice_number}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleGenerateSingle(inv)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 font-semibold hover:bg-blue-100"
                            >
                              <Hash className="h-3 w-3" />
                              Generate
                            </button>
                          )}
                          {activeMonthId === 'all' && (
                            <div className="text-[11px] text-slate-400 mt-1">{inv.month_label}</div>
                          )}
                        </td>
                        <td className="py-3.5 px-3 align-top min-w-[200px]">
                          <div className="font-semibold text-slate-900 text-sm">{inv.client_name}</div>
                          {inv.company_name && (
                            <div className="text-slate-600 font-medium">{inv.company_name}</div>
                          )}
                          <div className="text-slate-500 mt-0.5 line-clamp-1">{inv.service_description}</div>
                        </td>
                        <td className="py-3.5 px-3 align-top whitespace-nowrap text-slate-600 space-y-0.5">
                          <div>
                            <span className="text-slate-400">Inv:</span> {formatDate(inv.invoice_date)}
                          </div>
                          <div>
                            <span className="text-slate-400">Due:</span>{' '}
                            <strong className="text-slate-800">{formatDate(inv.due_date)}</strong>
                          </div>
                          <div className="text-[11px] text-slate-500">Grace: {inv.grace_period}d</div>
                          {inv.actual_payment_date && (
                            <div className="text-[11px] text-emerald-700 font-medium">
                              Paid: {formatDate(inv.actual_payment_date)}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-3 align-top text-right whitespace-nowrap tabular-nums">
                          <div className="font-bold text-slate-900 text-sm">
                            {formatINR(inv.total_amount, symbol)}
                          </div>
                          {inv.amount_paid > 0 && inv.remaining_balance > 0 && (
                            <div className="text-[11px] mt-0.5">
                              <span className="text-emerald-700">Paid: {formatINR(inv.amount_paid, symbol)}</span>
                              <br />
                              <span className="text-orange-600 font-semibold">
                                Bal: {formatINR(inv.remaining_balance, symbol)}
                              </span>
                            </div>
                          )}
                          {inv.apply_gst && (
                            <div className="text-[10px] text-slate-400">Incl. {inv.gst_percent}% GST</div>
                          )}
                        </td>
                        <td className="py-3.5 px-3 align-top">
                          <StatusBadge invoice={inv} />
                        </td>
                        <td className="py-3.5 px-3 align-top text-right">
                          <div className="inline-flex flex-wrap justify-end items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setPaymentModalInvoice(inv)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-semibold transition-colors ${
                                inv.is_paid
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                                  : 'bg-emerald-600 text-white hover:bg-emerald-700'
                              }`}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              {inv.is_paid ? 'Payments' : 'MARK AS PAID'}
                            </button>

                            <button
                              type="button"
                              title="Preview Invoice"
                              onClick={() => setPreviewInvoice(inv)}
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>

                            <button
                              type="button"
                              title="Download PDF"
                              onClick={() => handleDownloadSingle(inv, 'pdf')}
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 font-medium"
                            >
                              <FileText className="h-3.5 w-3.5 text-red-600" />
                              PDF
                            </button>

                            <button
                              type="button"
                              title="Download JPG"
                              onClick={() => handleDownloadSingle(inv, 'jpg')}
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 font-medium"
                            >
                              <FileImage className="h-3.5 w-3.5 text-blue-600" />
                              JPG
                            </button>

                            <button
                              type="button"
                              title="Edit Invoice"
                              onClick={() => setInvoiceModalState({ open: true, invoice: inv })}
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </button>

                            <button
                              type="button"
                              title="Delete Invoice"
                              onClick={() => handleDeleteInvoice(inv)}
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-red-600 hover:bg-red-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Create New Month Modal */}
      {newMonthOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md p-5 space-y-4">
            <h3 className="font-semibold text-slate-900 text-base">Create New Billing Month</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Active clients and their monthly retainer amounts will be carried forward automatically with fresh
              pending statuses and no duplicate invoice numbers.
            </p>
            <form onSubmit={handleCreateMonth} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Month</label>
                  <select
                    value={newMonthNum}
                    onChange={(e) => setNewMonthNum(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {MONTH_OPTIONS.map((name, idx) => (
                      <option key={name} value={idx + 1}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Year</label>
                  <input
                    type="number"
                    min="2024"
                    max="2050"
                    value={newMonthYear}
                    onChange={(e) => setNewMonthYear(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newMonthAutoGen}
                  onChange={(e) => setNewMonthAutoGen(e.target.checked)}
                  className="rounded border-slate-300"
                />
                Automatically assign sequential invoice numbers (continues from last month)
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNewMonthOpen(false)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold border border-slate-300 text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800"
                >
                  Create Month
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <InvoiceModal
        open={invoiceModalState.open}
        invoice={invoiceModalState.invoice}
        monthId={activeMonthId !== 'all' ? Number(activeMonthId) : months[0]?.id}
        clients={clients}
        settings={settings}
        onClose={() => setInvoiceModalState({ open: false, invoice: null })}
        onSaved={refreshAll}
      />

      <PaymentModal
        open={Boolean(paymentModalInvoice)}
        invoice={paymentModalInvoice}
        currencySymbol={symbol}
        onClose={() => setPaymentModalInvoice(null)}
        onSaved={refreshAll}
      />

      <InvoicePreviewModal
        open={Boolean(previewInvoice)}
        invoice={previewInvoice}
        onClose={() => setPreviewInvoice(null)}
        onUpdated={refreshAll}
      />

      <ConfirmModal
        open={confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        confirmLabel={confirmState.confirmLabel}
        variant={confirmState.variant}
        onConfirm={confirmState.onConfirm}
        onClose={() => setConfirmState((s) => ({ ...s, open: false }))}
      />
    </div>
  );
}
