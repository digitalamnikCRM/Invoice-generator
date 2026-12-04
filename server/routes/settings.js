const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const multer = require('multer');
const { getDb, getDbPath, getUploadsDir } = require('../db');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

const uploadImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 3 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = /^image\/(png|jpeg|jpg|webp|svg\+xml)$/i.test(file.mimetype);
    cb(ok ? null : new Error('Only PNG, JPG, WEBP, or SVG images are allowed'), ok);
  },
});

const SETTINGS_PUBLIC_COLS = `
  id, business_name, business_type, business_address, business_email, business_phone,
  business_website, business_gstin, logo_path, signature_path, authorized_signatory,
  currency_code, currency_symbol, invoice_prefix, invoice_start_number, gst_enabled,
  default_gst_percent, default_grace_period, bank_account_name, bank_account_number,
  bank_ifsc, bank_name, bank_branch, upi_id, payment_terms, invoice_footer,
  invoice_theme_color, updated_at,
  (logo_data <> '' OR logo_path <> '') AS has_logo,
  (signature_data <> '' OR signature_path <> '') AS has_signature
`;

function serializeSettings(row, seqRow) {
  const version = encodeURIComponent(row.updated_at || '');
  const hasLogo = Boolean(row.has_logo || row.logo_data || row.logo_path);
  const hasSignature = Boolean(row.has_signature || row.signature_data || row.signature_path);
  const { logo_data, signature_data, has_logo, has_signature, ...safeRow } = row;
  return {
    ...safeRow,
    gst_enabled: Boolean(row.gst_enabled),
    logo_url: hasLogo ? `/api/settings/asset/logo?v=${version}` : '',
    signature_url: hasSignature ? `/api/settings/asset/signature?v=${version}` : '',
    last_invoice_number: seqRow?.last_number ?? 54,
  };
}

async function getPublicSettings(db) {
  const [settings, seq] = await Promise.all([
    db.get(`SELECT ${SETTINGS_PUBLIC_COLS} FROM settings WHERE id = 1`),
    db.get('SELECT last_number FROM invoice_sequence WHERE id = 1'),
  ]);
  return serializeSettings(settings, seq);
}

function parseDataUri(dataUri) {
  const match = /^data:([^;]+);base64,(.+)$/s.exec(String(dataUri || ''));
  if (!match) return null;
  return {
    mime: match[1],
    buffer: Buffer.from(match[2], 'base64'),
  };
}

router.get(
  '/',
  asyncHandler(async (_req, res) => {
    const db = getDb();
    return res.json({ settings: await getPublicSettings(db) });
  })
);

