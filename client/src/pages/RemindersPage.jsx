import React, { useEffect, useState } from 'react';
import { Bell, MessageCircle, Copy, ExternalLink, X, Users, AlertTriangle, Clock } from 'lucide-react';
import { apiRequest, formatDate, formatINR } from '../api/client';
import StatusBadge from '../components/StatusBadge';

const TABS = [
  { id: 'overdue', label: 'Overdue Payments' },
  { id: 'due_today', label: 'Due Today' },
  { id: 'due_tomorrow', label: 'Due Tomorrow' },
  { id: 'due_within_3_days', label: 'Due Within 3 Days' },
  { id: 'outstanding_clients', label: 'Clients with Balances' },
];

export default function RemindersPage({ settings }) {
  const [data, setData] = useState(null);
  const [activeTab, setActiveTab] = useState('overdue');
  const [loading, setLoading] = useState(true);
  const [waDraft, setWaDraft] = useState(null);
  const [copied, setCopied] = useState(false);

  const symbol = settings?.currency_symbol || '₹';

  useEffect(() => {
    loadReminders();
  }, []);

  async function loadReminders() {
    setLoading(true);
    try {
      const res = await apiRequest('/api/reminders');
      setData(res);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  function openWhatsAppApproval(item) {
    setCopied(false);
    setWaDraft({
      client_name: item.client_name,
      phone: item.whatsapp_phone || '',
      message: item.suggested_message,
    });
  }

  function handleSendWhatsApp() {
    if (!waDraft) return;
    const digits = String(waDraft.phone || '').replace(/\D/g, '');
    const encoded = encodeURIComponent(waDraft.message);
    const url = digits ? `https://wa.me/${digits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    setWaDraft(null);
  }

  async function handleCopy() {
    if (!waDraft) return;
    await navigator.clipboard.writeText(waDraft.message);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const counts = data?.counts || {};
  const list = data?.[activeTab] || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Payment Reminders</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Track payments due today, upcoming within 3 days, overdue accounts, and send approved WhatsApp reminders.
        </p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="bg-white rounded-xl border border-red-200 p-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-red-700">
            <AlertTriangle className="h-3.5 w-3.5" />
            Overdue
          </div>
          <div className="text-2xl font-bold text-red-600 tabular-nums mt-1.5">{counts.overdue ?? 0}</div>
        </div>
        <div className="bg-white rounded-xl border border-orange-200 p-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-orange-700">
            <Clock className="h-3.5 w-3.5" />
            Due Today
          </div>
          <div className="text-2xl font-bold text-orange-600 tabular-nums mt-1.5">{counts.due_today ?? 0}</div>
        </div>
        <div className="bg-white rounded-xl border border-orange-200 p-4">
          <div className="text-xs font-semibold text-orange-700">Due Tomorrow</div>
          <div className="text-2xl font-bold text-orange-600 tabular-nums mt-1.5">{counts.due_tomorrow ?? 0}</div>
        </div>
        <div className="bg-white rounded-xl border border-blue-200 p-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-700">
            <Bell className="h-3.5 w-3.5" />
            Due Within 3 Days
          </div>
          <div className="text-2xl font-bold text-blue-600 tabular-nums mt-1.5">
            {counts.due_within_3_days ?? 0}
          </div>
        </div>
        <div className="col-span-2 lg:col-span-1 bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
            <Users className="h-3.5 w-3.5" />
            Clients w/ Balance
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1.5">
            {counts.outstanding_clients ?? 0}
          </div>
        </div>
      </div>

      {/* Category Tabs */}
      <div className="flex flex-wrap gap-2 bg-white p-2 rounded-xl border border-slate-200 shadow-sm">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
              activeTab === t.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t.label} ({counts[t.id] ?? 0})
          </button>
        ))}
      </div>

      {/* Mobile Cards + Desktop Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading reminders...</div>
        ) : list.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No invoices in this reminder category right now.
          </div>
        ) : activeTab === 'outstanding_clients' ? (
          <>
            <div className="md:hidden divide-y divide-slate-100">
              {list.map((c) => {
                const firstInv = c.invoices[0];
                return (
                  <div key={c.key} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 text-sm truncate">{c.client_name}</div>
                        {c.company_name && <div className="text-xs text-slate-500 truncate">{c.company_name}</div>}
                        <div className="text-xs text-slate-500 mt-0.5">{c.client_phone || 'No phone'}</div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-semibold shrink-0">
                        {c.invoice_count} open
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 bg-slate-50 rounded-lg p-2.5 text-xs">
                      <div>
                        <div className="text-slate-500">Outstanding</div>
                        <div className="font-bold text-orange-600 tabular-nums">
                          {formatINR(c.outstanding_amount, symbol)}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">Overdue</div>
                        <div className="font-bold text-red-600 tabular-nums">
                          {formatINR(c.overdue_amount, symbol)}
                        </div>
                      </div>
                    </div>
                    {firstInv && (
                      <button
                        type="button"
                        onClick={() => openWhatsAppApproval(firstInv)}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        WhatsApp Reminder
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Client</th>
                    <th className="py-3 px-4">Phone</th>
                    <th className="py-3 px-4 text-right">Open Invoices</th>
                    <th className="py-3 px-4 text-right">Total Outstanding</th>
                    <th className="py-3 px-4 text-right">Overdue</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {list.map((c) => {
                    const firstInv = c.invoices[0];
                    return (
                      <tr key={c.key} className="hover:bg-slate-50/70">
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-900 text-sm">{c.client_name}</div>
                          {c.company_name && <div className="text-slate-500">{c.company_name}</div>}
                        </td>
                        <td className="py-3.5 px-4 text-slate-600">{c.client_phone || '—'}</td>
                        <td className="py-3.5 px-4 text-right font-semibold">{c.invoice_count}</td>
                        <td className="py-3.5 px-4 text-right font-bold text-orange-600 tabular-nums">
                          {formatINR(c.outstanding_amount, symbol)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-bold text-red-600 tabular-nums">
                          {formatINR(c.overdue_amount, symbol)}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          {firstInv && (
                            <button
                              type="button"
                              onClick={() => openWhatsAppApproval(firstInv)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              WhatsApp Reminder
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <>
            <div className="md:hidden divide-y divide-slate-100">
              {list.map((inv) => (
                <div key={inv.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 text-sm truncate">{inv.client_name}</div>
                      <div className="text-xs text-slate-500">{inv.client_phone || 'No phone saved'}</div>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-slate-900 text-white text-xs font-bold tabular-nums shrink-0">
                      {inv.invoice_number ? `#${inv.invoice_number}` : `Draft-${inv.id}`}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-600">
                      {inv.month_label} • Due <strong>{formatDate(inv.due_date)}</strong>
                    </span>
                    <span className="font-bold text-slate-900 text-sm tabular-nums">
                      {formatINR(inv.remaining_balance, symbol)}
                    </span>
                  </div>
                  <div>
                    <StatusBadge invoice={inv} />
                  </div>
                  <button
                    type="button"
                    onClick={() => openWhatsAppApproval(inv)}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    WhatsApp Reminder
                  </button>
                </div>
              ))}
            </div>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Invoice #</th>
                    <th className="py-3 px-4">Client</th>
                    <th className="py-3 px-4">Month / Due Date</th>
                    <th className="py-3 px-4 text-right">Remaining Balance</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">WhatsApp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {list.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-4 font-bold text-slate-900 tabular-nums">
                        {inv.invoice_number ? `#${inv.invoice_number}` : `Draft-${inv.id}`}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900 text-sm">{inv.client_name}</div>
                        <div className="text-slate-500">{inv.client_phone || 'No phone saved'}</div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600">
                        <div>{inv.month_label}</div>
                        <div className="font-semibold text-slate-800">Due: {formatDate(inv.due_date)}</div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-bold text-slate-900 tabular-nums text-sm">
                        {formatINR(inv.remaining_balance, symbol)}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge invoice={inv} />
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => openWhatsAppApproval(inv)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          WhatsApp Reminder
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* WhatsApp Approval Modal */}
      {waDraft && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-slate-900 text-sm">Review &amp; Approve WhatsApp Reminder</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Messages are never sent automatically — review before opening WhatsApp.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWaDraft(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Recipient WhatsApp Number (with country code)
                </label>
                <input
                  type="text"
                  placeholder="e.g. 919876543210"
                  value={waDraft.phone}
                  onChange={(e) => setWaDraft({ ...waDraft, phone: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Message Preview</label>
                <textarea
                  rows={4}
                  value={waDraft.message}
                  onChange={(e) => setWaDraft({ ...waDraft, message: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg leading-relaxed"
                />
              </div>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex flex-wrap justify-between gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50"
              >
                <Copy className="h-3.5 w-3.5" />
                {copied ? 'Copied!' : 'Copy Message'}
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setWaDraft(null)}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold border border-slate-300 text-slate-700 bg-white"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSendWhatsApp}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open WhatsApp
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
