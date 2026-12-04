const express = require('express');
const multer = require('multer');
const XLSX = require('xlsx');
const { getDb } = require('../db');
const { rupeesToPaise, paiseToRupees } = require('../services/money');
const { syncClientToOpenMonths, formatBillingCycleLabel } = require('../services/monthSync');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

function serializeClient(row) {
  const cycleDay = Number(row.billing_cycle_day || row.payment_due_day || 1);
  return {
    ...row,
    billing_cycle_day: cycleDay,
    billing_cycle_label: formatBillingCycleLabel(cycleDay),
    apply_gst: Boolean(row.apply_gst),
    monthly_retainer: paiseToRupees(row.monthly_retainer_paise),
  };
}

function parseFlexibleMoney(val) {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') return rupeesToPaise(val);
  const cleaned = String(val)
    .replace(/₹|rs\.?|inr|\/-|\//gi, '')
    .replace(/,/g, '')
    .trim();
  if (!cleaned) return 0;
  return rupeesToPaise(cleaned);
}

function parseFlexibleDay(val, fallback = 1) {
  if (val === null || val === undefined || val === '') return fallback;
  if (typeof val === 'number' && Number.isFinite(val)) {
    // Handle Excel serial date numbers (> 31) if user typed a real date cell
    if (val > 31) {
      const dt = new Date(Math.round((val - 25569) * 86400 * 1000));
      if (!Number.isNaN(dt.getTime())) {
        return Math.min(31, Math.max(1, dt.getUTCDate()));
      }
    }
    return Math.min(31, Math.max(1, Math.round(val)));
  }
  const str = String(val).trim();
  if (!str) return fallback;
  // ISO date YYYY-MM-DD
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(str);
  if (iso) {
    return Math.min(31, Math.max(1, Number(iso[3])));
  }
  // Cycle format "15-15", "1-1", "15 to 15", "15th", "1st", "15/12/2026"
  const numMatch = str.match(/\d{1,2}/);
  if (numMatch) {
    const n = Number(numMatch[0]);
    if (n >= 1 && n <= 31) return n;
  }
  return fallback;
}

function validateClientPayload(body) {
  let clientName = String(body.client_name || '').trim();
  const companyName = String(body.company_name || '').trim();
  if (!clientName && companyName) {
    clientName = companyName;
  }
  if (!clientName) {
    throw new Error('Client Name (or Company Name) is required');
  }

  const cycleDay =
    body.billing_cycle_day !== undefined && body.billing_cycle_day !== ''
      ? parseFlexibleDay(body.billing_cycle_day, 1)
      : parseFlexibleDay(body.payment_due_day, 1);
  const dueDay =
    body.payment_due_day !== undefined && body.payment_due_day !== ''
      ? parseFlexibleDay(body.payment_due_day, cycleDay)
      : cycleDay;

  if (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31) {
    throw new Error('Payment Due Day must be between 1 and 31');
  }
  if (!Number.isInteger(cycleDay) || cycleDay < 1 || cycleDay > 31) {
    throw new Error('Billing Cycle Day must be between 1 and 31');
  }

  const graceParsed = body.grace_period === '' || body.grace_period === undefined ? 3 : Number(body.grace_period);
  const gracePeriod = Number.isFinite(graceParsed) ? Math.max(0, Math.min(90, Math.round(graceParsed))) : 3;

  const retainerPaise = parseFlexibleMoney(body.monthly_retainer ?? 0);
  if (retainerPaise < 0) {
    throw new Error('Monthly Retainer Amount cannot be negative');
  }
  const status = String(body.status || '').trim().toLowerCase() === 'inactive' ? 'Inactive' : 'Active';

  return {
    client_name: clientName,
    company_name: companyName,
    billing_address: String(body.billing_address || '').trim(),
    gstin: String(body.gstin || '').trim().toUpperCase(),
    email: String(body.email || '').trim(),
    phone: String(body.phone || '').trim(),
    monthly_retainer_paise: retainerPaise,
    billing_cycle_day: cycleDay,
    payment_due_day: dueDay,
    grace_period: gracePeriod,
    service_description: String(body.service_description || 'Social media marketing').trim(),
    apply_gst: body.apply_gst ? 1 : 0,
    status,
  };
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const { search = '', status = 'all' } = req.query;
    let sql = 'SELECT * FROM clients WHERE 1=1';
    const params = [];

    if (status === 'Active' || status === 'Inactive') {
      sql += ' AND status = ?';
      params.push(status);
    }
    if (search && String(search).trim()) {
      const q = `%${String(search).trim().toLowerCase()}%`;
      sql +=
        ' AND (LOWER(client_name) LIKE ? OR LOWER(company_name) LIKE ? OR LOWER(email) LIKE ? OR LOWER(phone) LIKE ? OR LOWER(gstin) LIKE ?)';
      params.push(q, q, q, q, q);
    }
    sql += ' ORDER BY status ASC, client_name ASC';

    const rows = await db.all(sql, params);
    return res.json({ clients: rows.map(serializeClient) });
  })
);

