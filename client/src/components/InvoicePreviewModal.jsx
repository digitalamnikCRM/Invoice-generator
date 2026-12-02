import React, { useEffect, useState } from 'react';
import { X, Download, FileImage, FileText, Hash } from 'lucide-react';
import { apiRequest, downloadFile, fetchText } from '../api/client';

export default function InvoicePreviewModal({ open, invoice, onClose, onUpdated }) {
  const [html, setHtml] = useState('');
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || !invoice) return;
    loadPreview(invoice.id);
  }, [open, invoice]);

  async function loadPreview(id) {
    setLoading(true);
    setError('');
    try {
      const content = await fetchText(`/api/downloads/invoice/${id}/preview`);
      setHtml(content);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleGenerateNumber() {
    setBusyAction('generate');
    setError('');
    try {
      await apiRequest(`/api/invoices/${invoice.id}/generate`, { method: 'POST' });
      await loadPreview(invoice.id);
      if (onUpdated) onUpdated();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyAction('');
    }
  }

  async function handleDownload(type) {
    setBusyAction(type);
    setError('');
    try {
      if (type === 'pdf') {
        await downloadFile(`/api/downloads/invoice/${invoice.id}/pdf`, {}, `Invoice_${invoice.id}.pdf`);
      } else {
        await downloadFile(`/api/downloads/invoice/${invoice.id}/image?format=jpg`, {}, `Invoice_${invoice.id}.jpg`);
      }
      await loadPreview(invoice.id);
      if (onUpdated) onUpdated();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyAction('');
    }
  }

  if (!open || !invoice) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-[1px]">
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-4xl h-[92vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-white">
          <div>
            <h3 className="font-semibold text-slate-900 text-sm">
              Invoice Preview — {invoice.client_name}{' '}
              {invoice.invoice_number ? `(#${invoice.invoice_number})` : '(Draft)'}
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!invoice.invoice_number && (
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={handleGenerateNumber}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50"
              >
                <Hash className="h-3.5 w-3.5" />
                {busyAction === 'generate' ? 'Assigning...' : 'Generate Invoice #'}
              </button>
            )}
            <button
              type="button"
              disabled={Boolean(busyAction)}
              onClick={() => handleDownload('pdf')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white disabled:opacity-50"
            >
              <FileText className="h-3.5 w-3.5" />
              {busyAction === 'pdf' ? 'Rendering PDF...' : 'Download PDF'}
            </button>
            <button
              type="button"
              disabled={Boolean(busyAction)}
              onClick={() => handleDownload('jpg')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 disabled:opacity-50"
            >
              <FileImage className="h-3.5 w-3.5" />
              {busyAction === 'jpg' ? 'Rendering JPG...' : 'Download JPG'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {error && (
          <div className="px-5 py-2 bg-red-50 border-b border-red-200 text-xs text-red-700">{error}</div>
        )}

        <div className="flex-1 bg-slate-100 p-4 overflow-auto flex justify-center">
          {loading ? (
            <div className="self-center text-sm text-slate-500">Loading invoice preview...</div>
          ) : (
            <iframe
              title="Invoice Preview"
              srcDoc={html}
              className="w-[820px] min-h-[1140px] bg-white shadow-md rounded-md border border-slate-200"
            />
          )}
        </div>
      </div>
    </div>
  );
}
