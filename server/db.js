const fs = require('node:fs');
const path = require('node:path');
const dns = require('node:dns');
const net = require('node:net');
const bcrypt = require('bcryptjs');

function neonSafeLookup(hostname, options, callback) {
  if (typeof options === 'function') {
    callback = options;
    options = {};
  }
  dns.lookup(hostname, options, (err, address, family) => {
    if (!err || err.code !== 'ENOTFOUND' || !String(hostname).endsWith('.neon.tech')) {
      return callback(err, address, family);
    }
    const resolver = new dns.Resolver();
    resolver.setServers(['8.8.8.8', '1.1.1.1']);
    resolver.resolve4(hostname, (rErr, addresses) => {
      if (rErr || !addresses || addresses.length === 0) {
        return callback(err, address, family);
      }
      if (options && options.all) {
        return callback(
          null,
          addresses.map((addr) => ({ address: addr, family: 4 }))
        );
      }
      return callback(null, addresses[0], 4);
    });
  });
}

const DEFAULT_DB_DIR = path.join(__dirname, '..', 'data');
const DEFAULT_DB_PATH = path.join(DEFAULT_DB_DIR, 'digital_amnik.db');
const ASSETS_DIR = path.join(__dirname, 'assets');

let dbAdapter = null;
let initPromise = null;
let currentDbPath = DEFAULT_DB_PATH;

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function getUploadsDir() {
  const dir = path.join(path.dirname(currentDbPath), 'uploads');
  ensureDir(dir);
  return dir;
}

function readAssetDataUri(filename, mime = 'image/png') {
  const candidates = [
    path.join(ASSETS_DIR, filename),
    path.join(DEFAULT_DB_DIR, 'uploads', filename),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      const b64 = fs.readFileSync(p).toString('base64');
      return `data:${mime};base64,${b64}`;
    }
  }
  return '';
}

function toPgPlaceholders(sql) {
  let out = '';
  let idx = 1;
  let inSingle = false;
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") {
      if (inSingle && sql[i + 1] === "'") {
        out += "''";
        i += 1;
        continue;
      }
      inSingle = !inSingle;
      out += ch;
    } else if (ch === '?' && !inSingle) {
      out += `$${idx++}`;
    } else {
      out += ch;
    }
  }
  return out;
}

function createSqliteAdapter(rawDb) {
  const makeRunner = () => ({
    isPostgres: false,
    async get(sql, params = []) {
      return rawDb.prepare(sql).get(...params);
    },
    async all(sql, params = []) {
      return rawDb.prepare(sql).all(...params);
    },
    async run(sql, params = []) {
      const info = rawDb.prepare(sql).run(...params);
      return {
        lastInsertRowid: info.lastInsertRowid !== undefined ? Number(info.lastInsertRowid) : null,
        changes: Number(info.changes || 0),
      };
    },
    async exec(sql) {
      rawDb.exec(sql);
    },
  });

  const base = makeRunner();
  return {
    ...base,
    raw: rawDb,
    async transaction(fn) {
      rawDb.exec('BEGIN IMMEDIATE');
      try {
        const result = await fn(base);
        rawDb.exec('COMMIT');
        return result;
      } catch (err) {
        try {
          rawDb.exec('ROLLBACK');
        } catch (_) {
          // ignore
        }
        throw err;
      }
    },
    async close() {
      rawDb.close();
    },
  };
}