router.get('/template', (_req, res) => {
  const sample = [
    {
      'Client Name': 'OK Play House',
      'Company Name': 'OK PLAY HOUSE',
      'Phone Number': '8233333230',
      'Billing Address': 'Kota, Rajasthan',
      'Service Description': 'Social media marketing',
      'Monthly Retainer Amount': 8000,
      'Billing Cycle': '1-1',
      'Payment Due Day': 1,
      'Grace Period': 3,
      Email: '',
      GSTIN: '',
      'Apply GST': 'No',
      Status: 'Active',
    },
    {
      'Client Name': 'Rahul Sharma',
      'Company Name': 'Sharma Enterprises',
      'Phone Number': '9876543210',
      'Billing Address': 'Jaipur, Rajasthan',
      'Service Description': 'Social media marketing',
      'Monthly Retainer Amount': 15000,
      'Billing Cycle': '15-15',
      'Payment Due Day': 15,
      'Grace Period': 3,
      Email: '',
      GSTIN: '',
      'Apply GST': 'No',
      Status: 'Active',
    },
  ];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(sample);
  XLSX.utils.book_append_sheet(wb, ws, 'Clients');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="Digital_Amnik_Clients_Template.xlsx"');
  return res.send(buf);
});

router.get(
  '/export',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const format = req.query.format === 'csv' ? 'csv' : 'xlsx';
    const rows = await db.all('SELECT * FROM clients ORDER BY client_name ASC');
    const data = rows.map((c) => {
      const cycle = Number(c.billing_cycle_day || c.payment_due_day || 1);
      return {
        'Client Name': c.client_name,
        'Company Name': c.company_name,
        'Phone Number': c.phone,
        'Billing Address': c.billing_address,
        'Service Description': c.service_description,
        'Monthly Retainer Amount': paiseToRupees(c.monthly_retainer_paise),
        'Billing Cycle': `${cycle}-${cycle}`,
        'Payment Due Day': c.payment_due_day,
        'Grace Period': c.grace_period,
        Email: c.email,
        GSTIN: c.gstin,
        'Apply GST': c.apply_gst ? 'Yes' : 'No',
        Status: c.status,
      };
    });

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(data);
    XLSX.utils.book_append_sheet(wb, ws, 'Clients');

    if (format === 'csv') {
      const csv = XLSX.utils.sheet_to_csv(ws);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="Digital_Amnik_Clients.csv"');
      return res.send(csv);
    }

    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="Digital_Amnik_Clients.xlsx"');
    return res.send(buf);
  })
);

function createFieldPicker(rawObj) {
  const exactMap = new Map();
  const compactEntries = [];
  for (const [k, v] of Object.entries(rawObj)) {
    const lower = k.trim().toLowerCase();
    const compact = lower.replace(/[^a-z0-9]/g, '');
    exactMap.set(lower, v);
    compactEntries.push({ lower, compact, v });
  }
  return (exactKeys, fuzzyKeywords = []) => {
    for (const k of exactKeys) {
      const hit = exactMap.get(k);
      if (hit !== undefined && hit !== '') return hit;
    }
    for (const kw of fuzzyKeywords) {
      const found = compactEntries.find((e) => e.compact.includes(kw) && e.v !== undefined && e.v !== '');
      if (found) return found.v;
    }
    return '';
  };
}

