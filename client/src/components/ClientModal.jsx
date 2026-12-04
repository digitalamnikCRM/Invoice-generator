import React, { useEffect, useState } from 'react';
import { X, Save } from 'lucide-react';
import { apiRequest } from '../api/client';

const EMPTY_CLIENT = {
  client_name: '',
  company_name: '',
  billing_address: '',
  gstin: '',
  email: '',
  phone: '',
  monthly_retainer: '',
  billing_cycle_day: 1,
  payment_due_day: 1,
  grace_period: 3,
  service_description: 'Social media marketing',
  apply_gst: false,
  status: 'Active',
};

export default function ClientModal({ open, client, settings, onClose, onSaved }) {
  const isEdit = Boolean(client?.id);
  const [form, setForm] = useState(EMPTY_CLIENT);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (client) {
      setForm({
        client_name: client.client_name || '',
        company_name: client.company_name || '',
        billing_address: client.billing_address || '',
        gstin: client.gstin || '',
        email: client.email || '',
        phone: client.phone || '',
        monthly_retainer: client.monthly_retainer ?? 0,
        billing_cycle_day: client.billing_cycle_day ?? client.payment_due_day ?? 1,
        payment_due_day: client.payment_due_day ?? 1,
        grace_period: client.grace_period ?? settings?.default_grace_period ?? 3,
        service_description: client.service_description || 'Social media marketing',
        apply_gst: Boolean(client.apply_gst),
        status: client.status || 'Active',
      });
    } else {
      setForm({
        ...EMPTY_CLIENT,
        grace_period: settings?.default_grace_period ?? 3,
        apply_gst: Boolean(settings?.gst_enabled),
      });
    }
  }, [open, client, settings]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      if (isEdit) {
        await apiRequest(`/api/clients/${client.id}`, { method: 'PUT', body: form });
      } else {
        await apiRequest('/api/clients', { method: 'POST', body: form });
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

  const symbol = settings?.currency_symbol || '₹';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-900/50 backdrop-blur-[1px]">
      <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-100 flex items-center justify-between gap-2">
          <div>
            <h3 className="font-semibold text-slate-900 text-base">
              {isEdit ? 'Edit Client' : 'Add New Client'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Active clients are automatically carried forward when creating new billing months.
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
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Phone / WhatsApp</label>
              <input
                type="text"
                placeholder="e.g. 9876543210"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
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
              <label className="block text-xs font-semibold text-slate-700 mb-1">GSTIN (Optional)</label>
              <input
                type="text"
                value={form.gstin}
                onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Monthly Retainer ({symbol}) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={form.monthly_retainer}
                onChange={(e) => setForm({ ...form, monthly_retainer: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Billing Cycle (Month)</label>
              <select
                value={
                  form.billing_cycle_day === 1
                    ? '1'
                    : form.billing_cycle_day === 15
                    ? '15'
                    : 'custom'
                }
                onChange={(e) => {
                  const v = e.target.value;
                  if (v === '1') {
                    setForm({ ...form, billing_cycle_day: 1, payment_due_day: 1 });
                  } else if (v === '15') {
                    setForm({ ...form, billing_cycle_day: 15, payment_due_day: 15 });
                  }
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="1">1st to 1st (1–1)</option>
                <option value="15">15th to 15th (15–15)</option>
                <option value="custom">Custom Day ({form.billing_cycle_day})</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Due Day (1–31)</label>
              <input
                type="number"
                min="1"
                max="31"
                required
                value={form.payment_due_day}
                onChange={(e) => {
                  const day = Number(e.target.value);
                  setForm({ ...form, payment_due_day: day, billing_cycle_day: day });
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Grace Period (Days)</label>
              <input
                type="number"
                min="0"
                max="90"
                required
                value={form.grace_period}
                onChange={(e) => setForm({ ...form, grace_period: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Service Description</label>
            <input
              type="text"
              value={form.service_description}
              onChange={(e) => setForm({ ...form, service_description: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-center">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Client Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer pt-4">
              <input
                type="checkbox"
                checked={form.apply_gst}
                onChange={(e) => setForm({ ...form, apply_gst: e.target.checked })}
                className="rounded border-slate-300"
              />
              Apply GST for this client (when GST is enabled in Settings)
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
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
              {saving ? 'Saving...' : isEdit ? 'Update Client' : 'Create Client'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