function createPgAdapter(pool) {
  const wrapClient = (client) => ({
    isPostgres: true,
    async get(sql, params = []) {
      const res = await client.query(toPgPlaceholders(sql), params);
      return res.rows[0];
    },
    async all(sql, params = []) {
      const res = await client.query(toPgPlaceholders(sql), params);
      return res.rows;
    },
    async run(sql, params = []) {
      let pgSql = toPgPlaceholders(sql).trim();
      const isInsert = /^INSERT\s+INTO\s+/i.test(pgSql) && !/\bRETURNING\b/i.test(pgSql);
      if (isInsert) {
        pgSql = `${pgSql.replace(/;$/, '')} RETURNING id`;
      }
      const res = await client.query(pgSql, params);
      return {
        lastInsertRowid: res.rows?.[0]?.id !== undefined ? Number(res.rows[0].id) : null,
        changes: Number(res.rowCount || 0),
      };
    },
    async exec(sql) {
      await client.query(sql);
    },
  });

  const base = wrapClient(pool);
  return {
    ...base,
    raw: pool,
    async transaction(fn) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const tx = wrapClient(client);
        const result = await fn(tx);
        await client.query('COMMIT');
        return result;
      } catch (err) {
        try {
          await client.query('ROLLBACK');
        } catch (_) {
          // ignore
        }
        throw err;
      } finally {
        client.release();
      }
    },
    async close() {
      await pool.end();
    },
  };
}

