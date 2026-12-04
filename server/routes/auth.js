const express = require('express');
const bcrypt = require('bcryptjs');
const { getDb } = require('../db');
const { signToken, authMiddleware } = require('../auth');
const { getPublicSettings } = require('./settings');
const { computeInvoiceStatus, diffDays, getTodayDateStr } = require('../services/statusEngine');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }
    const db = getDb();
    const user = await db.get('SELECT * FROM users WHERE LOWER(email) = LOWER(?)', [String(email).trim()]);
    if (!user || !bcrypt.compareSync(String(password), user.password_hash)) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    const token = signToken(user);
    return res.json({
      token,
      user: { id: user.id, email: user.email, name: user.name },
    });
  })
);

router.get(
  '/me',
  authMiddleware,
  asyncHandler(async (req, res) => {
    const db = getDb();
    const user = await db.get('SELECT id, email, name, created_at FROM users WHERE id = ?', [req.user.id]);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    return res.json({ user });
  })
);

router.get(
  '/bootstrap',
  authMiddleware,
  asyncHandler(async (req, res) => {
    const db = getDb();
    const today = getTodayDateStr();
    const [user, settings, openRows] = await Promise.all([
      db.get('SELECT id, email, name, created_at FROM users WHERE id = ?', [req.user.id]),
      getPublicSettings(db),
      db.all(
        'SELECT total_amount_paise, amount_paid_paise, due_date, grace_period, actual_payment_date FROM invoices WHERE amount_paid_paise < total_amount_paise'
      ),
    ]);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    let reminderCount = 0;
    for (const r of openRows) {
      const st = computeInvoiceStatus(r, today);
      if (st.is_overdue || diffDays(r.due_date, today) === 0) {
        reminderCount += 1;
      }
    }
    return res.json({ user, settings, reminder_count: reminderCount });
  })
);

router.post(
  '/change-password',
  authMiddleware,
  asyncHandler(async (req, res) => {
    const { currentPassword, newPassword, name, email } = req.body || {};
    const db = getDb();
    const user = await db.get('SELECT * FROM users WHERE id = ?', [req.user.id]);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    if (!currentPassword || !bcrypt.compareSync(String(currentPassword), user.password_hash)) {
      return res.status(400).json({ error: 'Current password is incorrect' });
    }
    if (newPassword && String(newPassword).length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters' });
    }

    const nextHash = newPassword ? bcrypt.hashSync(String(newPassword), 10) : user.password_hash;
    const nextName = name ? String(name).trim() : user.name;
    const nextEmail = email ? String(email).trim() : user.email;

    try {
      await db.run('UPDATE users SET name = ?, email = ?, password_hash = ? WHERE id = ?', [
        nextName,
        nextEmail,
        nextHash,
        user.id,
      ]);
    } catch (err) {
      if (String(err.message).toLowerCase().includes('unique') || err.code === '23505') {
        return res.status(400).json({ error: 'Email already in use' });
      }
      throw err;
    }

    const updated = await db.get('SELECT id, email, name FROM users WHERE id = ?', [user.id]);
    const token = signToken(updated);
    return res.json({ user: updated, token, message: 'Account updated successfully' });
  })
);

module.exports = router;