router.put(
  '/',
  asyncHandler(async (req, res) => {
    try {
      const db = getDb();
      const current = await db.get('SELECT * FROM settings WHERE id = 1');
      const b = req.body || {};

      const startNum = Math.max(1, Number(b.invoice_start_number ?? current.invoice_start_number));
      if (!Number.isInteger(startNum)) {
        return res.status(400).json({ error: 'Starting invoice number must be a positive integer' });
      }
      const defaultGst = Math.max(0, Math.min(100, Number(b.default_gst_percent ?? current.default_gst_percent)));
      const defaultGrace = Math.max(0, Math.min(90, Number(b.default_grace_period ?? current.default_grace_period)));

      await db.transaction(async (tx) => {
        await tx.run(
          `UPDATE settings SET
            business_name = ?, business_type = ?, business_address = ?, business_email = ?,
            business_phone = ?, business_website = ?, business_gstin = ?, authorized_signatory = ?,
            currency_code = ?, currency_symbol = ?, invoice_prefix = ?, invoice_start_number = ?, gst_enabled = ?,
            default_gst_percent = ?, default_grace_period = ?,
            bank_account_name = ?, bank_account_number = ?, bank_ifsc = ?, bank_name = ?, bank_branch = ?,
            upi_id = ?, payment_terms = ?, invoice_footer = ?, invoice_theme_color = ?, updated_at = ?
          WHERE id = 1`,
          [
            String(b.business_name ?? current.business_name).trim() || 'Digital Amnik',
            String(b.business_type ?? current.business_type).trim(),
            String(b.business_address ?? current.business_address).trim(),
            String(b.business_email ?? current.business_email).trim(),
            String(b.business_phone ?? current.business_phone).trim(),
            String(b.business_website ?? current.business_website).trim(),
            String(b.business_gstin ?? current.business_gstin).trim().toUpperCase(),
            String(b.authorized_signatory ?? current.authorized_signatory).trim(),
            String(b.currency_code ?? current.currency_code).trim() || 'INR',
            String(b.currency_symbol ?? current.currency_symbol).trim() || '₹',
            String(b.invoice_prefix ?? current.invoice_prefix ?? 'DA\\26-27\\').trim(),
            startNum,
            b.gst_enabled !== undefined ? (b.gst_enabled ? 1 : 0) : current.gst_enabled,
            defaultGst,
            Math.round(defaultGrace),
            String(b.bank_account_name ?? current.bank_account_name).trim(),
            String(b.bank_account_number ?? current.bank_account_number).trim(),
            String(b.bank_ifsc ?? current.bank_ifsc).trim().toUpperCase(),
            String(b.bank_name ?? current.bank_name).trim(),
            String(b.bank_branch ?? current.bank_branch).trim(),
            String(b.upi_id ?? current.upi_id).trim(),
            String(b.payment_terms ?? current.payment_terms).trim(),
            String(b.invoice_footer ?? current.invoice_footer).trim(),
            /^#[0-9A-Fa-f]{6}$/.test(String(b.invoice_theme_color || ''))
              ? b.invoice_theme_color
              : current.invoice_theme_color,
            new Date().toISOString(),
          ]
        );

        const maxRow = await tx.get('SELECT COALESCE(MAX(invoice_number), 0) AS max_num FROM invoices');
        const nextFloor = Math.max(Number(maxRow?.max_num || 0), startNum - 1);
        await tx.run('UPDATE invoice_sequence SET last_number = ? WHERE id = 1', [nextFloor]);
      });

      const updated = await db.get('SELECT * FROM settings WHERE id = 1');
      const seq = await db.get('SELECT last_number FROM invoice_sequence WHERE id = 1');
      return res.json({ settings: serializeSettings(updated, seq) });
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
  })
);

router.post(
  '/upload-logo',
  uploadImage.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      return res.status(400).json({ error: 'Logo image file is required' });
    }
    const db = getDb();
    const dataUri = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`;
    await db.run("UPDATE settings SET logo_data = ?, logo_path = '', updated_at = ? WHERE id = 1", [
      dataUri,
      new Date().toISOString(),
    ]);
    const updated = await db.get('SELECT * FROM settings WHERE id = 1');
    const seq = await db.get('SELECT last_number FROM invoice_sequence WHERE id = 1');
    return res.json({ settings: serializeSettings(updated, seq) });
  })
);

router.delete(
  '/logo',
  asyncHandler(async (_req, res) => {
    const db = getDb();
    await db.run("UPDATE settings SET logo_data = '', logo_path = '', updated_at = ? WHERE id = 1", [
      new Date().toISOString(),
    ]);
    const updated = await db.get('SELECT * FROM settings WHERE id = 1');
    const seq = await db.get('SELECT last_number FROM invoice_sequence WHERE id = 1');
    return res.json({ settings: serializeSettings(updated, seq) });
  })
);

router.post(
  '/upload-signature',
  uploadImage.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      return res.status(400).json({ error: 'Signature image file is required' });
    }
    const db = getDb();
    const dataUri = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`;
    await db.run("UPDATE settings SET signature_data = ?, signature_path = '', updated_at = ? WHERE id = 1", [
      dataUri,
      new Date().toISOString(),
    ]);
    const updated = await db.get('SELECT * FROM settings WHERE id = 1');
    const seq = await db.get('SELECT last_number FROM invoice_sequence WHERE id = 1');
    return res.json({ settings: serializeSettings(updated, seq) });
  })
);

router.delete(
  '/signature',
  asyncHandler(async (_req, res) => {
    const db = getDb();
    await db.run("UPDATE settings SET signature_data = '', signature_path = '', updated_at = ? WHERE id = 1", [
      new Date().toISOString(),
    ]);
    const updated = await db.get('SELECT * FROM settings WHERE id = 1');
    const seq = await db.get('SELECT last_number FROM invoice_sequence WHERE id = 1');
    return res.json({ settings: serializeSettings(updated, seq) });
  })
);

router.get(
  '/asset/:filename',
  asyncHandler(async (req, res) => {
    const key = req.params.filename;
    const db = getDb();
    if (key === 'logo' || key === 'signature') {
      const settings = await db.get('SELECT logo_data, signature_data, logo_path, signature_path FROM settings WHERE id = 1');
      const dataUri = key === 'logo' ? settings?.logo_data : settings?.signature_data;
      const parsed = parseDataUri(dataUri);
      if (parsed) {
        res.setHeader('Content-Type', parsed.mime);
        res.setHeader('Cache-Control', 'public, max-age=3600');
        return res.send(parsed.buffer);
      }
      const fallbackPath = key === 'logo' ? settings?.logo_path : settings?.signature_path;
      if (fallbackPath && fs.existsSync(fallbackPath)) {
        return res.sendFile(fallbackPath);
      }
      return res.status(404).json({ error: 'Asset not found' });
    }

    const safeName = path.basename(key);
    const fullPath = path.join(getUploadsDir(), safeName);
    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ error: 'Asset not found' });
    }
    return res.sendFile(fullPath);
  })
);