const SCHEMA_SQLITE = `
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    business_name TEXT NOT NULL DEFAULT 'Digital Amnik',
    business_type TEXT NOT NULL DEFAULT 'Advertising & Marketing',
    business_address TEXT NOT NULL DEFAULT '',
    business_email TEXT NOT NULL DEFAULT '',
    business_phone TEXT NOT NULL DEFAULT '',
    business_website TEXT NOT NULL DEFAULT '',
    business_gstin TEXT NOT NULL DEFAULT '',
    logo_path TEXT NOT NULL DEFAULT '',
    signature_path TEXT NOT NULL DEFAULT '',
    logo_data TEXT NOT NULL DEFAULT '',
    signature_data TEXT NOT NULL DEFAULT '',
    authorized_signatory TEXT NOT NULL DEFAULT '',
    currency_code TEXT NOT NULL DEFAULT 'INR',
    currency_symbol TEXT NOT NULL DEFAULT '₹',
    invoice_prefix TEXT NOT NULL DEFAULT 'DA\\26-27\\',
    invoice_start_number INTEGER NOT NULL DEFAULT 55,
    gst_enabled INTEGER NOT NULL DEFAULT 0,
    default_gst_percent REAL NOT NULL DEFAULT 18,
    default_grace_period INTEGER NOT NULL DEFAULT 3,
    bank_account_name TEXT NOT NULL DEFAULT '',
    bank_account_number TEXT NOT NULL DEFAULT '',
    bank_ifsc TEXT NOT NULL DEFAULT '',
    bank_name TEXT NOT NULL DEFAULT '',
    bank_branch TEXT NOT NULL DEFAULT '',
    upi_id TEXT NOT NULL DEFAULT '',
    payment_terms TEXT NOT NULL DEFAULT '',
    invoice_footer TEXT NOT NULL DEFAULT 'THANK YOU FOR BUSINESS WITH US.',
    invoice_theme_color TEXT NOT NULL DEFAULT '#5B4D3F',
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS invoice_sequence (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    last_number INTEGER NOT NULL DEFAULT 54
  );

  CREATE TABLE IF NOT EXISTS clients (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    client_name TEXT NOT NULL,
    company_name TEXT NOT NULL DEFAULT '',
    billing_address TEXT NOT NULL DEFAULT '',
    gstin TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    monthly_retainer_paise INTEGER NOT NULL DEFAULT 0,
    billing_cycle_day INTEGER NOT NULL DEFAULT 1,
    payment_due_day INTEGER NOT NULL DEFAULT 1,
    grace_period INTEGER NOT NULL DEFAULT 3,
    service_description TEXT NOT NULL DEFAULT '360° Digital Marketing Retainer',
    apply_gst INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS billing_months (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    month_key TEXT UNIQUE NOT NULL,
    label TEXT NOT NULL,
    year INTEGER NOT NULL,
    month INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS invoices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    month_id INTEGER NOT NULL REFERENCES billing_months(id) ON DELETE CASCADE,
    client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
    invoice_number INTEGER UNIQUE,
    generated_at TEXT,
    client_name TEXT NOT NULL,
    company_name TEXT NOT NULL DEFAULT '',
    billing_address TEXT NOT NULL DEFAULT '',
    client_gstin TEXT NOT NULL DEFAULT '',
    client_email TEXT NOT NULL DEFAULT '',
    client_phone TEXT NOT NULL DEFAULT '',
    service_description TEXT NOT NULL DEFAULT '',
    quantity REAL NOT NULL DEFAULT 1,
    rate_paise INTEGER NOT NULL DEFAULT 0,
    subtotal_paise INTEGER NOT NULL DEFAULT 0,
    apply_gst INTEGER NOT NULL DEFAULT 0,
    gst_percent REAL NOT NULL DEFAULT 0,
    gst_amount_paise INTEGER NOT NULL DEFAULT 0,
    total_amount_paise INTEGER NOT NULL DEFAULT 0,
    amount_paid_paise INTEGER NOT NULL DEFAULT 0,
    invoice_date TEXT NOT NULL,
    due_date TEXT NOT NULL,
    grace_period INTEGER NOT NULL DEFAULT 3,
    actual_payment_date TEXT,
    notes TEXT NOT NULL DEFAULT '',
    line_items_json TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    payment_date TEXT NOT NULL,
    amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
    payment_mode TEXT NOT NULL CHECK (payment_mode IN ('Bank Transfer', 'UPI', 'Cash', 'Other')),
    transaction_ref TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS expenses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    month_id INTEGER NOT NULL REFERENCES billing_months(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'General',
    vendor TEXT NOT NULL DEFAULT '',
    expense_type TEXT NOT NULL DEFAULT 'Variable' CHECK (expense_type IN ('Fixed', 'Variable')),
    amount_paise INTEGER NOT NULL DEFAULT 0 CHECK (amount_paise >= 0),
    expense_date TEXT NOT NULL,
    payment_mode TEXT NOT NULL DEFAULT 'UPI' CHECK (payment_mode IN ('Bank Transfer', 'UPI', 'Cash', 'Card', 'Other')),
    status TEXT NOT NULL DEFAULT 'Paid' CHECK (status IN ('Paid', 'Pending')),
    is_recurring INTEGER NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS expense_categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE NOT NULL,
    default_type TEXT NOT NULL DEFAULT 'Variable' CHECK (default_type IN ('Fixed', 'Variable')),
    is_recurring INTEGER NOT NULL DEFAULT 0,
    is_default INTEGER NOT NULL DEFAULT 0,
    color TEXT NOT NULL DEFAULT '#0ea5e9',
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_invoices_month ON invoices(month_id);
  CREATE INDEX IF NOT EXISTS idx_invoices_client ON invoices(client_id);
  CREATE INDEX IF NOT EXISTS idx_invoices_number ON invoices(invoice_number);
  CREATE INDEX IF NOT EXISTS idx_payments_invoice ON payments(invoice_id);
  CREATE INDEX IF NOT EXISTS idx_expenses_month ON expenses(month_id);
  CREATE INDEX IF NOT EXISTS idx_expenses_category ON expenses(category);
`;

