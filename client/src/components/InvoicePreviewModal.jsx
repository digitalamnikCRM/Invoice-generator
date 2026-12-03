import React, { useEffect, useRef, useState } from 'react';
import { X, FileImage, FileText, Hash } from 'lucide-react';
import { apiRequest, downloadFile, fetchText } from '../api/client';

export default function InvoicePreviewModal({ open, invoice, onClose, onUpdated }) {
  const [html, setHtml] = useState('');
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState('');
  const [error, setError] = useState('');
  const [scale, setScale] = useState(1);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open || !invoice) return;
    loadPreview(invoice.id);
  }, [open, invoice]);

  useEffect(() => {
    if (!open) return;
    const el = containerRef.current;
    if (!el) return;

    const updateScale = () => {
      const availableWidth = Math.max(260, el.clientWidth - 24);
      setScale(Math.min(1, availableWidth / 794));
    };
    updateScale();

    const ro = new ResizeObserver(updateScale);
    ro.observe(el);
    window.addEventListener('resize', updateScale);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateScale);
    };
  }, [open, html]);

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

  const scaledWidth = Math.round(794 * scale);
  const scaledHeight = Math.round(1122 * scale);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-5 bg-slate-900/60 backdrop-blur-[1px]">
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-4xl h-[94vh] sm:h-[92vh] flex flex-col overflow-hidden">
        <div className="px-3.5 sm:px-5 py-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 bg-white">
          <div className="flex items-center justify-between gap-2 min-w-0">
            <h3 className="font-semibold text-slate-900 text-xs sm:text-sm truncate">
              Preview — {invoice.client_name}{' '}
              {invoice.invoice_number ? `(#${invoice.invoice_number})` : '(Draft)'}
            </h3>
            <button
              type="button"
              onClick={onClose}
              className="sm:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {!invoice.invoice_number && (
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={handleGenerateNumber}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50"
              >
                <Hash className="h-3.5 w-3.5" />
                {busyAction === 'generate' ? 'Assigning...' : 'Generate #'}
              </button>
            )}
            <button
              type="button"
              disabled={Boolean(busyAction)}
              onClick={() => handleDownload('pdf')}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white disabled:opacity-50"
            >
              <FileText className="h-3.5 w-3.5" />
              {busyAction === 'pdf' ? 'Rendering...' : 'Download PDF'}
            </button>
            <button
              type="button"
              disabled={Boolean(busyAction)}
              onClick={() => handleDownload('jpg')}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 disabled:opacity-50"
            >
              <FileImage className="h-3.5 w-3.5" />
              {busyAction === 'jpg' ? 'Rendering...' : 'Download JPG'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="hidden sm:inline-flex p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {error && (
          <div className="px-4 py-2 bg-red-50 border-b border-red-200 text-xs text-red-700">{error}</div>
        )}

        <div ref={containerRef} className="flex-1 bg-slate-100 p-3 overflow-y-auto overflow-x-hidden flex justify-center items-start">
          {loading ? (
            <div className="self-center text-sm text-slate-500">Loading invoice preview...</div>
          ) : (
            <div
              style={{ width: `${scaledWidth}px`, height: `${scaledHeight}px` }}
              className="relative shrink-0 bg-white shadow-md rounded-md border border-slate-200 overflow-hidden"
            >
              <iframe
                title="Invoice Preview"
                srcDoc={html}
                style={{
                  width: '794px',
                  height: '1122px',
                  transform: `scale(${scale})`,
                  transformOrigin: 'top left',
                }}
                className="border-0 block"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