router.post(
  '/import',
  upload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      return res.status(400).json({ error: 'Please upload an Excel (.xlsx/.xls) or CSV (.csv) file' });
    }
    const db = getDb();
    let rows = [];
    try {
      const wb = XLSX.read(req.file.buffer, { type: 'buffer' });
      const firstSheet = wb.SheetNames[0];
      if (!firstSheet) {
        return res.status(400).json({ error: 'Uploaded file contains no sheets' });
      }
      rows = XLSX.utils.sheet_to_json(wb.Sheets[firstSheet], { defval: '' });
    } catch (err) {
      return res.status(400).json({ error: `Failed to parse file: ${err.message}` });
    }

    if (!rows.length) {
      return res.status(400).json({ error: 'No client rows found in the uploaded file' });
    }

    let imported = 0;
    let updated = 0;
    let syncedInvoices = 0;
    const errors = [];
    const now = new Date().toISOString();

    await db.transaction(async (tx) => {
      const existingClients = await tx.all('SELECT * FROM clients');
      const byName = new Map();
      for (const c of existingClients) {
        byName.set(String(c.client_name || '').trim().toLowerCase(), c);
      }

      for (let idx = 0; idx < rows.length; idx++) {
        const raw = rows[idx];
        try {
          const pick = createFieldPicker(raw);
          const applyGstRaw = String(pick(['apply gst', 'apply_gst', 'gst'], ['applygst'])).trim().toLowerCase();
          const statusRaw = String(pick(['status', 'client status', 'client_status'], ['status'])).trim().toLowerCase();

          const cycleRaw = pick(
            ['billing cycle', 'billing_cycle', 'cycle', 'month cycle', 'billing date', 'invoice date'],
            ['cycle', 'billingdate', 'invoicedate']
          );
          const dueDayRaw = pick(
            ['payment due day', 'payment_due_day', 'due day', 'due date', 'date', 'day'],
            ['dueday', 'duedate', 'paymentdue']
          );
          const graceRaw = pick(['grace period', 'grace_period', 'grace'], ['grace']);
          const retainerRaw = pick(
            [
              'monthly retainer amount',
              'monthly retainer',
              'monthly_retainer',
              'retainer',
              'amount',
              'price',
              'fees',
              'fee',
              'rate',
              'total',
              'charges',
            ],
            ['retainer', 'amount', 'fee', 'price', 'charge', 'package']
          );

          const parsedCycleDay = cycleRaw !== '' ? parseFlexibleDay(cycleRaw, 1) : undefined;
          const parsedDueDay =
            dueDayRaw !== ''
              ? parseFlexibleDay(dueDayRaw, parsedCycleDay ?? 1)
              : parsedCycleDay ?? 1;

          const parsed = validateClientPayload({
            client_name: pick(['client name', 'client_name', 'name', 'client', 'party name'], ['clientname', 'party']),
            company_name: pick(['company name', 'company_name', 'company', 'business name'], ['company', 'business']),
            billing_address: pick(['billing address', 'billing_address', 'address', 'city'], ['address', 'city']),
            gstin: pick(['gstin', 'gst number', 'gst_no'], ['gstin', 'gstno']),
            email: pick(['email', 'email address'], ['email', 'mail']),
            phone: String(pick(['phone number', 'phone', 'mobile', 'whatsapp', 'contact'], ['phone', 'mobile', 'whatsapp', 'contact'])),
            monthly_retainer: retainerRaw,
            billing_cycle_day: parsedCycleDay ?? parsedDueDay,
            payment_due_day: parsedDueDay,
            grace_period: graceRaw !== '' ? graceRaw : 3,
            service_description:
              pick(['service description', 'service_description', 'service', 'services', 'work'], ['service', 'work']) ||
              'Social media marketing',
            apply_gst: ['yes', 'true', '1', 'y'].includes(applyGstRaw),
            status: statusRaw === 'inactive' ? 'Inactive' : 'Active',
          });

          const dedupeKey = parsed.client_name.toLowerCase();
          const existing = byName.get(dedupeKey);
          let clientRow = null;

          if (existing) {
            await tx.run(
              `UPDATE clients SET
                client_name = ?, company_name = ?, billing_address = ?, gstin = ?, email = ?, phone = ?,
                monthly_retainer_paise = ?, billing_cycle_day = ?, payment_due_day = ?, grace_period = ?,
                service_description = ?, apply_gst = ?, status = ?, updated_at = ?
               WHERE id = ?`,
              [
                parsed.client_name,
                parsed.company_name,
                parsed.billing_address,
                parsed.gstin,
                parsed.email,
                parsed.phone,
                parsed.monthly_retainer_paise,
                parsed.billing_cycle_day,
                parsed.payment_due_day,
                parsed.grace_period,
                parsed.service_description,
                parsed.apply_gst,
                parsed.status,
                now,
                existing.id,
              ]
            );
            clientRow = await tx.get('SELECT * FROM clients WHERE id = ?', [existing.id]);
            byName.set(dedupeKey, clientRow);
            updated += 1;
          } else {
            const info = await tx.run(
              `INSERT INTO clients (
                client_name, company_name, billing_address, gstin, email, phone,
                monthly_retainer_paise, billing_cycle_day, payment_due_day, grace_period, service_description,
                apply_gst, status, created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                parsed.client_name,
                parsed.company_name,
                parsed.billing_address,
                parsed.gstin,
                parsed.email,
                parsed.phone,
                parsed.monthly_retainer_paise,
                parsed.billing_cycle_day,
                parsed.payment_due_day,
                parsed.grace_period,
                parsed.service_description,
                parsed.apply_gst,
                parsed.status,
                now,
                now,
              ]
            );
            clientRow = await tx.get('SELECT * FROM clients WHERE id = ?', [info.lastInsertRowid]);
            byName.set(dedupeKey, clientRow);
            imported += 1;
          }

          syncedInvoices += await syncClientToOpenMonths(tx, clientRow, { updateExistingDrafts: true });
        } catch (err) {
          errors.push(`Row ${idx + 2}: ${err.message}`);
        }
      }
    });

    return res.json({ imported, updated, syncedInvoices, skipped: errors.length, errors });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    try {
      const data = validateClientPayload(req.body || {});
      const db = getDb();
      const now = new Date().toISOString();
      const created = await db.transaction(async (tx) => {
        const info = await tx.run(
          `INSERT INTO clients (
            client_name, company_name, billing_address, gstin, email, phone,
            monthly_retainer_paise, billing_cycle_day, payment_due_day, grace_period, service_description,
            apply_gst, status, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            data.client_name,
            data.company_name,
            data.billing_address,
            data.gstin,
            data.email,
            data.phone,
            data.monthly_retainer_paise,
            data.billing_cycle_day,
            data.payment_due_day,
            data.grace_period,
            data.service_description,
            data.apply_gst,
            data.status,
            now,
            now,
          ]
        );
        const row = await tx.get('SELECT * FROM clients WHERE id = ?', [info.lastInsertRowid]);
        await syncClientToOpenMonths(tx, row, { updateExistingDrafts: false });
        return row;
      });
      return res.status(201).json({ client: serializeClient(created) });
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
  })
);