const SCHEMA_POSTGRES = `
  CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    business_name TEXT NOT NULL DEFAULT 'Digital Amnik',
    business_type TEXT NOT NULL DEFAULT 'Advertising & Marketing',
    business_address TEXT NOT NULL DEFAULT '',
    business_email TEXT NOT NULL DEFAULT '',
    business_phone TEXT NOT NULL DEFAULT '',
    business_website TEXT NOT NULL DEFAULT '',
    business_gstin TEXT NOT NULL DEFAULT '',
    logo_path TEXT NOT NULL DEFAULT '',
    signature_path TEXT NOT NULL DEFAULT '',
    logo_data TEXT NOT NULL DEFAULT '',
    signature_data TEXT NOT NULL DEFAULT '',
    authorized_signatory TEXT NOT NULL DEFAULT '',
    currency_code TEXT NOT NULL DEFAULT 'INR',
    currency_symbol TEXT NOT NULL DEFAULT '₹',
    invoice_prefix TEXT NOT NULL DEFAULT 'DA\\26-27\\',
    invoice_start_number INTEGER NOT NULL DEFAULT 55,
    gst_enabled SMALLINT NOT NULL DEFAULT 0,
    default_gst_percent DOUBLE PRECISION NOT NULL DEFAULT 18,
    default_grace_period INTEGER NOT NULL DEFAULT 3,
    bank_account_name TEXT NOT NULL DEFAULT '',
    bank_account_number TEXT NOT NULL DEFAULT '',
    bank_ifsc TEXT NOT NULL DEFAULT '',
    bank_name TEXT NOT NULL DEFAULT '',
    bank_branch TEXT NOT NULL DEFAULT '',
    upi_id TEXT NOT NULL DEFAULT '',
    payment_terms TEXT NOT NULL DEFAULT '',
    invoice_footer TEXT NOT NULL DEFAULT 'THANK YOU FOR BUSINESS WITH US.',
    invoice_theme_color TEXT NOT NULL DEFAULT '#5B4D3F',
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS invoice_sequence (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    last_number INTEGER NOT NULL DEFAULT 54
  );

  CREATE TABLE IF NOT EXISTS clients (
    id SERIAL PRIMARY KEY,
    client_name TEXT NOT NULL,
    company_name TEXT NOT NULL DEFAULT '',
    billing_address TEXT NOT NULL DEFAULT '',
    gstin TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    monthly_retainer_paise BIGINT NOT NULL DEFAULT 0,
    billing_cycle_day INTEGER NOT NULL DEFAULT 1,
    payment_due_day INTEGER NOT NULL DEFAULT 1,
    grace_period INTEGER NOT NULL DEFAULT 3,
    service_description TEXT NOT NULL DEFAULT '360° Digital Marketing Retainer',
    apply_gst SMALLINT NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS billing_months (
    id SERIAL PRIMARY KEY,
    month_key TEXT UNIQUE NOT NULL,
    label TEXT NOT NULL,
    year INTEGER NOT NULL,
    month INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS invoices (
    id SERIAL PRIMARY KEY,
    month_id INTEGER NOT NULL REFERENCES billing_months(id) ON DELETE CASCADE,
    client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
    invoice_number INTEGER UNIQUE,
    generated_at TEXT,
    client_name TEXT NOT NULL,
    company_name TEXT NOT NULL DEFAULT '',
    billing_address TEXT NOT NULL DEFAULT '',
    client_gstin TEXT NOT NULL DEFAULT '',
    client_email TEXT NOT NULL DEFAULT '',
    client_phone TEXT NOT NULL DEFAULT '',
    service_description TEXT NOT NULL DEFAULT '',
    quantity DOUBLE PRECISION NOT NULL DEFAULT 1,
    rate_paise BIGINT NOT NULL DEFAULT 0,
    subtotal_paise BIGINT NOT NULL DEFAULT 0,
    apply_gst SMALLINT NOT NULL DEFAULT 0,
    gst_percent DOUBLE PRECISION NOT NULL DEFAULT 0,
    gst_amount_paise BIGINT NOT NULL DEFAULT 0,
    total_amount_paise BIGINT NOT NULL DEFAULT 0,
    amount_paid_paise BIGINT NOT NULL DEFAULT 0,
    invoice_date TEXT NOT NULL,
    due_date TEXT NOT NULL,
    grace_period INTEGER NOT NULL DEFAULT 3,
    actual_payment_date TEXT,
    notes TEXT NOT NULL DEFAULT '',
    line_items_json TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS payments (
    id SERIAL PRIMARY KEY,
    invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    payment_date TEXT NOT NULL,
    amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
    payment_mode TEXT NOT NULL CHECK (payment_mode IN ('Bank Transfer', 'UPI', 'Cash', 'Other')),
    transaction_ref TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS expenses (
    id SERIAL PRIMARY KEY,
    month_id INTEGER NOT NULL REFERENCES billing_months(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'General',
    vendor TEXT NOT NULL DEFAULT '',
    expense_type TEXT NOT NULL DEFAULT 'Variable' CHECK (expense_type IN ('Fixed', 'Variable')),
    amount_paise BIGINT NOT NULL DEFAULT 0 CHECK (amount_paise >= 0),
    expense_date TEXT NOT NULL,
    payment_mode TEXT NOT NULL DEFAULT 'UPI' CHECK (payment_mode IN ('Bank Transfer', 'UPI', 'Cash', 'Card', 'Other')),
    status TEXT NOT NULL DEFAULT 'Paid' CHECK (status IN ('Paid', 'Pending')),
    is_recurring SMALLINT NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS expense_categories (
    id SERIAL PRIMARY KEY,
    name TEXT UNIQUE NOT NULL,
    default_type TEXT NOT NULL DEFAULT 'Variable' CHECK (default_type IN ('Fixed', 'Variable')),
    is_recurring SMALLINT NOT NULL DEFAULT 0,
    is_default SMALLINT NOT NULL DEFAULT 0,
    color TEXT NOT NULL DEFAULT '#0ea5e9',
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_invoices_month ON invoices(month_id);
  CREATE INDEX IF NOT EXISTS idx_invoices_client ON invoices(client_id);
  CREATE INDEX IF NOT EXISTS idx_invoices_number ON invoices(invoice_number);
  CREATE INDEX IF NOT EXISTS idx_payments_invoice ON payments(invoice_id);
  CREATE INDEX IF NOT EXISTS idx_expenses_month ON expenses(month_id);
  CREATE INDEX IF NOT EXISTS idx_expenses_category ON expenses(category);
`;

