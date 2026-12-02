const express = require('express');
const multer = require('multer');
const XLSX = require('xlsx');
const { getDb } = require('../db');
const { rupeesToPaise, paiseToRupees } = require('../services/money');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

function serializeClient(row) {
  return {
    ...row,
    apply_gst: Boolean(row.apply_gst),
    monthly_retainer: paiseToRupees(row.monthly_retainer_paise),
  };
}

function validateClientPayload(body) {
  const clientName = String(body.client_name || '').trim();
  if (!clientName) {
    throw new Error('Client Name is required');
  }
  const dueDay = Number(body.payment_due_day ?? 1);
  if (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31) {
    throw new Error('Payment Due Day must be between 1 and 31');
  }
  const gracePeriod = Number(body.grace_period ?? 3);
  if (!Number.isInteger(gracePeriod) || gracePeriod < 0 || gracePeriod > 90) {
    throw new Error('Grace Period must be between 0 and 90 days');
  }
  const retainerPaise = rupeesToPaise(body.monthly_retainer ?? 0);
  if (retainerPaise < 0) {
    throw new Error('Monthly Retainer Amount cannot be negative');
  }
  const status = body.status === 'Inactive' ? 'Inactive' : 'Active';

  return {
    client_name: clientName,
    company_name: String(body.company_name || '').trim(),
    billing_address: String(body.billing_address || '').trim(),
    gstin: String(body.gstin || '').trim().toUpperCase(),
    email: String(body.email || '').trim(),
    phone: String(body.phone || '').trim(),
    monthly_retainer_paise: retainerPaise,
    payment_due_day: dueDay,
    grace_period: gracePeriod,
    service_description: String(body.service_description || '360° Digital Marketing Retainer').trim(),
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
      'Client Name': 'Rahul Sharma',
      'Company Name': 'Sharma Enterprises',
      'Billing Address': '12 MG Road, Bengaluru, Karnataka',
      GSTIN: '',
      Email: 'rahul@example.com',
      'Phone Number': '9876543210',
      'Monthly Retainer Amount': 15000,
      'Payment Due Day': 1,
      'Grace Period': 3,
      'Service Description': 'Social Media & Performance Marketing Retainer',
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
    const data = rows.map((c) => ({
      'Client Name': c.client_name,
      'Company Name': c.company_name,
      'Billing Address': c.billing_address,
      GSTIN: c.gstin,
      Email: c.email,
      'Phone Number': c.phone,
      'Monthly Retainer Amount': paiseToRupees(c.monthly_retainer_paise),
      'Payment Due Day': c.payment_due_day,
      'Grace Period': c.grace_period,
      'Service Description': c.service_description,
      'Apply GST': c.apply_gst ? 'Yes' : 'No',
      Status: c.status,
    }));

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

    const pick = (obj, keys) => {
      const lowerMap = {};
      for (const k of Object.keys(obj)) {
        lowerMap[k.trim().toLowerCase()] = obj[k];
      }
      for (const key of keys) {
        if (lowerMap[key] !== undefined && lowerMap[key] !== '') return lowerMap[key];
      }
      return '';
    };

    let imported = 0;
    const errors = [];
    const now = new Date().toISOString();

    await db.transaction(async (tx) => {
      for (let idx = 0; idx < rows.length; idx++) {
        const raw = rows[idx];
        try {
          const applyGstRaw = String(pick(raw, ['apply gst', 'apply_gst', 'gst'])).trim().toLowerCase();
          const statusRaw = String(pick(raw, ['status', 'client status', 'client_status'])).trim().toLowerCase();
          const dueDayRaw = pick(raw, ['payment due day', 'payment_due_day', 'due day']);
          const graceRaw = pick(raw, ['grace period', 'grace_period']);

          const parsed = validateClientPayload({
            client_name: pick(raw, ['client name', 'client_name', 'name']),
            company_name: pick(raw, ['company name', 'company_name', 'company']),
            billing_address: pick(raw, ['billing address', 'billing_address', 'address']),
            gstin: pick(raw, ['gstin', 'gst number', 'gst_no']),
            email: pick(raw, ['email', 'email address']),
            phone: String(pick(raw, ['phone number', 'phone', 'mobile', 'whatsapp'])),
            monthly_retainer: pick(raw, ['monthly retainer amount', 'monthly_retainer', 'retainer', 'amount']) || 0,
            payment_due_day: dueDayRaw !== '' ? Number(dueDayRaw) : 1,
            grace_period: graceRaw !== '' ? Number(graceRaw) : 3,
            service_description:
              pick(raw, ['service description', 'service_description', 'service']) ||
              '360° Digital Marketing Retainer',
            apply_gst: ['yes', 'true', '1', 'y'].includes(applyGstRaw),
            status: statusRaw === 'inactive' ? 'Inactive' : 'Active',
          });

          await tx.run(
            `INSERT INTO clients (
              client_name, company_name, billing_address, gstin, email, phone,
              monthly_retainer_paise, payment_due_day, grace_period, service_description,
              apply_gst, status, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              parsed.client_name,
              parsed.company_name,
              parsed.billing_address,
              parsed.gstin,
              parsed.email,
              parsed.phone,
              parsed.monthly_retainer_paise,
              parsed.payment_due_day,
              parsed.grace_period,
              parsed.service_description,
              parsed.apply_gst,
              parsed.status,
              now,
              now,
            ]
          );
          imported += 1;
        } catch (err) {
          errors.push(`Row ${idx + 2}: ${err.message}`);
        }
      }
    });

    return res.json({ imported, skipped: errors.length, errors });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    try {
      const data = validateClientPayload(req.body || {});
      const db = getDb();
      const now = new Date().toISOString();
      const info = await db.run(
        `INSERT INTO clients (
          client_name, company_name, billing_address, gstin, email, phone,
          monthly_retainer_paise, payment_due_day, grace_period, service_description,
          apply_gst, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          data.client_name,
          data.company_name,
          data.billing_address,
          data.gstin,
          data.email,
          data.phone,
          data.monthly_retainer_paise,
          data.payment_due_day,
          data.grace_period,
          data.service_description,
          data.apply_gst,
          data.status,
          now,
          now,
        ]
      );
      const created = await db.get('SELECT * FROM clients WHERE id = ?', [info.lastInsertRowid]);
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
      await db.run(
        `UPDATE clients SET
          client_name = ?, company_name = ?, billing_address = ?, gstin = ?, email = ?, phone = ?,
          monthly_retainer_paise = ?, payment_due_day = ?, grace_period = ?, service_description = ?,
          apply_gst = ?, status = ?, updated_at = ?
        WHERE id = ?`,
        [
          data.client_name,
          data.company_name,
          data.billing_address,
          data.gstin,
          data.email,
          data.phone,
          data.monthly_retainer_paise,
          data.payment_due_day,
          data.grace_period,
          data.service_description,
          data.apply_gst,
          data.status,
          now,
          existing.id,
        ]
      );
      const updated = await db.get('SELECT * FROM clients WHERE id = ?', [existing.id]);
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
    await db.run('UPDATE clients SET status = ?, updated_at = ? WHERE id = ?', [
      nextStatus,
      new Date().toISOString(),
      existing.id,
    ]);
    const updated = await db.get('SELECT * FROM clients WHERE id = ?', [existing.id]);
    return res.json({ client: serializeClient(updated) });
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