router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    try {
      const db = getDb();
      const existing = await db.get('SELECT * FROM clients WHERE id = ?', [req.params.id]);
      if (!existing) {
        return res.status(404).json({ error: 'Client not found' });
      }
      const data = validateClientPayload(req.body || {});
      const now = new Date().toISOString();
      const updated = await db.transaction(async (tx) => {
        await tx.run(
          `UPDATE clients SET
            client_name = ?, company_name = ?, billing_address = ?, gstin = ?, email = ?, phone = ?,
            monthly_retainer_paise = ?, billing_cycle_day = ?, payment_due_day = ?, grace_period = ?,
            service_description = ?, apply_gst = ?, status = ?, updated_at = ?
          WHERE id = ?`,
          [
            data.client_name,
            data.company_name,
            data.billing_address,
            data.gstin,
            data.email,
            data.phone,
            data.monthly_retainer_paise,
            data.billing_cycle_day,
            data.payment_due_day,
            data.grace_period,
            data.service_description,
            data.apply_gst,
            data.status,
            now,
            existing.id,
          ]
        );
        const row = await tx.get('SELECT * FROM clients WHERE id = ?', [existing.id]);
        await syncClientToOpenMonths(tx, row, { updateExistingDrafts: true });
        return row;
      });
      return res.json({ client: serializeClient(updated) });
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
  })
);

router.patch(
  '/:id/status',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const existing = await db.get('SELECT * FROM clients WHERE id = ?', [req.params.id]);
    if (!existing) {
      return res.status(404).json({ error: 'Client not found' });
    }
    const nextStatus =
      req.body?.status === 'Inactive'
        ? 'Inactive'
        : req.body?.status === 'Active'
        ? 'Active'
        : existing.status === 'Active'
        ? 'Inactive'
        : 'Active';
    const updated = await db.transaction(async (tx) => {
      await tx.run('UPDATE clients SET status = ?, updated_at = ? WHERE id = ?', [
        nextStatus,
        new Date().toISOString(),
        existing.id,
      ]);
      const row = await tx.get('SELECT * FROM clients WHERE id = ?', [existing.id]);
      if (nextStatus === 'Active') {
        await syncClientToOpenMonths(tx, row, { updateExistingDrafts: false });
      }
      return row;
    });
    return res.json({ client: serializeClient(updated) });
  })
);

router.post(
  '/bulk-delete',
  asyncHandler(async (req, res) => {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number).filter(Number.isInteger) : [];
    if (ids.length === 0) {
      return res.status(400).json({ error: 'Select at least one client to delete' });
    }
    const db = getDb();
    const placeholders = ids.map(() => '?').join(',');
    await db.run(`DELETE FROM clients WHERE id IN (${placeholders})`, ids);
    return res.json({ deleted: ids.length });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const existing = await db.get('SELECT * FROM clients WHERE id = ?', [req.params.id]);
    if (!existing) {
      return res.status(404).json({ error: 'Client not found' });
    }
    await db.run('DELETE FROM clients WHERE id = ?', [existing.id]);
    return res.json({ deleted: true, id: Number(req.params.id) });
  })
);

module.exports = router;
