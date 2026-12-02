const express = require('express');
const archiver = require('archiver');
const { getDb } = require('../db');
const { assignInvoiceNumber, assignInvoiceNumbersBulk } = require('../services/invoiceNumber');
const { renderInvoiceHtml } = require('../services/invoiceTemplate');
const { htmlToPdfBuffer, htmlToImageBuffer } = require('../services/renderer');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

function sanitizeFilePart(str) {
  return (
    String(str || 'Client')
      .trim()
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'Client'
  );
}

function makeInvoiceFilename(invoice, ext) {
  const num = invoice.invoice_number ?? `Draft_${invoice.id}`;
  const clientPart = sanitizeFilePart(invoice.client_name);
  return `Invoice_${num}_${clientPart}.${ext}`;
}

async function getInvoiceAndSettings(db, invoiceId, ensureNumber = true) {
  if (ensureNumber) {
    await assignInvoiceNumber(db, Number(invoiceId));
  }
  const invoice = await db.get(
    `SELECT i.*, bm.month_key, bm.label AS month_label
     FROM invoices i JOIN billing_months bm ON bm.id = i.month_id
     WHERE i.id = ?`,
    [Number(invoiceId)]
  );
  if (!invoice) {
    throw new Error('Invoice not found');
  }
  const settings = await db.get('SELECT * FROM settings WHERE id = 1');
  return { invoice, settings };
}

router.get(
  '/invoice/:id/preview',
  asyncHandler(async (req, res) => {
    try {
      const db = getDb();
      const { invoice, settings } = await getInvoiceAndSettings(db, req.params.id, false);
      const html = renderInvoiceHtml(invoice, settings);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.send(html);
    } catch (err) {
      return res.status(404).json({ error: err.message });
    }
  })
);

router.get(
  '/invoice/:id/pdf',
  asyncHandler(async (req, res) => {
    try {
      const db = getDb();
      const { invoice, settings } = await getInvoiceAndSettings(db, req.params.id, true);
      const html = renderInvoiceHtml(invoice, settings);
      const pdfBuffer = await htmlToPdfBuffer(html);
      const filename = makeInvoiceFilename(invoice, 'pdf');
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      return res.send(pdfBuffer);
    } catch (err) {
      return res.status(500).json({ error: `Failed to generate PDF: ${err.message}` });
    }
  })
);

router.get(
  '/invoice/:id/image',
  asyncHandler(async (req, res) => {
    try {
      const format = req.query.format === 'png' ? 'png' : 'jpg';
      const db = getDb();
      const { invoice, settings } = await getInvoiceAndSettings(db, req.params.id, true);
      const html = renderInvoiceHtml(invoice, settings);
      const imgBuffer = await htmlToImageBuffer(html, format === 'png' ? 'png' : 'jpeg');
      const filename = makeInvoiceFilename(invoice, format);
      res.setHeader('Content-Type', format === 'png' ? 'image/png' : 'image/jpeg');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      return res.send(imgBuffer);
    } catch (err) {
      return res.status(500).json({ error: `Failed to generate image: ${err.message}` });
    }
  })
);

router.post(
  '/bulk-zip',
  asyncHandler(async (req, res) => {
    try {
      const db = getDb();
      const { month_id, invoice_ids, format = 'jpg' } = req.body || {};
      const zipMode = ['jpg', 'pdf', 'both'].includes(format) ? format : 'jpg';

      let targetIds = [];
      if (Array.isArray(invoice_ids) && invoice_ids.length > 0) {
        targetIds = invoice_ids.map(Number).filter(Number.isInteger);
      } else if (month_id) {
        const rows = await db.all(
          'SELECT id FROM invoices WHERE month_id = ? ORDER BY due_date ASC, client_name ASC',
          [Number(month_id)]
        );
        targetIds = rows.map((r) => r.id);
      }

      if (targetIds.length === 0) {
        return res.status(400).json({ error: 'No invoices selected for download' });
      }

      await assignInvoiceNumbersBulk(db, targetIds);

      const placeholders = targetIds.map(() => '?').join(',');
      const invoices = await db.all(
        `SELECT i.*, bm.month_key, bm.label AS month_label
         FROM invoices i JOIN billing_months bm ON bm.id = i.month_id
         WHERE i.id IN (${placeholders})
         ORDER BY i.invoice_number ASC`,
        targetIds
      );

      if (invoices.length === 0) {
        return res.status(404).json({ error: 'No matching invoices found' });
      }

      const settings = await db.get('SELECT * FROM settings WHERE id = 1');
      const monthTag = sanitizeFilePart(invoices[0]?.month_label || 'Invoices');
      const zipFilename = `Digital_Amnik_${monthTag}_${zipMode.toUpperCase()}.zip`;

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${zipFilename}"`);

      const archive = archiver('zip', { zlib: { level: 9 } });
      archive.on('error', (err) => {
        if (!res.headersSent) {
          res.status(500).json({ error: err.message });
        }
      });
      archive.pipe(res);

      for (const inv of invoices) {
        const html = renderInvoiceHtml(inv, settings);
        if (zipMode === 'jpg' || zipMode === 'both') {
          const jpgBuffer = await htmlToImageBuffer(html, 'jpeg');
          const name = makeInvoiceFilename(inv, 'jpg');
          archive.append(jpgBuffer, { name: zipMode === 'both' ? `JPG/${name}` : name });
        }
        if (zipMode === 'pdf' || zipMode === 'both') {
          const pdfBuffer = await htmlToPdfBuffer(html);
          const name = makeInvoiceFilename(inv, 'pdf');
          archive.append(pdfBuffer, { name: zipMode === 'both' ? `PDF/${name}` : name });
        }
      }

      await archive.finalize();
    } catch (err) {
      if (!res.headersSent) {
        return res.status(500).json({ error: `Bulk ZIP failed: ${err.message}` });
      }
    }
  })
);

module.exports = router;