router.get(
  '/backup',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const format = req.query.format === 'db' ? 'db' : 'json';

    if (format === 'db') {
      if (db.isPostgres) {
        return res.status(400).json({ error: 'Use JSON backup when running on cloud PostgreSQL' });
      }
      const dbPath = getDbPath();
      if (dbPath === ':memory:' || !fs.existsSync(dbPath)) {
        return res.status(400).json({ error: 'File backup is not available for in-memory database' });
      }
      res.setHeader('Content-Disposition', `attachment; filename="digital_amnik_backup_${Date.now()}.db"`);
      return res.sendFile(dbPath);
    }

    const backup = {
      exported_at: new Date().toISOString(),
      version: 1,
      settings: await db.get('SELECT * FROM settings WHERE id = 1'),
      invoice_sequence: await db.get('SELECT * FROM invoice_sequence WHERE id = 1'),
      clients: await db.all('SELECT * FROM clients ORDER BY id ASC'),
      billing_months: await db.all('SELECT * FROM billing_months ORDER BY id ASC'),
      invoices: await db.all('SELECT * FROM invoices ORDER BY id ASC'),
      payments: await db.all('SELECT * FROM payments ORDER BY id ASC'),
    };

    res.setHeader('Content-Type', 'application/json');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="digital_amnik_backup_${new Date().toISOString().slice(0, 10)}.json"`
    );
    return res.send(JSON.stringify(backup, null, 2));
  })
);

router.post(
  '/restore',
  asyncHandler(async (req, res) => {
    const backup = req.body;
    if (!backup || !Array.isArray(backup.clients) || !Array.isArray(backup.billing_months) || !Array.isArray(backup.invoices)) {
      return res.status(400).json({ error: 'Invalid backup JSON payload' });
    }
    const db = getDb();
    try {
      await db.transaction(async (tx) => {
        await tx.run('DELETE FROM payments');
        await tx.run('DELETE FROM invoices');
        await tx.run('DELETE FROM billing_months');
        await tx.run('DELETE FROM clients');

        if (backup.invoice_sequence?.last_number !== undefined) {
          await tx.run('UPDATE invoice_sequence SET last_number = ? WHERE id = 1', [
            Number(backup.invoice_sequence.last_number),
          ]);
        }

        for (const c of backup.clients) {
          await tx.run(
            `INSERT INTO clients (id, client_name, company_name, billing_address, gstin, email, phone, monthly_retainer_paise, payment_due_day, grace_period, service_description, apply_gst, status, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              c.id,
              c.client_name,
              c.company_name || '',
              c.billing_address || '',
              c.gstin || '',
              c.email || '',
              c.phone || '',
              c.monthly_retainer_paise || 0,
              c.payment_due_day || 1,
              c.grace_period ?? 3,
              c.service_description || '',
              c.apply_gst ? 1 : 0,
              c.status || 'Active',
              c.created_at || new Date().toISOString(),
              c.updated_at || new Date().toISOString(),
            ]
          );
        }

        for (const m of backup.billing_months) {
          await tx.run(
            'INSERT INTO billing_months (id, month_key, label, year, month, created_at) VALUES (?, ?, ?, ?, ?, ?)',
            [m.id, m.month_key, m.label, m.year, m.month, m.created_at || new Date().toISOString()]
          );
        }

        for (const i of backup.invoices) {
          await tx.run(
            `INSERT INTO invoices (
              id, month_id, client_id, invoice_number, generated_at,
              client_name, company_name, billing_address, client_gstin, client_email, client_phone,
              service_description, quantity, rate_paise, subtotal_paise, apply_gst, gst_percent, gst_amount_paise,
              total_amount_paise, amount_paid_paise, invoice_date, due_date, grace_period, actual_payment_date, notes, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              i.id,
              i.month_id,
              i.client_id ?? null,
              i.invoice_number ?? null,
              i.generated_at ?? null,
              i.client_name,
              i.company_name || '',
              i.billing_address || '',
              i.client_gstin || '',
              i.client_email || '',
              i.client_phone || '',
              i.service_description || '',
              i.quantity ?? 1,
              i.rate_paise || 0,
              i.subtotal_paise || 0,
              i.apply_gst ? 1 : 0,
              i.gst_percent || 0,
              i.gst_amount_paise || 0,
              i.total_amount_paise || 0,
              i.amount_paid_paise || 0,
              i.invoice_date,
              i.due_date,
              i.grace_period ?? 3,
              i.actual_payment_date ?? null,
              i.notes || '',
              i.created_at || new Date().toISOString(),
              i.updated_at || new Date().toISOString(),
            ]
          );
        }

        for (const p of backup.payments || []) {
          await tx.run(
            `INSERT INTO payments (id, invoice_id, payment_date, amount_paise, payment_mode, transaction_ref, notes, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              p.id,
              p.invoice_id,
              p.payment_date,
              p.amount_paise,
              p.payment_mode || 'Bank Transfer',
              p.transaction_ref || '',
              p.notes || '',
              p.created_at || new Date().toISOString(),
            ]
          );
        }

        if (tx.isPostgres) {
          for (const tbl of ['clients', 'billing_months', 'invoices', 'payments']) {
            await tx.exec(
              `SELECT setval(pg_get_serial_sequence('${tbl}', 'id'), COALESCE((SELECT MAX(id) FROM ${tbl}), 1), true)`
            );
          }
        }
      });
      return res.json({ restored: true });
    } catch (err) {
      return res.status(400).json({ error: `Restore failed: ${err.message}` });
    }
  })
);

module.exports = router;
module.exports.getPublicSettings = getPublicSettings;