async function seedInitialData(db, { isLocalDefault = false } = {}) {
  const now = new Date().toISOString();
  const defaultLogoData = readAssetDataUri('digital_amnik_logo.png', 'image/png');
  const defaultLogoPath = path.join(ASSETS_DIR, 'digital_amnik_logo.png');

  const counts = await db.get(`
    SELECT
      (SELECT COUNT(*) FROM settings) AS settings_cnt,
      (SELECT COUNT(*) FROM invoice_sequence) AS seq_cnt,
      (SELECT COUNT(*) FROM users) AS users_cnt,
      (SELECT COUNT(*) FROM billing_months) AS months_cnt
  `);

  if (Number(counts?.settings_cnt || 0) === 0) {
    await db.run(
      `INSERT INTO settings (
        id, business_name, business_type, business_address, business_email, business_phone, business_website,
        logo_path, logo_data, invoice_prefix, invoice_start_number, default_gst_percent, default_grace_period,
        bank_account_name, bank_account_number, bank_ifsc, invoice_footer, invoice_theme_color, updated_at
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, 55, 18, 3, ?, ?, ?, ?, ?, ?)`,
      [
        'Digital Amnik',
        'Advertising & Marketing',
        '1st Floor, Center Point, 2-Dha-1,\nVigyan Nagar, Kota, Rajasthan 324005',
        'digitalamnik@gmail.com',
        '+91 9929855285',
        'www.digitalamnik.com',
        fs.existsSync(defaultLogoPath) ? defaultLogoPath : '',
        defaultLogoData,
        'DA\\26-27\\',
        'DIGITAL AMNIK',
        '50200097938666',
        'HDFC0001846',
        'THANK YOU FOR BUSINESS WITH US.',
        '#5B4D3F',
        now,
      ]
    );
  } else if (isLocalDefault) {
    const existingSettings = await db.get('SELECT id, logo_data, logo_path, signature_data, signature_path FROM settings WHERE id = 1');
    if (existingSettings && !existingSettings.logo_data) {
      let dataToStore = '';
      if (existingSettings.logo_path && fs.existsSync(existingSettings.logo_path)) {
        const ext = path.extname(existingSettings.logo_path).toLowerCase();
        const mime = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : ext === '.svg' ? 'image/svg+xml' : 'image/png';
        dataToStore = `data:${mime};base64,${fs.readFileSync(existingSettings.logo_path).toString('base64')}`;
      } else {
        dataToStore = defaultLogoData;
      }
      if (dataToStore) {
        await db.run('UPDATE settings SET logo_data = ? WHERE id = 1', [dataToStore]);
      }
    }
    if (existingSettings && !existingSettings.signature_data && existingSettings.signature_path && fs.existsSync(existingSettings.signature_path)) {
      const ext = path.extname(existingSettings.signature_path).toLowerCase();
      const mime = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : ext === '.svg' ? 'image/svg+xml' : 'image/png';
      const sigData = `data:${mime};base64,${fs.readFileSync(existingSettings.signature_path).toString('base64')}`;
      await db.run('UPDATE settings SET signature_data = ? WHERE id = 1', [sigData]);
    }
  }

  if (Number(counts?.seq_cnt || 0) === 0) {
    await db.run('INSERT INTO invoice_sequence (id, last_number) VALUES (1, 54)');
  }

  if (Number(counts?.users_cnt || 0) === 0) {
    const hash = bcrypt.hashSync('Amnik@2026', 10);
    await db.run('INSERT INTO users (email, name, password_hash, created_at) VALUES (?, ?, ?, ?)', [
      'admin@digitalamnik.com',
      'Digital Amnik Admin',
      hash,
      now,
    ]);
  }

  if (Number(counts?.months_cnt || 0) === 0) {
    await db.run('INSERT INTO billing_months (month_key, label, year, month, created_at) VALUES (?, ?, ?, ?, ?)', [
      '2026-12',
      'December 2026',
      2026,
      12,
      now,
    ]);
    await db.run('INSERT INTO billing_months (month_key, label, year, month, created_at) VALUES (?, ?, ?, ?, ?)', [
      '2027-01',
      'January 2027',
      2027,
      1,
      now,
    ]);
    await db.run('INSERT INTO billing_months (month_key, label, year, month, created_at) VALUES (?, ?, ?, ?, ?)', [
      '2027-02',
      'February 2027',
      2027,
      2,
      now,
    ]);
  }

  const catCountRow = await db.get('SELECT COUNT(*) AS cnt FROM expense_categories');
  if (Number(catCountRow?.cnt || 0) === 0) {
    const defaults = [
      ['Salary', 'Fixed', 1, 1, '#2563eb'],
      ['Rents', 'Fixed', 1, 1, '#4f46e5'],
      ['Tea/Coffee/Extra', 'Variable', 0, 1, '#f59e0b'],
      ['House Keeping', 'Fixed', 1, 1, '#059669'],
      ['AI Tool/Marketing', 'Variable', 0, 1, '#9333ea'],
      ['Light Bill', 'Variable', 0, 1, '#f97316'],
      ['Personal Expenses', 'Variable', 0, 1, '#ec4899'],
    ];
    for (const [name, defaultType, isRecurring, isDefault, color] of defaults) {
      await db.run(
        `INSERT INTO expense_categories (name, default_type, is_recurring, is_default, color, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [name, defaultType, isRecurring, isDefault, color, now]
      );
    }
  } else {
    const hasPersonal = await db.get(
      "SELECT id FROM expense_categories WHERE LOWER(name) = LOWER('Personal Expenses')"
    );
    if (!hasPersonal) {
      await db.run(
        `INSERT INTO expense_categories (name, default_type, is_recurring, is_default, color, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        ['Personal Expenses', 'Variable', 0, 1, '#ec4899', now]
      );
    }
  }
}

async function initDatabase(options = {}) {
  const connectionString = options.databaseUrl || process.env.DATABASE_URL || '';
  if (dbAdapter) return dbAdapter;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    if (process.env.VERCEL && !connectionString && !options.forceSqlite) {
      throw new Error(
        'DATABASE_URL environment variable is required on Vercel. Create a free PostgreSQL database on Neon (neon.tech) or Supabase and set DATABASE_URL in Vercel Environment Variables.'
      );
    }
    if (connectionString && !options.forceSqlite) {
      const pg = require('pg');
      pg.types.setTypeParser(20, (val) => (val === null ? null : Number(val)));
      pg.types.setTypeParser(1700, (val) => (val === null ? null : Number(val)));

      const isLocalPg =
        connectionString.includes('localhost') || connectionString.includes('127.0.0.1');
      let pgHost = '';
      try {
        pgHost = new URL(connectionString).hostname;
      } catch (_) {
        pgHost = '';
      }
      const useFallbackStream = !process.env.VERCEL && !isLocalPg && pgHost.endsWith('.neon.tech');
      const pool = new pg.Pool({
        connectionString,
        max: 5,
        ssl: isLocalPg && !connectionString.includes('sslmode=require') ? false : { rejectUnauthorized: false },
        ...(useFallbackStream
          ? {
              stream: () => {
                const sock = new net.Socket();
                const origConnect = sock.connect.bind(sock);
                sock.connect = (port, host, cb) => origConnect({ port, host, lookup: neonSafeLookup }, cb);
                return sock;
              },
            }
          : {}),
      });
      if (process.env.VERCEL) {
        try {
          const { attachDatabasePool } = require('@vercel/functions');
          attachDatabasePool(pool);
        } catch (_) {
          // @vercel/functions optional outside Vercel runtime
        }
      }

      const adapter = createPgAdapter(pool);
      const alreadyInitialized = await adapter.get(
        "SELECT to_regclass('public.settings') IS NOT NULL AS ready"
      );
      if (!alreadyInitialized?.ready) {
        await adapter.exec(`
          ${SCHEMA_POSTGRES}
          ALTER TABLE settings ADD COLUMN IF NOT EXISTS logo_data TEXT NOT NULL DEFAULT '';
          ALTER TABLE settings ADD COLUMN IF NOT EXISTS signature_data TEXT NOT NULL DEFAULT '';
          ALTER TABLE settings ADD COLUMN IF NOT EXISTS invoice_prefix TEXT NOT NULL DEFAULT 'DA\\26-27\\';
          ALTER TABLE clients ADD COLUMN IF NOT EXISTS billing_cycle_day INTEGER NOT NULL DEFAULT 1;
        `);
      } else {
        const expensesReady = await adapter.get(
          "SELECT to_regclass('public.expenses') IS NOT NULL AS ready"
        );
        if (!expensesReady?.ready) {
          await adapter.exec(`
            CREATE TABLE IF NOT EXISTS expenses (
              id SERIAL PRIMARY KEY,
              month_id INTEGER NOT NULL REFERENCES billing_months(id) ON DELETE CASCADE,
              title TEXT NOT NULL,
              category TEXT NOT NULL DEFAULT 'General',
              vendor TEXT NOT NULL DEFAULT '',
              expense_type TEXT NOT NULL DEFAULT 'Variable' CHECK (expense_type IN ('Fixed', 'Variable')),
              amount_paise BIGINT NOT NULL DEFAULT 0 CHECK (amount_paise >= 0),
              expense_date TEXT NOT NULL,
              payment_mode TEXT NOT NULL DEFAULT 'UPI' CHECK (payment_mode IN ('Bank Transfer', 'UPI', 'Cash', 'Card', 'Other')),
              status TEXT NOT NULL DEFAULT 'Paid' CHECK (status IN ('Paid', 'Pending')),
              is_recurring SMALLINT NOT NULL DEFAULT 0,
              notes TEXT NOT NULL DEFAULT '',
              created_at TEXT NOT NULL,
              updated_at TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_expenses_month ON expenses(month_id);
            CREATE INDEX IF NOT EXISTS idx_expenses_category ON expenses(category);
          `);
        }
        const catsReady = await adapter.get(
          "SELECT to_regclass('public.expense_categories') IS NOT NULL AS ready"
        );
        if (!catsReady?.ready) {
          await adapter.exec(`
            CREATE TABLE IF NOT EXISTS expense_categories (
              id SERIAL PRIMARY KEY,
              name TEXT UNIQUE NOT NULL,
              default_type TEXT NOT NULL DEFAULT 'Variable' CHECK (default_type IN ('Fixed', 'Variable')),
              is_recurring SMALLINT NOT NULL DEFAULT 0,
              is_default SMALLINT NOT NULL DEFAULT 0,
              color TEXT NOT NULL DEFAULT '#0ea5e9',
              created_at TEXT NOT NULL
            );
          `);
        }
        await adapter.exec("ALTER TABLE invoices ADD COLUMN IF NOT EXISTS line_items_json TEXT NOT NULL DEFAULT ''");
      }
      await seedInitialData(adapter, { isLocalDefault: false });
      dbAdapter = adapter;
      return adapter;
    }

    const { DatabaseSync } = require('node:sqlite');
    const dbPath = options.dbPath || DEFAULT_DB_PATH;
    currentDbPath = dbPath;
    if (dbPath !== ':memory:') {
      ensureDir(path.dirname(dbPath));
    }
    const rawDb = new DatabaseSync(dbPath);
    rawDb.exec('PRAGMA foreign_keys = ON;');
    if (dbPath !== ':memory:') {
      rawDb.exec('PRAGMA journal_mode = WAL;');
    }
    rawDb.exec(SCHEMA_SQLITE);

    const cols = rawDb.prepare('PRAGMA table_info(settings)').all().map((c) => c.name);
    if (!cols.includes('invoice_prefix')) {
      rawDb.exec("ALTER TABLE settings ADD COLUMN invoice_prefix TEXT NOT NULL DEFAULT 'DA\\26-27\\'");
    }
    if (!cols.includes('logo_data')) {
      rawDb.exec("ALTER TABLE settings ADD COLUMN logo_data TEXT NOT NULL DEFAULT ''");
    }
    if (!cols.includes('signature_data')) {
      rawDb.exec("ALTER TABLE settings ADD COLUMN signature_data TEXT NOT NULL DEFAULT ''");
    }
    const clientCols = rawDb.prepare('PRAGMA table_info(clients)').all().map((c) => c.name);
    if (!clientCols.includes('billing_cycle_day')) {
      rawDb.exec('ALTER TABLE clients ADD COLUMN billing_cycle_day INTEGER NOT NULL DEFAULT 1');
    }
    const invoiceCols = rawDb.prepare('PRAGMA table_info(invoices)').all().map((c) => c.name);
    if (!invoiceCols.includes('line_items_json')) {
      rawDb.exec("ALTER TABLE invoices ADD COLUMN line_items_json TEXT NOT NULL DEFAULT ''");
    }

    const adapter = createSqliteAdapter(rawDb);
    await seedInitialData(adapter, { isLocalDefault: dbPath === DEFAULT_DB_PATH });
    dbAdapter = adapter;
    return adapter;
  })();

  try {
    return await initPromise;
  } catch (err) {
    initPromise = null;
    throw err;
  }
}

function getDb() {
  if (!dbAdapter) {
    throw new Error('Database not initialized. Call await initDatabase() first.');
  }
  return dbAdapter;
}

function getDbPath() {
  return currentDbPath;
}

async function closeDb() {
  initPromise = null;
  if (dbAdapter) {
    await dbAdapter.close();
    dbAdapter = null;
  }
}

module.exports = {
  initDatabase,
  getDb,
  getDbPath,
  closeDb,
  getUploadsDir,
  readAssetDataUri,
};
