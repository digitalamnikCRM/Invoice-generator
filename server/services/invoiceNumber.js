/**
 * Atomically allocates the next unique invoice number inside a DB transaction.
 * Works identically on SQLite (BEGIN IMMEDIATE) and PostgreSQL (SELECT ... FOR UPDATE).
 */
async function allocateNextNumberInTx(tx) {
  const settings = await tx.get('SELECT invoice_start_number FROM settings WHERE id = 1');
  const startNumber = Math.max(1, Number(settings?.invoice_start_number ?? 55));

  const seqSql = tx.isPostgres
    ? 'SELECT last_number FROM invoice_sequence WHERE id = 1 FOR UPDATE'
    : 'SELECT last_number FROM invoice_sequence WHERE id = 1';
  const seq = await tx.get(seqSql);
  const maxExistingRow = await tx.get('SELECT COALESCE(MAX(invoice_number), 0) AS max_num FROM invoices');

  const floor = Math.max(Number(seq?.last_number ?? 0), Number(maxExistingRow?.max_num ?? 0), startNumber - 1);
  const nextNumber = floor + 1;

  await tx.run('UPDATE invoice_sequence SET last_number = ? WHERE id = 1', [nextNumber]);
  return nextNumber;
}

async function assignInvoiceNumber(db, invoiceId) {
  return db.transaction(async (tx) => {
    const inv = await tx.get('SELECT * FROM invoices WHERE id = ?', [invoiceId]);
    if (!inv) {
      throw new Error('Invoice not found');
    }
    if (inv.invoice_number !== null && inv.invoice_number !== undefined) {
      return { invoice: inv, alreadyGenerated: true };
    }
    const nextNumber = await allocateNextNumberInTx(tx);
    const now = new Date().toISOString();
    await tx.run('UPDATE invoices SET invoice_number = ?, generated_at = ?, updated_at = ? WHERE id = ?', [
      nextNumber,
      now,
      now,
      invoiceId,
    ]);
    const updated = await tx.get('SELECT * FROM invoices WHERE id = ?', [invoiceId]);
    return { invoice: updated, alreadyGenerated: false };
  });
}

async function assignInvoiceNumbersBulk(db, invoiceIds) {
  return db.transaction(async (tx) => {
    const results = [];
    const now = new Date().toISOString();

    for (const id of invoiceIds) {
      const inv = await tx.get('SELECT * FROM invoices WHERE id = ?', [id]);
      if (!inv) continue;
      if (inv.invoice_number !== null && inv.invoice_number !== undefined) {
        results.push({ id: inv.id, invoice_number: inv.invoice_number, alreadyGenerated: true });
        continue;
      }
      const nextNumber = await allocateNextNumberInTx(tx);
      await tx.run('UPDATE invoices SET invoice_number = ?, generated_at = ?, updated_at = ? WHERE id = ?', [
        nextNumber,
        now,
        now,
        id,
      ]);
      results.push({ id: inv.id, invoice_number: nextNumber, alreadyGenerated: false });
    }
    return results;
  });
}

module.exports = {
  allocateNextNumberInTx,
  assignInvoiceNumber,
  assignInvoiceNumbersBulk,
};
