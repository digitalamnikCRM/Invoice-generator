import React, { useEffect, useRef, useState } from 'react';
import { Save, Upload, Trash2, Database, Download, ShieldCheck } from 'lucide-react';
import { apiRequest, downloadFile, setToken } from '../api/client';

const THEME_PRESETS = [
  { label: 'Digital Amnik Brown', hex: '#5B4D3F' },
  { label: 'Navy Slate', hex: '#0F172A' },
  { label: 'Royal Blue', hex: '#1D4ED8' },
  { label: 'Emerald', hex: '#047857' },
  { label: 'Burgundy', hex: '#9F1239' },
];

export default function SettingsPage({ settings, onSettingsUpdated, user, onUserUpdated }) {
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);

  const [secForm, setSecForm] = useState({
    name: user?.name || '',
    email: user?.email || '',
    currentPassword: '',
    newPassword: '',
  });
  const [secSaving, setSecSaving] = useState(false);

  const logoRef = useRef(null);
  const sigRef = useRef(null);
  const restoreRef = useRef(null);

  useEffect(() => {
    if (settings) {
      setForm({ ...settings });
    }
  }, [settings]);

  function showToast(msg, type = 'success') {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  }

  async function handleSaveSettings(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest('/api/settings', { method: 'PUT', body: form });
      onSettingsUpdated(res.settings);
      showToast('Settings saved successfully');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleUploadImage(type, e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    try {
      const endpoint = type === 'logo' ? '/api/settings/upload-logo' : '/api/settings/upload-signature';
      const res = await apiRequest(endpoint, { method: 'POST', body: fd });
      onSettingsUpdated(res.settings);
      showToast(`${type === 'logo' ? 'Business logo' : 'Signature'} uploaded.`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function handleRemoveImage(type) {
    try {
      const res = await apiRequest(`/api/settings/${type}`, { method: 'DELETE' });
      onSettingsUpdated(res.settings);
      showToast(`${type === 'logo' ? 'Logo' : 'Signature'} removed.`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function handleRestoreBackup(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      await apiRequest('/api/settings/restore', { method: 'POST', body: json });
      showToast('Database backup restored successfully!');
    } catch (err) {
      showToast(`Restore failed: ${err.message}`, 'error');
    }
  }

  async function handleUpdateSecurity(e) {
    e.preventDefault();
    setSecSaving(true);
    try {
      const res = await apiRequest('/api/auth/change-password', { method: 'POST', body: secForm });
      setToken(res.token);
      onUserUpdated(res.user);
      setSecForm((s) => ({ ...s, currentPassword: '', newPassword: '' }));
      showToast('Login credentials updated.');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSecSaving(false);
    }
  }

  if (!form) return null;

  return (
    <div className="space-y-6 max-w-5xl">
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

      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Application Settings</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Configure Digital Amnik branding, invoice sequence, GST, bank/UPI details, and database backups.
        </p>
      </div>

      <form onSubmit={handleSaveSettings} className="space-y-6">
        {/* Branding & Uploads */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-5">
          <h2 className="font-semibold text-slate-900 text-base border-b border-slate-100 pb-3">
            Business Identity &amp; Branding
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="text-xs font-semibold text-slate-700">Digital Amnik Logo</div>
              <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
                {form.logo_url ? (
                  <img
                    src={form.logo_url}
                    alt="Logo"
                    className="h-16 max-w-[140px] object-contain bg-white p-1.5 rounded-lg border border-slate-200"
                  />
                ) : (
                  <div className="h-16 w-16 rounded-lg bg-slate-900 text-white flex items-center justify-center font-bold">
                    DA
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  <input
                    ref={logoRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleUploadImage('logo', e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => logoRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-100"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Upload Logo
                  </button>
                  {form.logo_url && (
                    <button
                      type="button"
                      onClick={() => handleRemoveImage('logo')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="text-xs font-semibold text-slate-700">Authorized Signature Image</div>
              <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
                {form.signature_url ? (
                  <img
                    src={form.signature_url}
                    alt="Signature"
                    className="h-16 max-w-[140px] object-contain bg-white p-1.5 rounded-lg border border-slate-200"
                  />
                ) : (
                  <div className="h-16 w-28 rounded-lg border border-dashed border-slate-300 bg-white flex items-center justify-center text-[11px] text-slate-400">
                    No signature
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  <input
                    ref={sigRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleUploadImage('signature', e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => sigRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-100"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Upload Signature
                  </button>
                  {form.signature_url && (
                    <button
                      type="button"
                      onClick={() => handleRemoveImage('signature')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Business Name</label>
              <input
                type="text"
                required
                value={form.business_name}
                onChange={(e) => setForm({ ...form, business_name: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Business Type / Tagline</label>
              <input
                type="text"
                value={form.business_type}
                onChange={(e) => setForm({ ...form, business_type: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Business Email</label>
              <input
                type="email"
                placeholder="Enter your agency email"
                value={form.business_email}
                onChange={(e) => setForm({ ...form, business_email: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Business Phone</label>
              <input
                type="text"
                placeholder="Enter your phone number"
                value={form.business_phone}
                onChange={(e) => setForm({ ...form, business_phone: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Website</label>
              <input
                type="text"
                placeholder="e.g. digitalamnik.com"
                value={form.business_website}
                onChange={(e) => setForm({ ...form, business_website: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Agency GSTIN (Optional)</label>
              <input
                type="text"
                placeholder="Leave blank if non-GST"
                value={form.business_gstin}
                onChange={(e) => setForm({ ...form, business_gstin: e.target.value.toUpperCase() })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Business Address</label>
              <textarea
                rows={2}
                placeholder="Enter your business address"
                value={form.business_address}
                onChange={(e) => setForm({ ...form, business_address: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Authorized Signatory Name</label>
              <input
                type="text"
                placeholder="Name printed below signature"
                value={form.authorized_signatory}
                onChange={(e) => setForm({ ...form, authorized_signatory: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
        </div>

        {/* Invoice Numbering, GST & Grace Period */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-5">
          <h2 className="font-semibold text-slate-900 text-base border-b border-slate-100 pb-3">
            Invoice Sequence, Tax &amp; Payment Rules
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Invoice Number Prefix
              </label>
              <input
                type="text"
                placeholder="DA\26-27\"
                value={form.invoice_prefix ?? 'DA\\26-27\\'}
                onChange={(e) => setForm({ ...form, invoice_prefix: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <div className="text-[11px] text-slate-500 mt-1">
                Preview: {(form.invoice_prefix ?? 'DA\\26-27\\')}{form.invoice_start_number}
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Starting Invoice Number
              </label>
              <input
                type="number"
                min="1"
                required
                value={form.invoice_start_number}
                onChange={(e) => setForm({ ...form, invoice_start_number: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
              />
              <div className="text-[11px] text-slate-500 mt-1">
                Last issued: #{form.last_invoice_number} (Next: #
                {Math.max(Number(form.last_invoice_number || 0) + 1, Number(form.invoice_start_number || 55))})
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Default Grace Period (Days)
              </label>
              <input
                type="number"
                min="0"
                max="90"
                required
                value={form.default_grace_period}
                onChange={(e) => setForm({ ...form, default_grace_period: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Default GST %</label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="100"
                value={form.default_gst_percent}
                onChange={(e) => setForm({ ...form, default_gst_percent: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Currency Symbol</label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={form.currency_code}
                  onChange={(e) => setForm({ ...form, currency_code: e.target.value })}
                  className="px-2.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  value={form.currency_symbol}
                  onChange={(e) => setForm({ ...form, currency_symbol: e.target.value })}
                  className="px-2.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(form.gst_enabled)}
              onChange={(e) => setForm({ ...form, gst_enabled: e.target.checked })}
              className="rounded border-slate-300"
            />
            Enable GST on invoices by default (can still be toggled per client or invoice)
          </label>
        </div>

        {/* Bank & UPI Details */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-5">
          <div>
            <h2 className="font-semibold text-slate-900 text-base">Bank Account &amp; UPI Details</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Only fields you fill in will appear on generated invoices.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Account Holder Name</label>
              <input
                type="text"
                value={form.bank_account_name}
                onChange={(e) => setForm({ ...form, bank_account_name: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Account Number</label>
              <input
                type="text"
                value={form.bank_account_number}
                onChange={(e) => setForm({ ...form, bank_account_number: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">IFSC Code</label>
              <input
                type="text"
                value={form.bank_ifsc}
                onChange={(e) => setForm({ ...form, bank_ifsc: e.target.value.toUpperCase() })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Bank Name</label>
              <input
                type="text"
                value={form.bank_name}
                onChange={(e) => setForm({ ...form, bank_name: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Branch</label>
              <input
                type="text"
                value={form.bank_branch}
                onChange={(e) => setForm({ ...form, bank_branch: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">UPI ID</label>
              <input
                type="text"
                placeholder="yourname@upi"
                value={form.upi_id}
                onChange={(e) => setForm({ ...form, upi_id: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
        </div>

        {/* Invoice Template Appearance */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
          <h2 className="font-semibold text-slate-900 text-base border-b border-slate-100 pb-3">
            Invoice Appearance &amp; Terms
          </h2>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">Invoice Accent Colour Theme</label>
            <div className="flex flex-wrap items-center gap-2.5">
              {THEME_PRESETS.map((p) => (
                <button
                  key={p.hex}
                  type="button"
                  onClick={() => setForm({ ...form, invoice_theme_color: p.hex })}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                    form.invoice_theme_color === p.hex
                      ? 'border-slate-900 bg-slate-100'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: p.hex }} />
                  {p.label}
                </button>
              ))}
              <input
                type="color"
                value={form.invoice_theme_color || '#0F172A'}
                onChange={(e) => setForm({ ...form, invoice_theme_color: e.target.value })}
                className="h-8 w-10 rounded border border-slate-300 cursor-pointer"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Terms</label>
              <textarea
                rows={2}
                value={form.payment_terms}
                onChange={(e) => setForm({ ...form, payment_terms: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Invoice Footer</label>
              <textarea
                rows={2}
                value={form.invoice_footer}
                onChange={(e) => setForm({ ...form, invoice_footer: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Saving...' : 'Save All Settings'}
            </button>
          </div>
        </div>
      </form>

      {/* Database Backup & Account Security */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-blue-600" />
            <h2 className="font-semibold text-slate-900 text-base">Database Backup &amp; Export</h2>
          </div>
          <p className="text-xs text-slate-500 leading-relaxed">
            Download a complete backup of all clients, monthly tabs, sequential invoices, and payment history.
          </p>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => downloadFile('/api/settings/backup?format=json', {}, 'digital_amnik_backup.json')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" />
              Export JSON Backup
            </button>
            <button
              type="button"
              onClick={() => downloadFile('/api/settings/backup?format=db', {}, 'digital_amnik_backup.db')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              Download SQLite .db
            </button>
            <input
              ref={restoreRef}
              type="file"
              accept=".json"
              onChange={handleRestoreBackup}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => restoreRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50"
            >
              <Upload className="h-3.5 w-3.5" />
              Restore JSON Backup
            </button>
          </div>
        </div>

        <form onSubmit={handleUpdateSecurity} className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-3.5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            <h2 className="font-semibold text-slate-900 text-base">Account &amp; Password</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Admin Name</label>
              <input
                type="text"
                value={secForm.name}
                onChange={(e) => setSecForm({ ...secForm, name: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Login Email</label>
              <input
                type="email"
                value={secForm.email}
                onChange={(e) => setSecForm({ ...secForm, email: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Current Password *</label>
              <input
                type="password"
                required
                value={secForm.currentPassword}
                onChange={(e) => setSecForm({ ...secForm, currentPassword: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">New Password (Optional)</label>
              <input
                type="password"
                placeholder="Min 6 chars"
                value={secForm.newPassword}
                onChange={(e) => setSecForm({ ...secForm, newPassword: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={secSaving}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white disabled:opacity-50"
            >
              {secSaving ? 'Updating...' : 'Update Credentials'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
