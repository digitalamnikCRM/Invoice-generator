import React, { useEffect, useState } from 'react';
import { X, CheckCircle2, Trash2, IndianRupee } from 'lucide-react';
import { apiRequest, formatDate, formatINR } from '../api/client';

function todayStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export default function PaymentModal({ open, invoice, currencySymbol = '₹', onClose, onSaved }) {
  const [paymentDate, setPaymentDate] = useState(todayStr());
  const [amount, setAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState('Bank Transfer');
  const [transactionRef, setTransactionRef] = useState('');
  const [notes, setNotes] = useState('');
  const [history, setHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || !invoice) return;
    setPaymentDate(todayStr());
    setAmount(String(invoice.remaining_balance ?? invoice.total_amount ?? 0));
    setPaymentMode('Bank Transfer');
    setTransactionRef('');
    setNotes('');
    setError('');
    loadHistory(invoice.id);
  }, [open, invoice]);

  async function loadHistory(invoiceId) {
    setLoadingHistory(true);
    try {
      const data = await apiRequest(`/api/payments/invoice/${invoiceId}`);
      setHistory(data.payments || []);
    } catch {
      setHistory([]);
    } finally {
      setLoadingHistory(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setError('Enter a valid amount greater than 0');
      return;
    }
    setSaving(true);
    try {
      await apiRequest('/api/payments', {
        method: 'POST',
        body: {
          invoice_id: invoice.id,
          payment_date: paymentDate,
          amount: numAmount,
          payment_mode: paymentMode,
          transaction_ref: transactionRef,
          notes,
        },
      });
      onSaved();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDeletePayment(paymentId) {
    try {
      await apiRequest(`/api/payments/${paymentId}`, { method: 'DELETE' });
      await loadHistory(invoice.id);
      onSaved();
    } catch (err) {
      setError(err.message);
    }
  }

  if (!open || !invoice) return null;

  const remaining = Number(invoice.remaining_balance || 0);
  const isFullyPaid = remaining <= 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-900/50 backdrop-blur-[1px]">
      <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-100 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-semibold text-slate-900 text-sm sm:text-base">
              {isFullyPaid ? 'Payment History' : 'Record Payment'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              {invoice.client_name} •{' '}
              {invoice.invoice_number ? `Invoice #${invoice.invoice_number}` : 'Draft Invoice'} • Due{' '}
              {formatDate(invoice.due_date)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 sm:space-y-5">
          {/* Financial Summary */}
          <div className="grid grid-cols-1 xs:grid-cols-3 sm:grid-cols-3 gap-2.5 sm:gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3 sm:p-3.5">
            <div>
              <div className="text-[11px] font-medium text-slate-500">Invoice Total</div>
              <div className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">
                {formatINR(invoice.total_amount, currencySymbol)}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Amount Received</div>
              <div className="text-sm font-bold text-emerald-700 tabular-nums mt-0.5">
                {formatINR(invoice.amount_paid, currencySymbol)}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Remaining Balance</div>
              <div
                className={`text-sm font-bold tabular-nums mt-0.5 ${
                  remaining > 0 ? 'text-orange-600' : 'text-emerald-700'
                }`}
              >
                {formatINR(remaining, currencySymbol)}
              </div>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
              {error}
            </div>
          )}

          {!isFullyPaid && (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Payment Received Date
                  </label>
                  <input
                    type="date"
                    required
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Amount Received ({currencySymbol})
                  </label>
                  <div className="relative">
                    <IndianRupee className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      max={remaining}
                      required
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      className="w-full pl-8 pr-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                    />
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    Enter less than {formatINR(remaining, currencySymbol)} to record a partial payment.
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Mode</label>
                  <select
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                  >
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="UPI">UPI</option>
                    <option value="Cash">Cash</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Transaction Reference (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="UTR / UPI Ref #"
                    value={transactionRef}
                    onChange={(e) => setTransactionRef(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Notes (Optional)</label>
                <textarea
                  rows={2}
                  placeholder="Any payment remarks..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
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
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {saving ? 'Saving...' : 'Save Payment'}
                </button>
              </div>
            </form>
          )}

          {/* Payment History */}
          <div className="border-t border-slate-200 pt-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5">
              Payment History ({history.length})
            </h4>
            {loadingHistory ? (
              <div className="text-xs text-slate-500">Loading payment records...</div>
            ) : history.length === 0 ? (
              <div className="text-xs text-slate-500 italic">No payments recorded yet.</div>
            ) : (
              <div className="space-y-2">
                {history.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 bg-slate-50/70 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-slate-900 tabular-nums">
                        {formatINR(p.amount, currencySymbol)} • {p.payment_mode}
                      </div>
                      <div className="text-slate-500 mt-0.5">
                        {formatDate(p.payment_date)}
                        {p.transaction_ref ? ` • Ref: ${p.transaction_ref}` : ''}
                        {p.notes ? ` • ${p.notes}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      title="Revert this payment entry"
                      onClick={() => handleDeletePayment(p.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
