const { paiseToRupees } = require('./money');
const { getTodayDateStr } = require('./statusEngine');

function parseMonthIds(monthIdsRaw, allMonths, yearRaw) {
  const yearStr = String(yearRaw || '').trim();
  if (yearStr && yearStr.toLowerCase() !== 'all') {
    const targetYear = Number(yearStr);
    if (Number.isInteger(targetYear)) {
      const yearMonths = allMonths.filter((m) => Number(m.year) === targetYear);
      return {
        isAll: yearMonths.length === allMonths.length && allMonths.length > 0,
        selectedIds: yearMonths.map((m) => Number(m.id)),
      };
    }
  }

  const validIds = new Set(allMonths.map((m) => Number(m.id)));
  const rawStr = Array.isArray(monthIdsRaw) ? monthIdsRaw.join(',') : String(monthIdsRaw || '').trim();

  if (!rawStr) {
    if (allMonths.length === 0) return { isAll: true, selectedIds: [] };
    const currentKey = getTodayDateStr().slice(0, 7);
    const currentMonth = allMonths.find((m) => m.month_key === currentKey) || allMonths[0];
    return { isAll: false, selectedIds: [Number(currentMonth.id)] };
  }

  if (rawStr.toLowerCase() === 'all') {
    return { isAll: true, selectedIds: allMonths.map((m) => Number(m.id)) };
  }

  const parsed = [];
  const seen = new Set();
  for (const part of rawStr.split(',')) {
    const id = Number(part.trim());
    if (Number.isInteger(id) && validIds.has(id) && !seen.has(id)) {
      seen.add(id);
      parsed.push(id);
    }
  }

  if (parsed.length === 0 && allMonths.length > 0) {
    const currentKey = getTodayDateStr().slice(0, 7);
    const currentMonth = allMonths.find((m) => m.month_key === currentKey) || allMonths[0];
    return { isAll: false, selectedIds: [Number(currentMonth.id)] };
  }

  return {
    isAll: parsed.length === allMonths.length && allMonths.length > 0,
    selectedIds: parsed,
  };
}

/**
 * Dynamically calculates connected Income (only Paid / received amounts from Income Dashboard)
 * and Expenses across one or multiple selected months, or a full year.
 */
