const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const { createApp } = require('../index');
const { closeDb } = require('../db');
const { closeBrowser } = require('../services/renderer');
const { computeInvoiceStatus } = require('../services/statusEngine');

function request(baseUrl, method, urlPath, { token, body } = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlPath, baseUrl);
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request(
      url,
      {
        method,
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}),
        },
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const buf = Buffer.concat(chunks);
          const ct = res.headers['content-type'] || '';
          const parsed = ct.includes('application/json') ? JSON.parse(buf.toString('utf8')) : buf;
          resolve({ status: res.statusCode, headers: res.headers, data: parsed });
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function runTests() {
  const testDbUrl = process.env.TEST_DATABASE_URL || '';
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'amnik-test-'));
  const dbPath = path.join(tmpDir, 'test.db');
  const dbOpts = testDbUrl ? { databaseUrl: testDbUrl } : { dbPath, forceSqlite: true };
  console.log('Running Digital Amnik end-to-end test suite using', testDbUrl ? 'Neon PostgreSQL' : dbPath);

  let app = createApp(dbOpts);
  let server = app.listen(0);
  let port = server.address().port;
  let baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 0. Health & Vercel entrypoint check
    const healthRes = await request(baseUrl, 'GET', '/api/health');
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.data.status, 'ok');
    assert.equal(healthRes.data.storage, testDbUrl ? 'postgresql' : 'sqlite');
    const vercelApp = require('../../api/index');
    assert.equal(typeof vercelApp, 'function', 'api/index.js must export an Express app');
    // 1. Auth login
    const loginRes = await request(baseUrl, 'POST', '/api/auth/login', {
      body: { email: 'admin@digitalamnik.com', password: 'Amnik@2026' },
    });
    assert.equal(loginRes.status, 200, 'Admin login must succeed');
    const token = loginRes.data.token;
    assert.ok(token, 'JWT token must be issued');

    const bootRes = await request(baseUrl, 'GET', '/api/auth/bootstrap', { token });
    assert.equal(bootRes.status, 200, 'Bootstrap endpoint must succeed');
    assert.equal(bootRes.data.user.email, 'admin@digitalamnik.com');
    assert.ok(bootRes.data.settings && bootRes.data.settings.business_name);

    // 2. Verify initial months: December 2026, January 2027, February 2027
    const monthsRes = await request(baseUrl, 'GET', '/api/months', { token });
    assert.equal(monthsRes.status, 200);
    const labels = monthsRes.data.months.map((m) => m.label);
    assert.deepEqual(labels, ['December 2026', 'January 2027', 'February 2027']);
    const decMonth = monthsRes.data.months[0];
    const janMonth = monthsRes.data.months[1];

    // 3. Create 12 active clients (invoice numbers MUST NOT be assigned yet)
    for (let i = 1; i <= 12; i++) {
      const cRes = await request(baseUrl, 'POST', '/api/clients', {
        token,
        body: {
          client_name: `Client ${i}`,
          company_name: `Company ${i} Pvt Ltd`,
          phone: `98765432${String(i).padStart(2, '0')}`,
          email: `client${i}@example.com`,
          monthly_retainer: 15000 + i * 500,
          payment_due_day: i <= 5 ? 1 : 15,
          grace_period: 3,
          service_description: '360° Digital Marketing Retainer',
          status: 'Active',
        },
      });
      assert.equal(cRes.status, 201, `Client ${i} creation failed`);
    }

    // Verify settings sequence hasn't moved
    const settingsBefore = await request(baseUrl, 'GET', '/api/settings', { token });
    assert.equal(settingsBefore.data.settings.invoice_start_number, 55);
    assert.equal(settingsBefore.data.settings.last_invoice_number, 54);

    // 4. Active clients automatically sync to December 2026 without invoice numbers; bulk-generate -> 55..66
    const preGenDec = await request(baseUrl, 'GET', `/api/invoices?month_id=${decMonth.id}`, { token });
    assert.equal(preGenDec.data.invoices.length, 12, 'Active clients must auto-sync to December 2026');
    assert.ok(preGenDec.data.invoices.every((i) => i.invoice_number === null), 'Drafts must not have numbers yet');
    const c15 = preGenDec.data.invoices.find((i) => i.due_date === '2026-12-15');
    assert.ok(c15 && c15.invoice_date === '2026-12-15', '15-15 billing cycle client must have 15th invoice_date');

    const syncDec = await request(baseUrl, 'POST', `/api/months/${decMonth.id}/sync-clients`, { token });
    assert.equal(syncDec.data.added, 0, 'Re-syncing must not duplicate existing month drafts');

    const genDec = await request(baseUrl, 'POST', '/api/invoices/bulk-generate', {
      token,
      body: { month_id: decMonth.id },
    });
    assert.equal(genDec.status, 200);
    assert.equal(genDec.data.newlyGenerated, 12);

    const decInvoicesRes = await request(baseUrl, 'GET', `/api/invoices?month_id=${decMonth.id}&sort_by=invoice_number`, {
      token,
    });
    const decNumbers = decInvoicesRes.data.invoices.map((i) => i.invoice_number);
    assert.deepEqual(
      decNumbers,
      [55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66],
      'December 2026 invoices must sequentially number 55..66'
    );

    // 5. Duplicate prevention: re-generating Dec must yield 0 newlyGenerated & keep 55..66
    const regenDec = await request(baseUrl, 'POST', '/api/invoices/bulk-generate', {
      token,
      body: { month_id: decMonth.id },
    });
    assert.equal(regenDec.data.newlyGenerated, 0);
    assert.equal(regenDec.data.alreadyGenerated, 12);

    // 6. Sequential numbering across months: carry forward Jan 2027 & generate -> 67..78
    await request(baseUrl, 'POST', `/api/months/${janMonth.id}/sync-clients`, { token });
    const genJan = await request(baseUrl, 'POST', '/api/invoices/bulk-generate', {
      token,
      body: { month_id: janMonth.id },
    });
    assert.equal(genJan.data.newlyGenerated, 12);

    const janInvoicesRes = await request(baseUrl, 'GET', `/api/invoices?month_id=${janMonth.id}&sort_by=invoice_number`, {
      token,
    });
    const janNumbers = janInvoicesRes.data.invoices.map((i) => i.invoice_number);
    assert.equal(janNumbers[0], 67, 'January 2027 must continue at #67 without resetting');
    assert.equal(janNumbers[11], 78);

    // 7. Payment status logic & calendar-date overdue calculations (matches prompt & image 2)
    const sampleInv = { total_amount_paise: 1500000, amount_paid_paise: 0, due_date: '2026-12-01', grace_period: 3 };
    assert.equal(computeInvoiceStatus({ ...sampleInv, amount_paid_paise: 1500000, actual_payment_date: '2026-12-01' }, '2026-12-05').status_color, 'green');
    assert.equal(computeInvoiceStatus(sampleInv, '2026-12-04').computed_status, 'grace_period');
    assert.equal(computeInvoiceStatus(sampleInv, '2026-12-04').status_color, 'orange');
    assert.equal(computeInvoiceStatus(sampleInv, '2026-12-05').computed_status, 'overdue');
    assert.equal(computeInvoiceStatus(sampleInv, '2026-12-05').status_color, 'red');
    const paidInGrace = computeInvoiceStatus(
      { ...sampleInv, amount_paid_paise: 1500000, actual_payment_date: '2026-12-03' },
      '2026-12-10'
    );
    assert.equal(paidInGrace.status_color, 'green');
    assert.equal(paidInGrace.paid_in_grace_period, true);

    // 8. Partial payments & full payment transition
    const targetInv = decInvoicesRes.data.invoices[0]; // #55
    const part1 = await request(baseUrl, 'POST', '/api/payments', {
      token,
      body: {
        invoice_id: targetInv.id,
        payment_date: '2026-12-01',
        amount: 5000,
        payment_mode: 'UPI',
        transaction_ref: 'UPI-101',
      },
    });
    assert.equal(part1.status, 201);
    assert.equal(part1.data.invoice.computed_status, 'partially_paid');
    assert.equal(part1.data.invoice.remaining_balance, targetInv.total_amount - 5000);

    const part2 = await request(baseUrl, 'POST', '/api/payments', {
      token,
      body: {
        invoice_id: targetInv.id,
        payment_date: '2026-12-02',
        amount: targetInv.total_amount - 5000,
        payment_mode: 'Bank Transfer',
        transaction_ref: 'NEFT-202',
      },
    });
    assert.equal(part2.status, 201);
    assert.equal(part2.data.invoice.computed_status, 'paid');
    assert.equal(part2.data.invoice.status_color, 'green');
    assert.equal(part2.data.invoice.remaining_balance, 0);

    // 9. New month creation carries forward clients WITHOUT carrying payment status
    const marRes = await request(baseUrl, 'POST', '/api/months', {
      token,
      body: { year: 2027, month: 3 },
    });
    assert.equal(marRes.status, 201);
    assert.equal(marRes.data.month.label, 'March 2027');
    assert.equal(marRes.data.carriedCount, 12);
    const marInvoices = await request(baseUrl, 'GET', `/api/invoices?month_id=${marRes.data.month.id}`, { token });
    assert.ok(marInvoices.data.invoices.every((i) => i.invoice_number === null && i.amount_paid === 0));

    // 10. Deleting a client preserves historical invoices
    const clientsList = await request(baseUrl, 'GET', '/api/clients', { token });
    const firstClient = clientsList.data.clients[0];
    const delClient = await request(baseUrl, 'DELETE', `/api/clients/${firstClient.id}`, { token });
    assert.equal(delClient.status, 200);
    const invCheck = await request(baseUrl, 'GET', `/api/invoices/${targetInv.id}`, { token });
    assert.equal(invCheck.status, 200);
    assert.equal(invCheck.data.invoice.invoice_number, 55);

    // 11. PDF, JPG, and Bulk ZIP generation
    const pdfRes = await request(baseUrl, 'GET', `/api/downloads/invoice/${targetInv.id}/pdf`, { token });
    assert.equal(pdfRes.status, 200);
    assert.ok(pdfRes.data.subarray(0, 5).toString('utf8') === '%PDF-', 'Output must be a valid PDF binary');

    const jpgRes = await request(baseUrl, 'GET', `/api/downloads/invoice/${targetInv.id}/image?format=jpg`, { token });
    assert.equal(jpgRes.status, 200);
    assert.equal(jpgRes.data[0], 0xff);
    assert.equal(jpgRes.data[1], 0xd8);

    const firstThreeIds = decInvoicesRes.data.invoices.slice(0, 3).map((i) => i.id);
    const zipRes = await request(baseUrl, 'POST', '/api/downloads/bulk-zip', {
      token,
      body: { invoice_ids: firstThreeIds, format: 'both' },
    });
    assert.equal(zipRes.status, 200);
    assert.equal(zipRes.data[0], 0x50); // 'P'
    assert.equal(zipRes.data[1], 0x4b); // 'K'
    assert.ok(zipRes.data.toString('latin1').includes('Invoice_55_Client_1.jpg'), 'ZIP must contain named JPG');
    assert.ok(zipRes.data.toString('latin1').includes('Invoice_55_Client_1.pdf'), 'ZIP must contain named PDF');

    // 12. Persistence across server restart
    await new Promise((r) => server.close(r));
    await closeDb();

    app = createApp(dbOpts);
    server = app.listen(0);
    port = server.address().port;
    baseUrl = `http://127.0.0.1:${port}`;

    const afterRestartInv = await request(baseUrl, 'GET', `/api/invoices/${targetInv.id}`, { token });
    assert.equal(afterRestartInv.status, 200);
    assert.equal(afterRestartInv.data.invoice.invoice_number, 55);
    assert.equal(afterRestartInv.data.invoice.computed_status, 'paid');
    assert.equal(afterRestartInv.data.payments.length, 2);

    // Verify DB-stored logo asset endpoint works cleanly
    const logoRes = await request(baseUrl, 'GET', '/api/settings/asset/logo');
    assert.equal(logoRes.status, 200);
    assert.ok(logoRes.headers['content-type'].startsWith('image/'));

    // 13. Flexible Excel import + deduplication + auto-sync to open months
    const XLSX = require('xlsx');
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet([
      {
        'Company Name': 'Excel Test Brand',
        Amount: '₹9,500/-',
        'Billing Cycle': '15-15',
        Phone: '9988776655',
      },
    ]);
    XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
    const xlsxBuf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    const fd1 = new FormData();
    fd1.append('file', new Blob([xlsxBuf]), 'clients.xlsx');
    const imp1 = await fetch(`${baseUrl}/api/clients/import`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: fd1,
    }).then((r) => r.json());
    assert.equal(imp1.imported, 1, 'First Excel upload should import 1 client');
    assert.equal(imp1.skipped, 0);

    const fd2 = new FormData();
    fd2.append('file', new Blob([xlsxBuf]), 'clients.xlsx');
    const imp2 = await fetch(`${baseUrl}/api/clients/import`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: fd2,
    }).then((r) => r.json());
    assert.equal(imp2.imported, 0, 'Re-uploading same Excel must NOT duplicate client');
    assert.equal(imp2.updated, 1, 'Re-uploading same Excel should update existing client');

    const decAfterImport = await request(baseUrl, 'GET', `/api/invoices?month_id=${decMonth.id}&client_name=Excel`, {
      token,
    });
    assert.equal(decAfterImport.data.invoices.length, 1);
    assert.equal(decAfterImport.data.invoices[0].total_amount, 9500);
    assert.equal(decAfterImport.data.invoices[0].invoice_date, '2026-12-15');
    assert.equal(decAfterImport.data.invoices[0].due_date, '2026-12-15');

    // 14. Editing an active client syncs unpaid current-month numbered invoice while preserving invoice_number & paid invoices
    const excelClientList = await request(baseUrl, 'GET', '/api/clients?search=Excel', { token });
    const excelClient = excelClientList.data.clients[0];
    const genExcel = await request(baseUrl, 'POST', `/api/invoices/${decAfterImport.data.invoices[0].id}/generate`, { token });
    const assignedNum = genExcel.data.invoice.invoice_number;
    assert.ok(assignedNum >= 79);

    await request(baseUrl, 'PUT', `/api/clients/${excelClient.id}`, {
      token,
      body: { ...excelClient, monthly_retainer: 12500 },
    });
    const decAfterEdit = await request(baseUrl, 'GET', `/api/invoices/${decAfterImport.data.invoices[0].id}`, { token });
    assert.equal(decAfterEdit.data.invoice.total_amount, 12500, 'Editing client must sync unpaid numbered Dec invoice');
    assert.equal(decAfterEdit.data.invoice.invoice_number, assignedNum, 'Invoice number must be preserved on edit');

    // 16. Connected Expenses & Multi-Month Calculator
    // Check baseline summary for Dec & Jan (months[0], months[1])
    const monthsListRes = await request(baseUrl, 'GET', '/api/months', { token });
    const decId = monthsListRes.data.months[0].id;
    const janId = monthsListRes.data.months[1].id;
    const beforePaySummary = await request(baseUrl, 'GET', `/api/expenses/summary?month_ids=${decId}`, { token });
    const paidIncomeBefore = beforePaySummary.data.summary.paid_income;

    // Add an expense in Dec (10000, Fixed, recurring) and one in Jan (4000, Variable)
    const expDec = await request(baseUrl, 'POST', '/api/expenses', {
      token,
      body: {
        month_id: decId,
        title: 'Office Rent',
        category: 'Office Rent & Utilities',
        expense_type: 'Fixed',
        amount: 10000,
        status: 'Paid',
        is_recurring: true,
      },
    });
    assert.equal(expDec.status, 201);

    const expJan = await request(baseUrl, 'POST', '/api/expenses', {
      token,
      body: {
        month_id: janId,
        title: 'Meta Ads Boost',
        category: 'Client Ad Spend & Shoots',
        expense_type: 'Variable',
        amount: 4000,
        status: 'Pending',
        is_recurring: false,
      },
    });
    assert.equal(expJan.status, 201);

    // Mark the Dec invoice (12500) as Paid -> Paid Income for Dec should jump by 12500!
    await request(baseUrl, 'POST', '/api/payments', {
      token,
      body: {
        invoice_id: decAfterImport.data.invoices[0].id,
        amount: 12500,
        payment_mode: 'UPI',
      },
    });

    const afterPayDec = await request(baseUrl, 'GET', `/api/expenses/summary?month_ids=${decId}`, { token });
    assert.equal(afterPayDec.data.summary.paid_income, paidIncomeBefore + 12500);
    assert.equal(afterPayDec.data.summary.total_expenses, 10000);
    assert.equal(afterPayDec.data.summary.net_profit, (paidIncomeBefore + 12500) - 10000);

    // Multi-month selection (Dec + Jan)
    const multiSummary = await request(baseUrl, 'GET', `/api/expenses/summary?month_ids=${decId},${janId}`, { token });
    assert.equal(multiSummary.data.monthly_breakdown.length, 2);
    assert.equal(multiSummary.data.summary.total_expenses, 14000);
    assert.equal(multiSummary.data.summary.fixed_expenses, 10000);
    assert.equal(multiSummary.data.summary.variable_expenses, 4000);

    // Copy recurring from Dec to Jan
    const copyRes = await request(baseUrl, 'POST', '/api/expenses/copy-recurring', {
      token,
      body: { source_month_id: decId, target_month_id: janId },
    });
    assert.equal(copyRes.data.copied_count, 1);

    // Toggle status on Jan expense
    const toggled = await request(baseUrl, 'PATCH', `/api/expenses/${expJan.data.expense.id}/toggle-status`, { token });
    assert.equal(toggled.data.expense.status, 'Paid');

    // Yearly summary filter
    const yearlyRes = await request(baseUrl, 'GET', '/api/expenses/summary?year=2026', { token });
    assert.ok(Array.isArray(yearlyRes.data.available_years) && yearlyRes.data.available_years.includes(2026));
    assert.ok(yearlyRes.data.summary.total_expenses >= 10000);

    // Custom expense category CRUD
    const catsRes = await request(baseUrl, 'GET', '/api/expenses/categories', { token });
    assert.ok(catsRes.data.categories.length >= 6);
    const createdCat = await request(baseUrl, 'POST', '/api/expenses/categories', {
      token,
      body: { name: 'Internet & WiFi', default_type: 'Fixed', is_recurring: true },
    });
    assert.equal(createdCat.status, 201);
    assert.equal(createdCat.data.category.name, 'Internet & WiFi');

    const expCustom = await request(baseUrl, 'POST', '/api/expenses', {
      token,
      body: {
        month_id: decId,
        title: 'Airtel Fiber',
        category: 'Internet & WiFi',
        expense_type: 'Fixed',
        amount: 1200,
        status: 'Paid',
        is_recurring: true,
      },
    });
    assert.equal(expCustom.status, 201);

    const delCustomCat = await request(baseUrl, 'DELETE', `/api/expenses/categories/${createdCat.data.category.id}`, {
      token,
    });
    assert.equal(delCustomCat.status, 200);

    // 17. Multiple services in a single invoice
    const multiSvcInv = await request(baseUrl, 'POST', '/api/invoices', {
      token,
      body: {
        month_id: janId,
        client_name: 'Multi Service Client',
        line_items: [
          { description: 'Social media marketing', month: 'JANUARY', quantity: 1, rate: 8000 },
          { description: 'Meta Ads Management', month: 'DEC', quantity: 2, rate: 2500 },
        ],
      },
    });
    assert.equal(multiSvcInv.status, 201);
    assert.equal(multiSvcInv.data.invoice.total_amount, 13000);
    assert.equal(multiSvcInv.data.invoice.line_items.length, 2);
    const multiPreviewRes = await fetch(`${baseUrl}/api/downloads/invoice/${multiSvcInv.data.invoice.id}/preview`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const multiHtml = await multiPreviewRes.text();
    assert.ok(multiHtml.includes('Social media marketing'));
    assert.ok(multiHtml.includes('Meta Ads Management'));
    assert.ok(multiHtml.includes('JANUARY'));
    assert.ok(multiHtml.includes('DEC'));
    assert.ok(multiHtml.includes('02'));

    console.log('ALL 17 END-TO-END TESTS PASSED SUCCESSFULLY!');
  } finally {
    await closeBrowser().catch(() => {});
    await new Promise((r) => server.close(r));
    await closeDb();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
