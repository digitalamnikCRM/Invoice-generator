import React, { useEffect, useState } from 'react';
import { X, Save } from 'lucide-react';
import { apiRequest, formatINR } from '../api/client';

export default function InvoiceModal({ open, invoice, monthId, clients = [], settings, onClose, onSaved }) {
  const isEdit = Boolean(invoice?.id);
  const [form, setForm] = useState({
    client_id: '',
    client_name: '',
    company_name: '',
    billing_address: '',
    client_gstin: '',
    client_email: '',
    client_phone: '',
    service_description: '360° Digital Marketing Retainer',
    quantity: 1,
    rate: 0,
    apply_gst: false,
    gst_percent: 18,
    invoice_date: '',
    due_date: '',
    grace_period: 3,
    notes: '',
    generate_now: false,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (invoice) {
      setForm({
        client_id: invoice.client_id || '',
        client_name: invoice.client_name || '',
        company_name: invoice.company_name || '',
        billing_address: invoice.billing_address || '',
        client_gstin: invoice.client_gstin || '',
        client_email: invoice.client_email || '',
        client_phone: invoice.client_phone || '',
        service_description: invoice.service_description || '',
        quantity: invoice.quantity ?? 1,
        rate: invoice.rate ?? 0,
        apply_gst: Boolean(invoice.apply_gst),
        gst_percent: invoice.gst_percent ?? settings?.default_gst_percent ?? 18,
        invoice_date: invoice.invoice_date || '',
        due_date: invoice.due_date || '',
        grace_period: invoice.grace_period ?? settings?.default_grace_period ?? 3,
        notes: invoice.notes || '',
        generate_now: false,
      });
    } else {
      setForm({
        client_id: '',
        client_name: '',
        company_name: '',
        billing_address: '',
        client_gstin: '',
        client_email: '',
        client_phone: '',
        service_description: '360° Digital Marketing Retainer',
        quantity: 1,
        rate: 0,
        apply_gst: Boolean(settings?.gst_enabled),
        gst_percent: settings?.default_gst_percent ?? 18,
        invoice_date: '',
        due_date: '',
        grace_period: settings?.default_grace_period ?? 3,
        notes: '',
        generate_now: false,
      });
    }
  }, [open, invoice, settings]);

  function handleSelectClient(clientId) {
    const c = clients.find((item) => String(item.id) === String(clientId));
    if (!c) {
      setForm((prev) => ({ ...prev, client_id: '' }));
      return;
    }
    setForm((prev) => ({
      ...prev,
      client_id: c.id,
      client_name: c.client_name,
      company_name: c.company_name || '',
      billing_address: c.billing_address || '',
      client_gstin: c.gstin || '',
      client_email: c.email || '',
      client_phone: c.phone || '',
      service_description: c.service_description || prev.service_description,
      rate: c.monthly_retainer || 0,
      grace_period: c.grace_period ?? prev.grace_period,
      apply_gst: Boolean(settings?.gst_enabled) && Boolean(c.apply_gst),
    }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      if (isEdit) {
        await apiRequest(`/api/invoices/${invoice.id}`, {
          method: 'PUT',
          body: form,
        });
      } else {
        await apiRequest('/api/invoices', {
          method: 'POST',
          body: { ...form, month_id: monthId },
        });
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (!open) return null;

  const qty = Number(form.quantity || 0);
  const rate = Number(form.rate || 0);
  const subtotal = Math.round(qty * rate * 100) / 100;
  const gstAmt = form.apply_gst ? Math.round(subtotal * Number(form.gst_percent || 0)) / 100 : 0;
  const grandTotal = subtotal + gstAmt;
  const symbol = settings?.currency_symbol || '₹';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-900/50 backdrop-blur-[1px]">
      <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-100 flex items-center justify-between gap-2">
          <div>
            <h3 className="font-semibold text-slate-900 text-base">
              {isEdit
                ? `Edit Invoice ${invoice.invoice_number ? `#${invoice.invoice_number}` : '(Draft)'}`
                : 'Add Client Invoice to Month'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Changes apply only to this month without altering other months.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
              {error}
            </div>
          )}

          {!isEdit && clients.length > 0 && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Pick Existing Client (Optional)
              </label>
              <select
                value={form.client_id}
                onChange={(e) => handleSelectClient(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
              >
                <option value="">-- Custom / New Client Entry --</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.client_name} {c.company_name ? `(${c.company_name})` : ''} — {formatINR(c.monthly_retainer, symbol)}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Client Name *</label>
              <input
                type="text"
                required
                value={form.client_name}
                onChange={(e) => setForm({ ...form, client_name: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Company Name</label>
              <input
                type="text"
                value={form.company_name}
                onChange={(e) => setForm({ ...form, company_name: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Phone / WhatsApp</label>
              <input
                type="text"
                value={form.client_phone}
                onChange={(e) => setForm({ ...form, client_phone: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
              <input
                type="email"
                value={form.client_email}
                onChange={(e) => setForm({ ...form, client_email: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Billing Address</label>
              <textarea
                rows={2}
                value={form.billing_address}
                onChange={(e) => setForm({ ...form, billing_address: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Client GSTIN (Optional)</label>
              <input
                type="text"
                value={form.client_gstin}
                onChange={(e) => setForm({ ...form, client_gstin: e.target.value.toUpperCase() })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Service Description *</label>
            <input
              type="text"
              required
              value={form.service_description}
              onChange={(e) => setForm({ ...form, service_description: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Quantity</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={form.quantity}
                onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Rate ({symbol})</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={form.rate}
                onChange={(e) => setForm({ ...form, rate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Apply GST</label>
              <label className="flex items-center gap-2 px-3 py-2 border border-slate-300 rounded-lg text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.apply_gst}
                  onChange={(e) => setForm({ ...form, apply_gst: e.target.checked })}
                  className="rounded border-slate-300"
                />
                <span>{form.apply_gst ? 'Yes' : 'No'}</span>
              </label>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">GST %</label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="100"
                disabled={!form.apply_gst}
                value={form.gst_percent}
                onChange={(e) => setForm({ ...form, gst_percent: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums disabled:bg-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Invoice Date</label>
              <input
                type="date"
                value={form.invoice_date}
                onChange={(e) => setForm({ ...form, invoice_date: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Due Date</label>
              <input
                type="date"
                value={form.due_date}
                onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Grace Period (Days)</label>
              <input
                type="number"
                min="0"
                max="90"
                value={form.grace_period}
                onChange={(e) => setForm({ ...form, grace_period: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
              />
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-600">
              Subtotal: <strong className="text-slate-900">{formatINR(subtotal, symbol)}</strong>
              {form.apply_gst ? ` + GST (${form.gst_percent}%): ${formatINR(gstAmt, symbol)}` : ''}
            </span>
            <span className="text-sm font-bold text-slate-900">
              Grand Total: {formatINR(grandTotal, symbol)}
            </span>
          </div>

          {!isEdit && (
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={form.generate_now}
                onChange={(e) => setForm({ ...form, generate_now: e.target.checked })}
                className="rounded border-slate-300"
              />
              Assign sequential invoice number immediately upon saving
            </label>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Saving...' : isEdit ? 'Update Invoice' : 'Add Invoice'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