async function calculateConnectedFinance(db, { monthIdsRaw, yearRaw } = {}) {
  const [allMonths, rawCategories] = await Promise.all([
    db.all('SELECT * FROM billing_months ORDER BY year ASC, month ASC'),
    db.all('SELECT * FROM expense_categories ORDER BY is_default DESC, id ASC'),
  ]);
  const categories = rawCategories.map((c) => ({
    ...c,
    is_recurring: Boolean(c.is_recurring),
    is_default: Boolean(c.is_default),
  }));
  const availableYears = Array.from(new Set(allMonths.map((m) => Number(m.year)))).sort((a, b) => a - b);
  const { isAll, selectedIds } = parseMonthIds(monthIdsRaw, allMonths, yearRaw);

  if (selectedIds.length === 0) {
    return {
      is_all_months: true,
      selected_month_ids: [],
      available_years: availableYears,
      months: allMonths,
      categories,
      summary: {
        paid_income: 0,
        total_invoiced: 0,
        pending_income: 0,
        paid_invoices_count: 0,
        total_invoices_count: 0,
        total_expenses: 0,
        paid_expenses: 0,
        pending_expenses: 0,
        fixed_expenses: 0,
        variable_expenses: 0,
        recurring_expenses: 0,
        expenses_count: 0,
        net_profit: 0,
        net_cash_flow: 0,
        projected_profit: 0,
        profit_margin_percent: 0,
        expense_ratio_percent: 0,
      },
      monthly_breakdown: [],
      by_category: [],
    };
  }

  const placeholders = selectedIds.map(() => '?').join(', ');
  const [invoiceRows, expenseRows] = await Promise.all([
    db.all(
      `SELECT id, month_id, total_amount_paise, amount_paid_paise
       FROM invoices
       WHERE month_id IN (${placeholders})`,
      selectedIds
    ),
    db.all(
      `SELECT id, month_id, category, expense_type, amount_paise, status, is_recurring
       FROM expenses
       WHERE month_id IN (${placeholders})`,
      selectedIds
    ),
  ]);

  const selectedMonths = allMonths.filter((m) => selectedIds.includes(Number(m.id)));
  const monthBuckets = new Map();
  for (const m of selectedMonths) {
    monthBuckets.set(Number(m.id), {
      month_id: Number(m.id),
      month_key: m.month_key,
      label: m.label,
      paid_income_paise: 0,
      total_invoiced_paise: 0,
      paid_invoices_count: 0,
      total_invoices_count: 0,
      total_expenses_paise: 0,
      paid_expenses_paise: 0,
      pending_expenses_paise: 0,
      fixed_expenses_paise: 0,
      variable_expenses_paise: 0,
      recurring_expenses_paise: 0,
      expenses_count: 0,
    });
  }

  let paidIncomePaise = 0;
  let totalInvoicedPaise = 0;
  let paidInvoicesCount = 0;
  const totalInvoicesCount = invoiceRows.length;

  for (const inv of invoiceRows) {
    const totalAmt = Number(inv.total_amount_paise || 0);
    const paidAmt = Number(inv.amount_paid_paise || 0);
    const isFullyPaid = totalAmt > 0 && paidAmt >= totalAmt;

    paidIncomePaise += paidAmt;
    totalInvoicedPaise += totalAmt;
    if (isFullyPaid) paidInvoicesCount += 1;

    const bucket = monthBuckets.get(Number(inv.month_id));
    if (bucket) {
      bucket.paid_income_paise += paidAmt;
      bucket.total_invoiced_paise += totalAmt;
      bucket.total_invoices_count += 1;
      if (isFullyPaid) bucket.paid_invoices_count += 1;
    }
  }

  let totalExpensesPaise = 0;
  let paidExpensesPaise = 0;
  let pendingExpensesPaise = 0;
  let fixedExpensesPaise = 0;
  let variableExpensesPaise = 0;
  let recurringExpensesPaise = 0;
  const categoryMap = new Map();

  for (const exp of expenseRows) {
    const amt = Number(exp.amount_paise || 0);
    const isPaid = exp.status === 'Paid';
    const isFixed = exp.expense_type === 'Fixed';
    const isRecurring = Number(exp.is_recurring || 0) === 1;
    const cat = String(exp.category || 'General').trim() || 'General';

    totalExpensesPaise += amt;
    if (isPaid) paidExpensesPaise += amt;
    else pendingExpensesPaise += amt;

    if (isFixed) fixedExpensesPaise += amt;
    else variableExpensesPaise += amt;

    if (isRecurring) recurringExpensesPaise += amt;

    const bucket = monthBuckets.get(Number(exp.month_id));
    if (bucket) {
      bucket.total_expenses_paise += amt;
      if (isPaid) bucket.paid_expenses_paise += amt;
      else bucket.pending_expenses_paise += amt;
      if (isFixed) bucket.fixed_expenses_paise += amt;
      else bucket.variable_expenses_paise += amt;
      if (isRecurring) bucket.recurring_expenses_paise += amt;
      bucket.expenses_count += 1;
    }

    if (!categoryMap.has(cat)) {
      categoryMap.set(cat, {
        category: cat,
        total_paise: 0,
        paid_paise: 0,
        pending_paise: 0,
        count: 0,
      });
    }
    const catEntry = categoryMap.get(cat);
    catEntry.total_paise += amt;
    if (isPaid) catEntry.paid_paise += amt;
    else catEntry.pending_paise += amt;
    catEntry.count += 1;
  }

  const pendingIncomePaise = Math.max(0, totalInvoicedPaise - paidIncomePaise);
  const netProfitPaise = paidIncomePaise - totalExpensesPaise;
  const netCashFlowPaise = paidIncomePaise - paidExpensesPaise;
  const projectedProfitPaise = totalInvoicedPaise - totalExpensesPaise;

  const profitMarginPercent =
    paidIncomePaise > 0 ? Math.round((netProfitPaise / paidIncomePaise) * 1000) / 10 : 0;
  const expenseRatioPercent =
    paidIncomePaise > 0 ? Math.round((totalExpensesPaise / paidIncomePaise) * 1000) / 10 : 0;

  const monthlyBreakdown = Array.from(monthBuckets.values()).map((b) => {
    const mNetProfit = b.paid_income_paise - b.total_expenses_paise;
    const mNetCash = b.paid_income_paise - b.paid_expenses_paise;
    const mPendingIncome = Math.max(0, b.total_invoiced_paise - b.paid_income_paise);
    return {
      month_id: b.month_id,
      month_key: b.month_key,
      label: b.label,
      paid_income: paiseToRupees(b.paid_income_paise),
      total_invoiced: paiseToRupees(b.total_invoiced_paise),
      pending_income: paiseToRupees(mPendingIncome),
      paid_invoices_count: b.paid_invoices_count,
      total_invoices_count: b.total_invoices_count,
      total_expenses: paiseToRupees(b.total_expenses_paise),
      paid_expenses: paiseToRupees(b.paid_expenses_paise),
      pending_expenses: paiseToRupees(b.pending_expenses_paise),
      fixed_expenses: paiseToRupees(b.fixed_expenses_paise),
      variable_expenses: paiseToRupees(b.variable_expenses_paise),
      recurring_expenses: paiseToRupees(b.recurring_expenses_paise),
      expenses_count: b.expenses_count,
      net_profit: paiseToRupees(mNetProfit),
      net_cash_flow: paiseToRupees(mNetCash),
      profit_margin_percent:
        b.paid_income_paise > 0 ? Math.round((mNetProfit / b.paid_income_paise) * 1000) / 10 : 0,
    };
  });

  const byCategory = Array.from(categoryMap.values())
    .sort((a, b) => b.total_paise - a.total_paise)
    .map((c) => ({
      category: c.category,
      total_amount: paiseToRupees(c.total_paise),
      paid_amount: paiseToRupees(c.paid_paise),
      pending_amount: paiseToRupees(c.pending_paise),
      count: c.count,
      share_percent:
        totalExpensesPaise > 0 ? Math.round((c.total_paise / totalExpensesPaise) * 1000) / 10 : 0,
    }));

  return {
    is_all_months: isAll,
    selected_month_ids: selectedIds,
    available_years: availableYears,
    months: allMonths,
    categories,
    summary: {
      paid_income: paiseToRupees(paidIncomePaise),
      total_invoiced: paiseToRupees(totalInvoicedPaise),
      pending_income: paiseToRupees(pendingIncomePaise),
      paid_invoices_count: paidInvoicesCount,
      total_invoices_count: totalInvoicesCount,
      total_expenses: paiseToRupees(totalExpensesPaise),
      paid_expenses: paiseToRupees(paidExpensesPaise),
      pending_expenses: paiseToRupees(pendingExpensesPaise),
      fixed_expenses: paiseToRupees(fixedExpensesPaise),
      variable_expenses: paiseToRupees(variableExpensesPaise),
      recurring_expenses: paiseToRupees(recurringExpensesPaise),
      expenses_count: expenseRows.length,
      net_profit: paiseToRupees(netProfitPaise),
      net_cash_flow: paiseToRupees(netCashFlowPaise),
      projected_profit: paiseToRupees(projectedProfitPaise),
      profit_margin_percent: profitMarginPercent,
      expense_ratio_percent: expenseRatioPercent,
    },
    monthly_breakdown: monthlyBreakdown,
    by_category: byCategory,
  };
}

module.exports = {
  parseMonthIds,
  calculateConnectedFinance,
};
