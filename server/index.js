const fs = require('node:fs');
const path = require('node:path');
const express = require('express');

// Load .env.local / .env automatically in local/CLI environments if not already set
for (const envFile of ['.env.local', '.env']) {
  const envPath = path.join(__dirname, '..', envFile);
  if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (process.env[key] === undefined || process.env[key] === '') {
        process.env[key] = val;
      }
    }
  }
}
const cors = require('cors');
const { initDatabase } = require('./db');
const { authMiddleware } = require('./auth');
const { closeBrowser } = require('./services/renderer');

const authRoutes = require('./routes/auth');
const dashboardRoutes = require('./routes/dashboard');
const clientsRoutes = require('./routes/clients');
const monthsRoutes = require('./routes/months');
const invoicesRoutes = require('./routes/invoices');
const paymentsRoutes = require('./routes/payments');
const downloadsRoutes = require('./routes/downloads');
const remindersRoutes = require('./routes/reminders');
const reportsRoutes = require('./routes/reports');
const settingsRoutes = require('./routes/settings');
const expensesRoutes = require('./routes/expenses');

function createApp(options = {}) {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) =>
    res.json({
      status: 'ok',
      app: 'Digital Amnik Invoice Manager',
      storage: options.databaseUrl || (process.env.DATABASE_URL && !options.forceSqlite) ? 'postgresql' : 'sqlite',
      vercel: Boolean(process.env.VERCEL),
    })
  );

  // Lazy DB initialization for both Vercel serverless & local Express server
  app.use('/api', async (req, res, next) => {
    if (req.path === '/health') return next();
    try {
      await initDatabase(options);
      return next();
    } catch (err) {
      return next(err);
    }
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/dashboard', authMiddleware, dashboardRoutes);
  app.use('/api/clients', authMiddleware, clientsRoutes);
  app.use('/api/months', authMiddleware, monthsRoutes);
  app.use('/api/invoices', authMiddleware, invoicesRoutes);
  app.use('/api/payments', authMiddleware, paymentsRoutes);
  app.use('/api/downloads', authMiddleware, downloadsRoutes);
  app.use('/api/reminders', authMiddleware, remindersRoutes);
  app.use('/api/reports', authMiddleware, reportsRoutes);
  app.use('/api/expenses', authMiddleware, expensesRoutes);
  app.use(
    '/api/settings',
    (req, res, next) => {
      if (req.method === 'GET' && req.path.startsWith('/asset/')) {
        return next();
      }
      return authMiddleware(req, res, next);
    },
    settingsRoutes
  );

  // Serve built React frontend in local/VPS single-server mode
  if (!process.env.VERCEL) {
    const clientDist = path.join(__dirname, '..', 'client', 'dist');
    if (fs.existsSync(clientDist)) {
      app.use(express.static(clientDist));
      app.get('*', (req, res) => {
        if (req.path.startsWith('/api/')) {
          return res.status(404).json({ error: 'API route not found' });
        }
        return res.sendFile(path.join(clientDist, 'index.html'));
      });
    }
  }

  app.use((err, _req, res, _next) => {
    console.error('Server error:', err);
    res.status(500).json({ error: err.message || 'Internal server error' });
  });

  return app;
}

if (require.main === module) {
  (async () => {
    await initDatabase();
    const PORT = Number(process.env.PORT || 5000);
    const app = createApp();
    const server = app.listen(PORT, () => {
      console.log(`Digital Amnik Invoice Manager running at http://localhost:${PORT}`);
    });

    const shutdown = async () => {
      await closeBrowser().catch(() => {});
      server.close(() => process.exit(0));
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  })();
}

module.exports = { createApp };
