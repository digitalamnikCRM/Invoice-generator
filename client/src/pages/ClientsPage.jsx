import React, { useEffect, useRef, useState } from 'react';
import {
  Plus,
  Search,
  Upload,
  Download,
  Edit2,
  Trash2,
  Power,
  FileSpreadsheet,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';
import { apiRequest, downloadFile, formatINR } from '../api/client';
import ClientModal from '../components/ClientModal';
import ConfirmModal from '../components/ConfirmModal';

export default function ClientsPage({ settings, onNavigateToInvoices }) {
  const [clients, setClients] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const [importSummary, setImportSummary] = useState(null);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [modalState, setModalState] = useState({ open: false, client: null });
  const [confirmState, setConfirmState] = useState({ open: false, title: '', message: '', onConfirm: null });
  const [toast, setToast] = useState(null);
  const fileInputRef = useRef(null);

  const symbol = settings?.currency_symbol || '₹';

  useEffect(() => {
    loadClients();
  }, [search, statusFilter]);

  function showToast(msg, type = 'success') {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 5000);
  }

  async function loadClients() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter !== 'all') params.set('status', statusFilter);
      const data = await apiRequest(`/api/clients?${params.toString()}`);
      setClients(data.clients || []);
      setSelectedIds(new Set());
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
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
    if (selectedIds.size === clients.length && clients.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(clients.map((c) => c.id)));
    }
  }

  async function handleToggleStatus(client) {
    try {
      await apiRequest(`/api/clients/${client.id}/status`, { method: 'PATCH', body: {} });
      await loadClients();
      showToast(`${client.client_name} marked ${client.status === 'Active' ? 'Inactive' : 'Active'}.`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function handleDelete(client) {
    setConfirmState({
      open: true,
      title: 'Delete Client',
      message: `Delete "${client.client_name}"? Historical invoices already generated for this client will be safely preserved.`,
      confirmLabel: 'Delete Client',
      onConfirm: async () => {
        setConfirmState((s) => ({ ...s, open: false }));
        try {
          await apiRequest(`/api/clients/${client.id}`, { method: 'DELETE' });
          await loadClients();
          showToast('Client deleted (historical invoices preserved).');
        } catch (err) {
          showToast(err.message, 'error');
        }
      },
    });
  }

  function handleBulkDelete() {
    if (selectedIds.size === 0) return;
    const ids = Array.from(selectedIds);
    setConfirmState({
      open: true,
      title: `Delete ${ids.length} Selected Clients`,
      message: `Are you sure you want to delete ${ids.length} selected client(s)? Generated historical invoices will still be preserved.`,
      confirmLabel: `Delete (${ids.length})`,
      onConfirm: async () => {
        setConfirmState((s) => ({ ...s, open: false }));
        try {
          await apiRequest('/api/clients/bulk-delete', { method: 'POST', body: { ids } });
          await loadClients();
          showToast(`Deleted ${ids.length} client(s).`);
        } catch (err) {
          showToast(err.message, 'error');
        }
      },
    });
  }

  async function handleImportFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || importing) return;
    setImporting(true);
    setImportSummary(null);
    const formData = new FormData();
    formData.append('file', file);
    try {
      const res = await apiRequest('/api/clients/import', { method: 'POST', body: formData });
      await loadClients();
      setImportSummary(res);
      showToast(
        `Imported ${res.imported}, updated ${res.updated || 0} client(s) & synced to monthly invoices!`
      );
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setImporting(false);
    }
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

      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Clients</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Manage Digital Amnik retainer clients, billing cycles (1–1 / 15–15), and bulk Excel/CSV import/export.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => downloadFile('/api/clients/template', {}, 'Clients_Template.xlsx')}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
            <span className="truncate">Sample Template</span>
          </button>
          <button
            type="button"
            disabled={importing}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {importing ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin shrink-0" />
            ) : (
              <Upload className="h-3.5 w-3.5 shrink-0" />
            )}
            <span className="truncate">{importing ? 'Importing...' : 'Import Excel/CSV'}</span>
          </button>
          <button
            type="button"
            onClick={() => downloadFile('/api/clients/export?format=xlsx', {}, 'Digital_Amnik_Clients.xlsx')}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Export Excel</span>
          </button>
          <button
            type="button"
            onClick={() => setModalState({ open: true, client: null })}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white"
          >
            <Plus className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Add Client</span>
          </button>
        </div>
      </div>

      {/* Post-import quick action banner */}
      {importSummary && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="text-xs text-emerald-900 space-y-1">
            <div className="font-bold text-sm">
              Excel Import Complete: {importSummary.imported} added, {importSummary.updated || 0} updated
              {importSummary.skipped ? `, ${importSummary.skipped} skipped` : ''}
            </div>
            <div>
              Active clients have been automatically added to your open Monthly Invoices tabs (ready to generate numbers &amp; download ZIP!).
            </div>
            {importSummary.errors?.length > 0 && (
              <div className="text-red-700 font-medium pt-1">
                Skipped details: {importSummary.errors.slice(0, 3).join(' | ')}
              </div>
            )}
          </div>
          {onNavigateToInvoices && (
            <button
              type="button"
              onClick={onNavigateToInvoices}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold shrink-0"
            >
              Open Monthly Invoices
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Filters & Bulk Delete */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by client name, company, email, phone, or GSTIN..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="all">All Statuses</option>
          <option value="Active">Active Only</option>
          <option value="Inactive">Inactive Only</option>
        </select>
        {selectedIds.size > 0 && (
          <button
            type="button"
            onClick={handleBulkDelete}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-red-600 hover:bg-red-700 text-white shrink-0"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete Selected ({selectedIds.size})
          </button>
        )}
      </div>

      {/* Clients List: Mobile Cards + Desktop Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading clients...</div>
        ) : clients.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <div className="text-sm font-medium text-slate-700">No clients found.</div>
            <p className="text-xs text-slate-500">
              Click &ldquo;Add Client&rdquo; or download Sample Template and import via Excel/CSV.
            </p>
          </div>
        ) : (
          <>
            <div className="md:hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
                <label className="inline-flex items-center gap-2 font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={selectedIds.size === clients.length && clients.length > 0}
                    onChange={toggleSelectAll}
                    className="rounded border-slate-300"
                  />
                  Select All ({clients.length})
                </label>
                {selectedIds.size > 0 && (
                  <span className="text-blue-600 font-semibold">{selectedIds.size} selected</span>
                )}
              </div>
              <div className="divide-y divide-slate-100">
                {clients.map((c) => (
                  <div key={c.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={selectedIds.has(c.id)}
                          onChange={() => toggleSelect(c.id)}
                          className="rounded border-slate-300 mt-1 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 text-sm truncate">{c.client_name}</div>
                          {c.company_name && (
                            <div className="text-xs text-slate-600 truncate">{c.company_name}</div>
                          )}
                          {c.gstin && <div className="text-[11px] text-slate-400 mt-0.5">GSTIN: {c.gstin}</div>}
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border shrink-0 ${
                          c.status === 'Active'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        {c.status}
                      </span>
                    </div>

                    <div className="text-xs text-slate-600 space-y-1">
                      <div className="line-clamp-2 text-slate-700">{c.service_description}</div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-500">
                        <span>{c.phone || 'No phone'}</span>
                        {c.email && <span className="truncate">{c.email}</span>}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                      <div>
                        <div className="font-bold text-slate-900 text-sm tabular-nums">
                          {formatINR(c.monthly_retainer, symbol)}
                          {c.apply_gst && <span className="ml-1 text-[10px] font-semibold text-blue-600">+ GST</span>}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Cycle: <strong>{c.billing_cycle_day}–{c.billing_cycle_day}</strong> • Due Day:{' '}
                          <strong>{c.payment_due_day}</strong> • Grace: {c.grace_period}d
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          title={c.status === 'Active' ? 'Deactivate Client' : 'Activate Client'}
                          onClick={() => handleToggleStatus(c)}
                          className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                        >
                          <Power className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Edit Client"
                          onClick={() => setModalState({ open: true, client: c })}
                          className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Delete Client"
                          onClick={() => handleDelete(c)}
                          className="p-2 rounded-lg border border-slate-200 text-slate-500 hover:text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-3 w-9">
                      <input
                        type="checkbox"
                        checked={selectedIds.size === clients.length && clients.length > 0}
                        onChange={toggleSelectAll}
                        className="rounded border-slate-300"
                      />
                    </th>
                    <th className="py-3 px-4">Client / Company</th>
                    <th className="py-3 px-4">Contact</th>
                    <th className="py-3 px-4">Service</th>
                    <th className="py-3 px-4 text-right">Monthly Retainer</th>
                    <th className="py-3 px-4">Billing Cycle &amp; Due</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {clients.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-3 align-top">
                        <input
                          type="checkbox"
                          checked={selectedIds.has(c.id)}
                          onChange={() => toggleSelect(c.id)}
                          className="rounded border-slate-300 mt-1"
                        />
                      </td>
                      <td className="py-3.5 px-4 align-top">
                        <div className="font-semibold text-slate-900 text-sm">{c.client_name}</div>
                        {c.company_name && <div className="text-slate-600">{c.company_name}</div>}
                        {c.gstin && <div className="text-[11px] text-slate-400 mt-0.5">GSTIN: {c.gstin}</div>}
                      </td>
                      <td className="py-3.5 px-4 align-top text-slate-600 space-y-0.5">
                        <div>{c.phone || '—'}</div>
                        <div className="text-slate-500">{c.email || '—'}</div>
                      </td>
                      <td className="py-3.5 px-4 align-top max-w-[240px] text-slate-600">
                        <div className="line-clamp-2">{c.service_description}</div>
                      </td>
                      <td className="py-3.5 px-4 align-top text-right font-bold text-slate-900 text-sm tabular-nums">
                        {formatINR(c.monthly_retainer, symbol)}
                        {c.apply_gst && <div className="text-[10px] font-normal text-blue-600">+ GST</div>}
                      </td>
                      <td className="py-3.5 px-4 align-top text-slate-600 whitespace-nowrap space-y-0.5">
                        <div>
                          <span className="inline-flex px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-semibold border border-blue-100">
                            {c.billing_cycle_day}–{c.billing_cycle_day} cycle
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Due Day: <strong>{c.payment_due_day}</strong> • Grace: {c.grace_period}d
                        </div>
                      </td>
                      <td className="py-3.5 px-4 align-top">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                            c.status === 'Active'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          {c.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            title={c.status === 'Active' ? 'Deactivate Client' : 'Activate Client'}
                            onClick={() => handleToggleStatus(c)}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                          >
                            <Power className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Edit Client"
                            onClick={() => setModalState({ open: true, client: c })}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Delete Client"
                            onClick={() => handleDelete(c)}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      <ClientModal
        open={modalState.open}
        client={modalState.client}
        settings={settings}
        onClose={() => setModalState({ open: false, client: null })}
        onSaved={loadClients}
      />

      <ConfirmModal
        open={confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        confirmLabel={confirmState.confirmLabel}
        variant="danger"
        onConfirm={confirmState.onConfirm}
        onClose={() => setConfirmState((s) => ({ ...s, open: false }))}
      />
    </div>
  );
}
