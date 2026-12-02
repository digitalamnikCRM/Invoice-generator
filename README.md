# Digital Amnik — Smart Invoice & Payment Management System

Full-stack invoice automation, sequential numbering (`DA\26-27\55+`), payment tracking, WhatsApp reminders, and bulk PDF/JPG ZIP generation for **Digital Amnik**.

Supports **both** modes seamlessly:
- **Local Mode:** Uses local SQLite (`server/data/digital_amnik.db`) + local Chrome.
- **Vercel Cloud Mode (Free & Persistent):** Uses PostgreSQL (`DATABASE_URL` via Neon/Supabase) + `@sparticuz/chromium` + DB-stored logos/signatures.

---

## Deploying to Vercel (100% Free & Persistent)

1. **Create a Free PostgreSQL Database (1 minute):**
   - Sign in to [Neon](https://neon.tech) (or [Supabase](https://supabase.com)) and create a free project.
   - Copy the **PostgreSQL Connection String** (`postgres://...`).

2. **Push to GitHub & Import to Vercel:**
   - Push this folder to a GitHub repository.
   - Open [Vercel](https://vercel.com) → **Add New Project** → Import your repository.
   - Vercel automatically reads [vercel.json](vercel.json).

3. **Set Environment Variables in Vercel:**
   - `DATABASE_URL` = your Neon/Supabase PostgreSQL connection string
   - `JWT_SECRET` = any long random secret string (e.g., 32+ chars)

4. **Deploy!**
   - Tables, default months (`December 2026`, `January 2027`, `February 2027`), Digital Amnik logo, bank details, and admin login (`admin@digitalamnik.com` / `Amnik@2026`) initialize automatically on first request.
   - **Important:** Change your default password inside **Settings → Account & Password** after first login.

---

## Running Locally

- Open **http://localhost:5000** (or double-click `start.bat` / run `npm start`).
- Default login: `admin@digitalamnik.com` / `Amnik@2026`.
- Run automated tests: `npm test`
- Build frontend bundle: `npm run build`
