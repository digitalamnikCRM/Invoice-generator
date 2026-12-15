import React, { useEffect, useMemo, useState } from 'react';
import {
  Wallet,
  TrendingUp,
  TrendingDown,
  Plus,
  Calendar,
  ArrowLeftRight,
  Search,
  Repeat,
  CheckCircle2,
  Clock,
  Pencil,
  Trash2,
  CheckSquare,
  Square,
  X,
  RefreshCw,
  Users,
  Home,
  Coffee,
  Sparkles,
  Megaphone,
  Zap,
  BarChart3,
  ArrowRight,
  Tag,
  FolderPlus,
  User,
} from 'lucide-react';
import { apiRequest, formatDate, formatINR } from '../api/client';

const EXPENSE_TABS = [
  {
    id: 'expense-salary',
    label: '1. Salary',
    category: 'Salary',
    icon: Users,
    titleLabel: 'Employee Name',
    titlePlaceholder: 'e.g. Rahul Sharma',
    vendorLabel: 'Role / Designation',
    vendorPlaceholder: 'e.g. Video Editor',
    defaultType: 'Fixed',
    defaultRecurring: true,
    defaultStatus: 'Pending',
    colorClass: 'bg-blue-50 text-blue-700 border-blue-200',
    barColor: 'bg-blue-600',
    strokeColor: '#2563eb',
    description: 'Add each employee name and monthly salary. Marking Paid updates All Expense automatically.',
  },
  {
    id: 'expense-rents',
    label: '2. Rents',
    category: 'Rents',
    icon: Home,
    titleLabel: 'Rent Item',
    titlePlaceholder: 'e.g. Office Rent, House Rent',
    vendorLabel: 'Property / Landlord',
    vendorPlaceholder: 'e.g. Center Point Office',
    defaultType: 'Fixed',
    defaultRecurring: true,
    defaultStatus: 'Pending',
    colorClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    barColor: 'bg-indigo-600',
    strokeColor: '#4f46e5',
    description: 'Add, edit, or remove Office Rent, House Rent, and other property rents.',
  },
  {
    id: 'expense-tea',
    label: '3. Tea / Coffee / Extra',
    category: 'Tea/Coffee/Extra',
    icon: Coffee,
    titleLabel: 'Item / Expense',
    titlePlaceholder: 'e.g. Tea, Coffee, Snacks',
    vendorLabel: 'Shop / Paid To',
    vendorPlaceholder: 'e.g. Office Pantry',
    defaultType: 'Variable',
    defaultRecurring: false,
    defaultStatus: 'Paid',
    colorClass: 'bg-amber-50 text-amber-700 border-amber-200',
    barColor: 'bg-amber-500',
    strokeColor: '#f59e0b',
    description: 'Record daily or monthly tea, coffee, snacks, and small extra expenses.',
  },
  {
    id: 'expense-housekeeping',
    label: '4. House Keeping',
    category: 'House Keeping',
    icon: Sparkles,
    titleLabel: 'Housekeeping Item / Staff',
    titlePlaceholder: 'e.g. Office Cleaning, Supplies',
    vendorLabel: 'Person / Vendor',
    vendorPlaceholder: 'e.g. Cleaning Staff',
    defaultType: 'Fixed',
    defaultRecurring: true,
    defaultStatus: 'Pending',
    colorClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    barColor: 'bg-emerald-600',
    strokeColor: '#059669',
    description: 'Manage cleaning staff, maintenance, and housekeeping expenses.',
  },
  {
    id: 'expense-marketing',
    label: '5. AI Tool / Marketing',
    category: 'AI Tool/Marketing',
    icon: Megaphone,
    titleLabel: 'Tool / Marketing Item',
    titlePlaceholder: 'e.g. ChatGPT Plus, Meta Ads, Canva',
    vendorLabel: 'Platform / Account',
    vendorPlaceholder: 'e.g. OpenAI, Meta',
    defaultType: 'Variable',
    defaultRecurring: false,
    defaultStatus: 'Paid',
    colorClass: 'bg-purple-50 text-purple-700 border-purple-200',
    barColor: 'bg-purple-600',
    strokeColor: '#9333ea',
    description: 'Track AI tools, software subscriptions, ad spend, and marketing expenses.',
  },
  {
    id: 'expense-light',
    label: '6. Light Bill',
    category: 'Light Bill',
    icon: Zap,
    titleLabel: 'Light / Electricity Bill',
    titlePlaceholder: 'e.g. Office Light Bill, House Bill',
    vendorLabel: 'Meter / Units Note',
    vendorPlaceholder: 'e.g. Meter #2',
    defaultType: 'Variable',
    defaultRecurring: false,
    defaultStatus: 'Pending',
    colorClass: 'bg-orange-50 text-orange-700 border-orange-200',
    barColor: 'bg-orange-500',
    strokeColor: '#f97316',
    description: 'Record monthly office and home electricity / light bills.',
  },
  {
    id: 'expense-personal',
    label: '7. Personal Expenses',
    category: 'Personal Expenses',
    icon: User,
    titleLabel: 'Personal Expense',
    titlePlaceholder: 'e.g. Fuel, Shopping, Dining',
    vendorLabel: 'Paid To / Note',
    vendorPlaceholder: 'Optional detail',
    defaultType: 'Variable',
    defaultRecurring: false,
    defaultStatus: 'Paid',
    colorClass: 'bg-pink-50 text-pink-700 border-pink-200',
    barColor: 'bg-pink-600',
    strokeColor: '#ec4899',
    description: 'Add and manage manual personal expenses.',
  },
  {
    id: 'expense-all',
    label: 'All Expense (Monthly / Yearly)',
    category: null,
    icon: BarChart3,
    colorClass: 'bg-slate-900 text-white border-slate-900',
    barColor: 'bg-slate-900',
    strokeColor: '#0f172a',
    description: 'Final Review: Paid Income, Paid Expenses, Net Profit/Loss, and category percentage charts.',
  },
];

const CATEGORY_META = EXPENSE_TABS.filter((t) => t.category);

function getTodayStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function ExpenseDonutChart({ segments, total, symbol }) {
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  let cumulative = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative h-40 w-40 shrink-0">
        <svg viewBox="0 0 160 160" className="h-40 w-40 -rotate-90">
          <circle
            cx="80"
            cy="80"
            r={radius}
            fill="none"
            stroke="#e2e8f0"
            strokeWidth="20"
          />
          {total > 0 &&
            segments.map((seg) => {
              if (seg.amount <= 0) return null;
              const fraction = seg.amount / total;
              const dash = fraction * circumference;
              const offset = -cumulative * circumference;
              cumulative += fraction;
              return (
                <circle
                  key={seg.category}
                  cx="80"
                  cy="80"
                  r={radius}
                  fill="none"
                  stroke={seg.strokeColor}
                  strokeWidth="20"
                  strokeDasharray={`${dash} ${circumference}`}
                  strokeDashoffset={offset}
                />
              );
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Total Exp
          </span>
          <span className="text-sm font-extrabold text-slate-900 tabular-nums">
            {formatINR(total, symbol)}
          </span>
        </div>
      </div>

      <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {segments.map((seg) => (
          <div key={seg.category} className="flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="h-2.5 w-2.5 rounded-full shrink-0"
                style={{ backgroundColor: seg.strokeColor }}
              />
              <span className="text-slate-700 font-medium truncate">{seg.category}</span>
            </div>
            <span className="font-bold text-slate-900 tabular-nums shrink-0">
              {seg.percent}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function ExpensesPage({
  activeTab = 'expense-all',
  onSelectTab,
  settings,
  expenseCategories = [],
  onCategoriesChanged,
  onSwitchToIncome,
}) {
  const [localCategories, setLocalCategories] = useState(expenseCategories);
  useEffect(() => {
    if (expenseCategories.length > 0) setLocalCategories(expenseCategories);
  }, [expenseCategories]);

  const allCategoryMeta = useMemo(() => {
    const customMeta = (localCategories || [])
      .filter((c) => !c.is_default && !CATEGORY_META.some((d) => d.category === c.name))
      .map((c) => ({
        id: `expense-cat:${c.name}`,
        dbId: c.id,
        label: c.name,
        category: c.name,
        icon: Tag,
        titleLabel: 'Expense Title',
        titlePlaceholder: `e.g. ${c.name} expense`,
        vendorLabel: 'Vendor / Note',
        vendorPlaceholder: 'Optional detail',
        defaultType: c.default_type || 'Variable',
        defaultRecurring: Boolean(c.is_recurring),
        defaultStatus: 'Paid',
        isCustom: true,
        colorClass: 'bg-sky-50 text-sky-700 border-sky-200',
        barColor: 'bg-sky-600',
        strokeColor: c.color || '#0ea5e9',
        description: `Manage ${c.name} expenses. Add, edit, or remove entries anytime.`,
      }));
    return [...CATEGORY_META, ...customMeta];
  }, [localCategories]);

  const normalizedTab =
    activeTab === 'expense-all'
      ? 'expense-all'
      : allCategoryMeta.some((t) => t.id === activeTab)
      ? activeTab
      : 'expense-all';
  const allTabMeta = EXPENSE_TABS[EXPENSE_TABS.length - 1];
  const currentTabMeta =
    normalizedTab === 'expense-all'
      ? allTabMeta
      : allCategoryMeta.find((t) => t.id === normalizedTab) || allTabMeta;
  const isAllTab = normalizedTab === 'expense-all';

  const [months, setMonths] = useState([]);
  const [availableYears, setAvailableYears] = useState([]);
  const [periodMode, setPeriodMode] = useState('monthly');
  const [selectedYear, setSelectedYear] = useState('');
  const [selectedMonthIds, setSelectedMonthIds] = useState([]);
  const [isAllMonths, setIsAllMonths] = useState(false);
  const [multiSelectMode, setMultiSelectMode] = useState(false);

  const [expenses, setExpenses] = useState([]);
  const [summary, setSummary] = useState(null);
  const [monthlyBreakdown, setMonthlyBreakdown] = useState([]);
  const [byCategory, setByCategory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [quickTitle, setQuickTitle] = useState('');
  const [quickVendor, setQuickVendor] = useState('');
  const [quickAmount, setQuickAmount] = useState('');
  const [quickMonthId, setQuickMonthId] = useState('');
  const [quickStatus, setQuickStatus] = useState('Paid');
  const [quickSaving, setQuickSaving] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState({
    month_id: '',
    title: '',
    category: 'Salary',
    vendor: '',
    expense_type: 'Fixed',
    amount: '',
    expense_date: getTodayStr(),
    payment_mode: 'UPI',
    status: 'Paid',
    is_recurring: false,
    notes: '',
  });

  const [copySourceId, setCopySourceId] = useState('');
  const [copyTargetId, setCopyTargetId] = useState('');
  const [copying, setCopying] = useState(false);

  const [catModalOpen, setCatModalOpen] = useState(false);
  const [catForm, setCatForm] = useState({ name: '', default_type: 'Variable', is_recurring: false });
  const [catSaving, setCatSaving] = useState(false);
  const [catError, setCatError] = useState('');

  async function handleSaveCategory(e) {
    e.preventDefault();
    setCatError('');
    if (!catForm.name.trim()) {
      setCatError('Category name is required');
      return;
    }
    setCatSaving(true);
    try {
      const res = await apiRequest('/api/expenses/categories', {
        method: 'POST',
        body: JSON.stringify(catForm),
      });
      const createdName = res.category?.name || catForm.name.trim();
      setCatModalOpen(false);
      setCatForm({ name: '', default_type: 'Variable', is_recurring: false });
      setToast(`Category "${createdName}" added`);
      if (modalOpen) {
        setForm((prev) => ({ ...prev, category: createdName }));
      } else if (onSelectTab) {
        onSelectTab(`expense-cat:${createdName}`);
      }
      await loadExpensesData();
    } catch (err) {
      setCatError(err.message || 'Failed to add category');
    } finally {
      setCatSaving(false);
    }
  }

  async function handleDeleteCategory(catMeta, e) {
    if (e) e.stopPropagation();
    if (!catMeta?.dbId) return;
    if (!window.confirm(`Delete custom category "${catMeta.category}"? Existing expenses will remain in All Expense.`)) {
      return;
    }
    try {
      await apiRequest(`/api/expenses/categories/${catMeta.dbId}`, { method: 'DELETE' });
      setToast(`Category "${catMeta.category}" removed`);
      if (normalizedTab === catMeta.id && onSelectTab) {
        onSelectTab('expense-all');
      }
      await loadExpensesData();
    } catch (err) {
      setError(err.message || 'Failed to delete category');
    }
  }

  const symbol = settings?.currency_symbol || '₹';

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    setQuickTitle('');
    setQuickVendor('');
    setQuickAmount('');
    setQuickStatus(currentTabMeta.defaultStatus || 'Paid');
    setSearch('');
    setStatusFilter('all');
  }, [normalizedTab]);

  const monthQueryParam = useMemo(() => {
    if (periodMode === 'yearly') return '';
    if (isAllMonths) return 'all';
    if (selectedMonthIds.length > 0) return selectedMonthIds.join(',');
    return '';
  }, [periodMode, isAllMonths, selectedMonthIds]);

  async function loadExpensesData() {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      if (periodMode === 'yearly' && selectedYear) {
        if (selectedYear === 'all') qs.set('month_ids', 'all');
        else qs.set('year', selectedYear);
      } else if (monthQueryParam) {
        qs.set('month_ids', monthQueryParam);
      }

      const activeCategoryFilter = !isAllTab
        ? currentTabMeta.category
        : categoryFilter !== 'all'
        ? categoryFilter
        : null;

      if (activeCategoryFilter) qs.set('category', activeCategoryFilter);
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      if (search.trim()) qs.set('search', search.trim());

      const res = await apiRequest(`/api/expenses?${qs.toString()}`);
      setMonths(res.months || []);
      setAvailableYears(res.available_years || []);
      setExpenses(res.expenses || []);
      setSummary(res.summary || null);
      setMonthlyBreakdown(res.monthly_breakdown || []);
      setByCategory(res.by_category || []);
      if (Array.isArray(res.categories)) {
        setLocalCategories(res.categories);
        if (onCategoriesChanged) onCategoriesChanged(res.categories);
      }

      if (periodMode === 'monthly' && !monthQueryParam && Array.isArray(res.selected_month_ids)) {
        const initIds = res.selected_month_ids.map(Number);
        setSelectedMonthIds(initIds);
        setIsAllMonths(Boolean(res.is_all_months));
        if (!quickMonthId && initIds[0]) {
          setQuickMonthId(String(initIds[0]));
        }
      }
      if (!selectedYear && res.available_years?.length > 0) {
        setSelectedYear(String(res.available_years[0]));
      }
      if (!quickMonthId && res.months?.length > 0) {
        setQuickMonthId(String(res.selected_month_ids?.[0] || res.months[0].id));
      }
      if (res.months?.length >= 2 && !copySourceId && !copyTargetId) {
        setCopySourceId(String(res.months[0].id));
        setCopyTargetId(String(res.months[res.months.length - 1].id));
      } else if (res.months?.length === 1 && !copySourceId) {
        setCopySourceId(String(res.months[0].id));
        setCopyTargetId(String(res.months[0].id));
      }
    } catch (err) {
      setError(err.message || 'Failed to load expenses');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadExpensesData();
  }, [normalizedTab, periodMode, selectedYear, monthQueryParam, categoryFilter, statusFilter, search]);

  function handleSelectAllMonths() {
    setPeriodMode('monthly');
    setIsAllMonths(true);
    setSelectedMonthIds(months.map((m) => Number(m.id)));
  }

  function handleMonthClick(idNum) {
    setPeriodMode('monthly');
    if (multiSelectMode) {
      setIsAllMonths(false);
      setSelectedMonthIds((prev) => {
        const exists = prev.includes(idNum);
        const next = exists ? prev.filter((x) => x !== idNum) : [...prev, idNum];
        if (next.length === 0) return [idNum];
        if (next.length === months.length) setIsAllMonths(true);
        return next;
      });
    } else {
      setIsAllMonths(false);
      setSelectedMonthIds([idNum]);
      setQuickMonthId(String(idNum));
    }
  }

  async function handleQuickAdd(e) {
    e.preventDefault();
    if (isAllTab) return;
    setError('');
    const targetMonth = quickMonthId || selectedMonthIds[0] || months[0]?.id;
    if (!quickTitle.trim()) {
      setError(`Please enter ${currentTabMeta.titleLabel}`);
      return;
    }
    if (!Number(quickAmount) || Number(quickAmount) <= 0) {
      setError('Please enter a valid amount greater than 0');
      return;
    }
    if (!targetMonth) {
      setError('Please select a month');
      return;
    }

    setQuickSaving(true);
    try {
      await apiRequest('/api/expenses', {
        method: 'POST',
        body: JSON.stringify({
          month_id: Number(targetMonth),
          title: quickTitle.trim(),
          vendor: quickVendor.trim(),
          category: currentTabMeta.category,
          expense_type: currentTabMeta.defaultType,
          amount: Number(quickAmount),
          expense_date: getTodayStr(),
          payment_mode: 'UPI',
          status: quickStatus,
          is_recurring: currentTabMeta.defaultRecurring,
        }),
      });
      setQuickTitle('');
      setQuickVendor('');
      setQuickAmount('');
      setToast(`${currentTabMeta.category} added`);
      await loadExpensesData();
    } catch (err) {
      setError(err.message || 'Failed to add expense');
    } finally {
      setQuickSaving(false);
    }
  }

  function openAddModal() {
    const defaultMonthId =
      quickMonthId || selectedMonthIds[0] || (months.length > 0 ? Number(months[0].id) : '');
    const catMeta = !isAllTab ? currentTabMeta : CATEGORY_META[0];
    setEditingExpense(null);
    setFormError('');
    setForm({
      month_id: String(defaultMonthId),
      title: '',
      category: catMeta.category,
      vendor: '',
      expense_type: catMeta.defaultType || 'Variable',
      amount: '',
      expense_date: getTodayStr(),
      payment_mode: 'UPI',
      status: catMeta.defaultStatus || 'Paid',
      is_recurring: Boolean(catMeta.defaultRecurring),
      notes: '',
    });
    setModalOpen(true);
  }

  function openEditModal(exp) {
    setEditingExpense(exp);
    setFormError('');
    setForm({
      month_id: String(exp.month_id),
      title: exp.title || '',
      category: exp.category || CATEGORY_META[0].category,
      vendor: exp.vendor || '',
      expense_type: exp.expense_type || 'Variable',
      amount: String(exp.amount ?? ''),
      expense_date: exp.expense_date || getTodayStr(),
      payment_mode: exp.payment_mode || 'UPI',
      status: exp.status || 'Paid',
      is_recurring: Boolean(exp.is_recurring),
      notes: exp.notes || '',
    });
    setModalOpen(true);
  }

  async function handleSaveExpense(e) {
    e.preventDefault();
    setFormError('');
    if (!form.title.trim()) {
      setFormError('Title / Name is required');
      return;
    }
    if (!form.month_id) {
      setFormError('Please select a billing month');
      return;
    }
    if (!Number(form.amount) || Number(form.amount) <= 0) {
      setFormError('Amount must be greater than 0');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...form,
        month_id: Number(form.month_id),
        amount: Number(form.amount),
      };
      if (editingExpense) {
        await apiRequest(`/api/expenses/${editingExpense.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setToast('Updated & recalculated');
      } else {
        await apiRequest('/api/expenses', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setToast('Saved & recalculated');
      }
      setModalOpen(false);
      await loadExpensesData();
    } catch (err) {
      setFormError(err.message || 'Failed to save expense');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleStatus(exp) {
    try {
      await apiRequest(`/api/expenses/${exp.id}/toggle-status`, { method: 'PATCH' });
      setToast(`Marked "${exp.title}" as ${exp.status === 'Paid' ? 'Pending' : 'Paid'}`);
      await loadExpensesData();
    } catch (err) {
      setError(err.message || 'Failed to update status');
    }
  }

  async function handleDeleteExpense(exp) {
    if (!window.confirm(`Remove "${exp.title}" (${formatINR(exp.amount, symbol)})?`)) {
      return;
    }
    try {
      await apiRequest(`/api/expenses/${exp.id}`, { method: 'DELETE' });
      setToast('Removed & recalculated');
      await loadExpensesData();
    } catch (err) {
      setError(err.message || 'Failed to remove expense');
    }
  }

  async function handleCopyRecurring() {
    if (!copySourceId || !copyTargetId || copySourceId === copyTargetId) {
      setError('Select two different months to copy recurring expenses');
      return;
    }
    setCopying(true);
    setError('');
    try {
      const res = await apiRequest('/api/expenses/copy-recurring', {
        method: 'POST',
        body: JSON.stringify({
          source_month_id: Number(copySourceId),
          target_month_id: Number(copyTargetId),
        }),
      });
      setToast(res.message || 'Recurring expenses copied');
      await loadExpensesData();
    } catch (err) {
      setError(err.message || 'Failed to copy recurring expenses');
    } finally {
      setCopying(false);
    }
  }

  const s = summary || {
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
  };

  const categoryStatsMap = useMemo(() => {
    const map = new Map();
    for (const c of byCategory) {
      map.set(c.category, c);
    }
    return map;
  }, [byCategory]);

  const currentCategoryTotal = useMemo(
    () => expenses.reduce((sum, item) => sum + Number(item.amount || 0), 0),
    [expenses]
  );

  const currentCategoryPaid = useMemo(
    () =>
      expenses
        .filter((item) => item.status === 'Paid')
        .reduce((sum, item) => sum + Number(item.amount || 0), 0),
    [expenses]
  );

  const currentCategoryPending = Math.max(0, currentCategoryTotal - currentCategoryPaid);

  const selectedLabelText = useMemo(() => {
    if (periodMode === 'yearly') {
      return selectedYear === 'all' ? 'All Years (Yearly View)' : `Year ${selectedYear} (Yearly View)`;
    }
    if (isAllMonths || (months.length > 0 && selectedMonthIds.length === months.length)) {
      return `All Months (${months.length})`;
    }
    const labels = months
      .filter((m) => selectedMonthIds.includes(Number(m.id)))
      .map((m) => m.label);
    if (labels.length === 0) return 'No Month Selected';
    if (labels.length <= 2) return labels.join(' + ');
    return `${labels.length} Months (${labels[0]} + ${labels.length - 1} more)`;
  }, [periodMode, selectedYear, isAllMonths, months, selectedMonthIds]);

  // All Expense uses Paid Expenses for live realized Profit/Loss, and also shows Total Entered
  const realizedProfit = s.net_cash_flow; // paid_income - paid_expenses
  const isRealizedProfit = realizedProfit >= 0;
  const realizedMarginPercent =
    s.paid_income > 0 ? Math.round((realizedProfit / s.paid_income) * 1000) / 10 : 0;
  const paidExpenseRatioPercent =
    s.paid_income > 0 ? Math.round((s.paid_expenses / s.paid_income) * 1000) / 10 : 0;

  const donutSegments = useMemo(
    () =>
      allCategoryMeta.map((cat) => {
        const stat = categoryStatsMap.get(cat.category);
        return {
          category: cat.category,
          amount: Number(stat?.total_amount || 0),
          percent: Number(stat?.share_percent || 0),
          strokeColor: cat.strokeColor,
        };
      }),
    [allCategoryMeta, categoryStatsMap]
  );

  const maxMonthlyBarValue = useMemo(() => {
    let maxVal = 0;
    for (const m of monthlyBreakdown) {
      maxVal = Math.max(maxVal, Number(m.paid_income || 0), Number(m.total_expenses || 0));
    }
    return maxVal || 1;
  }, [monthlyBreakdown]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{currentTabMeta.label}</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {currentTabMeta.description} • <strong className="text-slate-800">{selectedLabelText}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadExpensesData}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-medium shadow-sm"
            title="Recalculate"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setCatError('');
              setCatModalOpen(true);
            }}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-semibold shadow-sm"
          >
            <FolderPlus className="h-4 w-4 text-slate-700" />
            Add Category
          </button>

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold shadow-sm"
          >
            <Plus className="h-4 w-4" />
            Add {isAllTab ? 'Expense' : currentTabMeta.category}
          </button>

          <button
            type="button"
            onClick={onSwitchToIncome}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-semibold shadow-sm"
          >
            <ArrowLeftRight className="h-4 w-4 text-blue-600" />
            Switch to Income
          </button>
        </div>
      </div>

      {toast && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium flex items-center justify-between">
          <span>{toast}</span>
          <button type="button" onClick={() => setToast('')} className="text-emerald-600 hover:text-emerald-900">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm font-medium flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="text-red-500 hover:text-red-800">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Period Selector: Monthly (Single / Multi-Select) vs Yearly */}
      <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-sm space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Calendar className="h-3.5 w-3.5 text-slate-500" />
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
              <button
                type="button"
                onClick={() => setPeriodMode('monthly')}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                  periodMode === 'monthly' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setPeriodMode('yearly')}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                  periodMode === 'yearly' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Yearly
              </button>
            </div>
          </div>

          {periodMode === 'monthly' && (
            <button
              type="button"
              onClick={() => setMultiSelectMode((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                multiSelectMode
                  ? 'bg-blue-50 text-blue-700 border-blue-300'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {multiSelectMode ? <CheckSquare className="h-3.5 w-3.5" /> : <Square className="h-3.5 w-3.5" />}
              Multi-Select {multiSelectMode ? 'ON' : 'OFF'}
            </button>
          )}
        </div>

        {periodMode === 'monthly' ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSelectAllMonths}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors border ${
                isAllMonths
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              All Months
            </button>
            {months.map((mo) => {
              const idNum = Number(mo.id);
              const selected = isAllMonths || selectedMonthIds.includes(idNum);
              return (
                <button
                  key={mo.id}
                  type="button"
                  onClick={() => handleMonthClick(idNum)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors border ${
                    selected && !isAllMonths
                      ? 'bg-blue-600 text-white border-blue-600'
                      : selected && isAllMonths
                      ? 'bg-slate-100 text-slate-800 border-slate-300'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {multiSelectMode && <span className="text-[10px] opacity-90">{selected ? '✓' : '+'}</span>}
                  {mo.label}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedYear('all')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors border ${
                selectedYear === 'all'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              All Years
            </button>
            {availableYears.map((yr) => (
              <button
                key={yr}
                type="button"
                onClick={() => setSelectedYear(String(yr))}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors border ${
                  String(selectedYear) === String(yr)
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {yr}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* CLEAN CATEGORY-ONLY VIEW FOR TABS 1-6 */}
      {!isAllTab && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Total {currentTabMeta.category}
              </span>
              <div className="text-2xl font-extrabold text-slate-900 tabular-nums mt-2">
                {loading && !summary ? '...' : formatINR(currentCategoryTotal, symbol)}
              </div>
              <div className="text-xs text-slate-500 mt-1">{expenses.length} entries</div>
            </div>

            <div className="bg-white rounded-xl border border-emerald-200 p-5 shadow-sm">
              <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                Paid (Added to Expense)
              </span>
              <div className="text-2xl font-extrabold text-emerald-700 tabular-nums mt-2">
                {loading && !summary ? '...' : formatINR(currentCategoryPaid, symbol)}
              </div>
              <div className="text-xs text-slate-500 mt-1">Synced with All Expense</div>
            </div>

            <div className="bg-white rounded-xl border border-orange-200 p-5 shadow-sm">
              <span className="text-xs font-semibold uppercase tracking-wider text-orange-700">
                Pending to Pay
              </span>
              <div className="text-2xl font-extrabold text-orange-600 tabular-nums mt-2">
                {loading && !summary ? '...' : formatINR(currentCategoryPending, symbol)}
              </div>
              <div className="text-xs text-slate-500 mt-1">Click Paid on row when paid</div>
            </div>
          </div>

          <form
            onSubmit={handleQuickAdd}
            className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-semibold text-slate-900">
                Add {currentTabMeta.category}
              </div>
              {currentTabMeta.id === 'expense-rents' && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setQuickTitle('Office Rent')}
                    className="px-2.5 py-1 rounded-md bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold"
                  >
                    + Office Rent
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickTitle('House Rent')}
                    className="px-2.5 py-1 rounded-md bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold"
                  >
                    + House Rent
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
              <div className="lg:col-span-2">
                <input
                  type="text"
                  placeholder={`${currentTabMeta.titleLabel} (${currentTabMeta.titlePlaceholder})`}
                  value={quickTitle}
                  onChange={(e) => setQuickTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>
              <div>
                <input
                  type="text"
                  placeholder={currentTabMeta.vendorPlaceholder}
                  value={quickVendor}
                  onChange={(e) => setQuickVendor(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>
              <div>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  placeholder={`Amount (${symbol})`}
                  value={quickAmount}
                  onChange={(e) => setQuickAmount(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>
              <div>
                <select
                  value={quickMonthId}
                  onChange={(e) => setQuickMonthId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {months.map((m) => (
                    <option key={m.id} value={String(m.id)}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex gap-2">
                <select
                  value={quickStatus}
                  onChange={(e) => setQuickStatus(e.target.value)}
                  className="px-2.5 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
                >
                  <option value="Paid">Paid</option>
                  <option value="Pending">Pending</option>
                </select>
                <button
                  type="submit"
                  disabled={quickSaving}
                  className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-semibold"
                >
                  <Plus className="h-4 w-4" />
                  {quickSaving ? '...' : 'Add'}
                </button>
              </div>
            </div>
          </form>
        </>
      )}

      {/* FINAL REVIEW & PERCENTAGE GRAPHS FOR TAB 7 (ALL EXPENSE) */}
      {isAllTab && (
        <>
          {/* 3-Step Clear-Cut Flow */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white rounded-xl border border-emerald-200 p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                  1. Payment Received (Paid Income)
                </span>
                <div className="p-2 rounded-lg bg-emerald-50 text-emerald-600">
                  <TrendingUp className="h-4 w-4" />
                </div>
              </div>
              <div className="text-2xl font-extrabold text-emerald-700 tabular-nums mt-2.5">
                {loading && !summary ? '...' : formatINR(s.paid_income, symbol)}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Paid Invoices: <strong className="text-slate-800">{s.paid_invoices_count}/{s.total_invoices_count}</strong> • Unpaid: {formatINR(s.pending_income, symbol)}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-red-200 p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-red-700">
                  2. Paid Expenses
                </span>
                <div className="p-2 rounded-lg bg-red-50 text-red-600">
                  <TrendingDown className="h-4 w-4" />
                </div>
              </div>
              <div className="text-2xl font-extrabold text-red-600 tabular-nums mt-2.5">
                {loading && !summary ? '...' : formatINR(s.paid_expenses, symbol)}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Total Entered: <strong className="text-slate-800">{formatINR(s.total_expenses, symbol)}</strong> • Pending: {formatINR(s.pending_expenses, symbol)}
              </div>
            </div>

            <div
              className={`bg-white rounded-xl border p-5 shadow-sm ${
                isRealizedProfit ? 'border-blue-200' : 'border-red-300 bg-red-50/30'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                  3. Final Output ({isRealizedProfit ? 'Profit' : 'Loss'})
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                    isRealizedProfit ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
                  }`}
                >
                  {isRealizedProfit ? 'Profit' : 'Loss'} ({realizedMarginPercent}%)
                </span>
              </div>
              <div
                className={`text-2xl font-extrabold tabular-nums mt-2.5 ${
                  isRealizedProfit ? 'text-blue-700' : 'text-red-600'
                }`}
              >
                {loading && !summary ? '...' : formatINR(realizedProfit, symbol)}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                After Pending Bills: <strong className="text-slate-800">{formatINR(s.net_profit, symbol)}</strong>
              </div>
            </div>
          </div>

          {/* Percentage Graphs Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Graph 1: Donut Chart of 6 Expense Categories */}
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-semibold text-slate-900 text-sm">
                    Category Share Graph (%)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Percentage share of each category in total expenses
                  </p>
                </div>
                <span className="text-xs font-bold text-slate-800 tabular-nums">
                  100% = {formatINR(s.total_expenses, symbol)}
                </span>
              </div>
              <ExpenseDonutChart segments={donutSegments} total={s.total_expenses} symbol={symbol} />
            </div>

            {/* Graph 2: Income vs Expense & Profit/Loss Ratio + Monthly Bar Graph */}
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-semibold text-slate-900 text-sm">
                    Income vs Expense & Profit % Graph
                  </h2>
                  <p className="text-xs text-slate-500">
                    Percentage of Paid Income spent on expenses vs retained as profit
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-xs font-semibold">
                  <span className="text-red-600">Paid Expenses: {paidExpenseRatioPercent}%</span>
                  <span className={isRealizedProfit ? 'text-emerald-700' : 'text-red-700'}>
                    {isRealizedProfit ? 'Profit' : 'Loss'}: {realizedMarginPercent}%
                  </span>
                </div>
                <div className="w-full h-4 bg-slate-100 rounded-full overflow-hidden flex">
                  <div
                    className="h-full bg-red-500 transition-all"
                    style={{ width: `${Math.min(100, Math.max(0, paidExpenseRatioPercent))}%` }}
                  />
                  {isRealizedProfit && realizedMarginPercent > 0 && (
                    <div
                      className="h-full bg-emerald-500 transition-all"
                      style={{
                        width: `${Math.min(
                          100 - Math.min(100, paidExpenseRatioPercent),
                          realizedMarginPercent
                        )}%`,
                      }}
                    />
                  )}
                </div>
              </div>

              {/* Monthly Income vs Expense Bars */}
              <div className="space-y-2.5 pt-2">
                {monthlyBreakdown.map((m) => {
                  const incPct = Math.round((Number(m.paid_income || 0) / maxMonthlyBarValue) * 100);
                  const expPct = Math.round((Number(m.paid_expenses || 0) / maxMonthlyBarValue) * 100);
                  return (
                    <div key={m.month_id} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-semibold text-slate-800">{m.label}</span>
                        <span className="text-slate-500 tabular-nums">
                          Inc: {formatINR(m.paid_income, symbol)} • Exp: {formatINR(m.paid_expenses, symbol)}
                        </span>
                      </div>
                      <div className="space-y-1">
                        <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${incPct}%` }} />
                        </div>
                        <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div className="h-full bg-red-500 rounded-full" style={{ width: `${expPct}%` }} />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* All 6 Categories Clickable Breakdown + Recurring Copy */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
                <h2 className="font-semibold text-slate-900 text-sm">
                  All Expense Categories ({allCategoryMeta.length})
                </h2>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setCatError('');
                      setCatModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-800"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    New Category
                  </button>
                  <span className="text-xs font-bold text-slate-900 tabular-nums">
                    Total: {formatINR(s.total_expenses, symbol)}
                  </span>
                </div>
              </div>
              <div className="p-4 sm:p-5 space-y-3">
                {allCategoryMeta.map((cat) => {
                  const Icon = cat.icon;
                  const stat = categoryStatsMap.get(cat.category);
                  const totalAmt = Number(stat?.total_amount || 0);
                  const paidAmt = Number(stat?.paid_amount || 0);
                  const count = Number(stat?.count || 0);
                  const share = Number(stat?.share_percent || 0);
                  return (
                    <div
                      key={cat.id}
                      onClick={() => onSelectTab && onSelectTab(cat.id)}
                      className="p-3 rounded-xl border border-slate-200 hover:border-slate-400 bg-slate-50/50 cursor-pointer transition-colors space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className={`p-2 rounded-lg border ${cat.colorClass}`}>
                            <Icon className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 text-sm truncate">
                              {cat.label}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {count} entries • Paid: {formatINR(paidAmt, symbol)} • {share}%
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-bold text-slate-900 text-sm tabular-nums">
                            {formatINR(totalAmt, symbol)}
                          </span>
                          {cat.isCustom && (
                            <button
                              type="button"
                              onClick={(e) => handleDeleteCategory(cat, e)}
                              className="p-1 rounded text-red-500 hover:bg-red-50"
                              title="Delete custom category"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                        </div>
                      </div>
                      <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${cat.barColor}`}
                          style={{ width: `${Math.min(100, share)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <h2 className="font-semibold text-slate-900 text-sm">Final Balance Sheet</h2>
                <div className="space-y-2 text-xs">
                  <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 flex justify-between">
                    <span className="font-semibold text-emerald-800">+ Paid Income</span>
                    <span className="font-bold text-emerald-700 tabular-nums">
                      {formatINR(s.paid_income, symbol)}
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-red-50 border border-red-200 flex justify-between">
                    <span className="font-semibold text-red-800">− Paid Expenses</span>
                    <span className="font-bold text-red-700 tabular-nums">
                      {formatINR(s.paid_expenses, symbol)}
                    </span>
                  </div>
                  <div
                    className={`p-3 rounded-lg border flex justify-between ${
                      isRealizedProfit
                        ? 'bg-blue-50 border-blue-200 text-blue-900'
                        : 'bg-red-100 border-red-300 text-red-900'
                    }`}
                  >
                    <span className="font-bold">= Final {isRealizedProfit ? 'Profit' : 'Loss'}</span>
                    <span className="font-extrabold tabular-nums">
                      {formatINR(realizedProfit, symbol)}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex justify-between text-slate-600">
                    <span>Pending Expenses Left</span>
                    <strong className="tabular-nums">{formatINR(s.pending_expenses, symbol)}</strong>
                  </div>
                </div>
              </div>

              {months.length >= 2 && (
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <Repeat className="h-3.5 w-3.5 text-orange-600" />
                    <span>Carry Forward Salary / Rents</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={copySourceId}
                      onChange={(e) => setCopySourceId(e.target.value)}
                      className="px-2 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      {months.map((m) => (
                        <option key={m.id} value={String(m.id)}>
                          From: {m.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={copyTargetId}
                      onChange={(e) => setCopyTargetId(e.target.value)}
                      className="px-2 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      {months.map((m) => (
                        <option key={m.id} value={String(m.id)}>
                          To: {m.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    disabled={copying}
                    onClick={handleCopyRecurring}
                    className="w-full px-3 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white text-xs font-semibold"
                  >
                    {copying ? 'Copying...' : 'Copy Recurring Expenses'}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Month-by-Month P&L Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <h2 className="font-semibold text-slate-900 text-sm">
                {periodMode === 'yearly' ? 'Yearly Month-by-Month P&L' : 'Monthly Connected P&L Table'}
              </h2>
              <span className="text-xs font-semibold text-slate-600">
                {monthlyBreakdown.length} month(s)
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="text-left px-4 py-3 font-semibold">Month</th>
                    <th className="text-right px-4 py-3 font-semibold">Paid Income</th>
                    <th className="text-right px-4 py-3 font-semibold">Paid Expenses</th>
                    <th className="text-right px-4 py-3 font-semibold">Pending Exp</th>
                    <th className="text-right px-4 py-3 font-semibold">Profit / Loss</th>
                    <th className="text-right px-4 py-3 font-semibold">Margin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {monthlyBreakdown.map((row) => {
                    const mMargin =
                      row.paid_income > 0
                        ? Math.round((row.net_cash_flow / row.paid_income) * 1000) / 10
                        : 0;
                    return (
                      <tr key={row.month_id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-semibold text-slate-900">
                          {row.label}
                          <div className="text-[11px] font-normal text-slate-400">
                            {row.paid_invoices_count}/{row.total_invoices_count} paid inv • {row.expenses_count} exp
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-emerald-700 tabular-nums">
                          {formatINR(row.paid_income, symbol)}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-red-600 tabular-nums">
                          {formatINR(row.paid_expenses, symbol)}
                        </td>
                        <td className="px-4 py-3 text-right text-orange-600 tabular-nums">
                          {formatINR(row.pending_expenses, symbol)}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-bold tabular-nums ${
                            row.net_cash_flow >= 0 ? 'text-blue-700' : 'text-red-600'
                          }`}
                        >
                          {formatINR(row.net_cash_flow, symbol)}
                        </td>
                        <td className="px-4 py-3 text-right text-xs font-semibold text-slate-600 tabular-nums">
                          {mMargin}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                {monthlyBreakdown.length > 0 && (
                  <tfoot className="bg-slate-900 text-white text-xs font-semibold">
                    <tr>
                      <td className="px-4 py-3">
                        Final Total ({monthlyBreakdown.length} {monthlyBreakdown.length === 1 ? 'Month' : 'Months'})
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-emerald-300">
                        {formatINR(s.paid_income, symbol)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-red-300">
                        {formatINR(s.paid_expenses, symbol)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-orange-300">
                        {formatINR(s.pending_expenses, symbol)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {formatINR(realizedProfit, symbol)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">{realizedMarginPercent}%</td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </>
      )}

      {/* Expense Register (Clean category-only list on Tabs 1-6, full register on Tab 7) */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-4 sm:px-5 py-4 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="font-semibold text-slate-900 text-sm">
              {isAllTab ? `All Expenses (${expenses.length})` : `${currentTabMeta.category} List (${expenses.length})`}
            </h2>
            <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-800 text-xs font-bold tabular-nums">
              Total: {formatINR(currentCategoryTotal, symbol)}
            </span>
          </div>

          <div className={`grid grid-cols-1 sm:grid-cols-2 ${isAllTab ? 'lg:grid-cols-3' : ''} gap-2`}>
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search name, note..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
              />
            </div>
            {isAllTab && (
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-slate-900"
              >
                <option value="all">All Categories</option>
                {allCategoryMeta.map((c) => (
                  <option key={c.category} value={c.category}>
                    {c.category}
                  </option>
                ))}
              </select>
            )}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-slate-900"
            >
              <option value="all">All Status</option>
              <option value="Paid">Paid</option>
              <option value="Pending">Pending</option>
            </select>
          </div>
        </div>

        {expenses.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <div className="w-11 h-11 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
              <Wallet className="h-5 w-5" />
            </div>
            <div className="text-sm font-semibold text-slate-900">
              No {isAllTab ? 'expenses' : currentTabMeta.category} entries yet
            </div>
            <p className="text-xs text-slate-500">
              {isAllTab
                ? 'Open any category from the left sidebar to add expenses.'
                : 'Use the Quick Add bar above to add entries.'}
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-slate-100">
              {expenses.map((exp) => (
                <div key={exp.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 text-sm truncate">{exp.title}</div>
                      <div className="text-xs text-slate-500">
                        {isAllTab ? `${exp.category} • ` : ''}
                        {exp.month_label}
                      </div>
                      {exp.vendor && <div className="text-xs text-slate-400">{exp.vendor}</div>}
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-bold text-slate-900 text-sm tabular-nums">
                        {formatINR(exp.amount, symbol)}
                      </div>
                      <div className="text-[11px] text-slate-400">{formatDate(exp.expense_date)}</div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          exp.status === 'Paid'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-orange-50 text-orange-700'
                        }`}
                      >
                        {exp.status}
                      </span>
                      {exp.is_recurring && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] bg-purple-50 text-purple-700">
                          Auto Monthly
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(exp)}
                        className={`inline-flex items-center gap-1 px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                          exp.status === 'Paid'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                            : 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm'
                        }`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {exp.status === 'Paid' ? 'Paid ✓' : 'Mark Paid'}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(exp)}
                        className="p-1.5 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50"
                        title="Edit"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteExpense(exp)}
                        className="p-1.5 rounded-md border border-red-200 text-red-600 hover:bg-red-50"
                        title="Remove"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="text-left px-4 py-3 font-semibold">
                      {isAllTab ? 'Title / Item' : currentTabMeta.titleLabel}
                    </th>
                    <th className="text-left px-4 py-3 font-semibold">Month</th>
                    {isAllTab && <th className="text-left px-4 py-3 font-semibold">Category</th>}
                    <th className="text-left px-4 py-3 font-semibold">Date & Mode</th>
                    <th className="text-right px-4 py-3 font-semibold">Amount</th>
                    <th className="text-center px-4 py-3 font-semibold">Status</th>
                    <th className="text-right px-4 py-3 font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {expenses.map((exp) => (
                    <tr key={exp.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                          <span>{exp.title}</span>
                          {exp.is_recurring && (
                            <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 text-[10px] font-semibold">
                              Auto Monthly
                            </span>
                          )}
                        </div>
                        {exp.vendor && <div className="text-xs text-slate-500">{exp.vendor}</div>}
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-slate-700">
                        {exp.month_label}
                      </td>
                      {isAllTab && (
                        <td className="px-4 py-3 text-xs font-medium text-slate-800">
                          {exp.category}
                        </td>
                      )}
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <div>{formatDate(exp.expense_date)}</div>
                        <div className="text-[11px] text-slate-400">{exp.payment_mode}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-slate-900 tabular-nums">
                        {formatINR(exp.amount, symbol)}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(exp)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors ${
                            exp.status === 'Paid'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                              : 'bg-orange-50 text-orange-700 border-orange-200 hover:bg-orange-100'
                          }`}
                        >
                          {exp.status === 'Paid' ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : (
                            <Clock className="h-3 w-3" />
                          )}
                          {exp.status}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(exp)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                              exp.status === 'Paid'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                                : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm'
                            }`}
                            title={exp.status === 'Paid' ? 'Click to mark Pending' : 'Click to mark Paid'}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {exp.status === 'Paid' ? 'Paid' : 'Mark Paid'}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(exp)}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                            title="Edit"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteExpense(exp)}
                            className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                            title="Remove"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-slate-50 border-t border-slate-200 text-xs font-bold text-slate-900">
                  <tr>
                    <td colSpan={isAllTab ? 4 : 3} className="px-4 py-3">
                      {isAllTab ? 'Total Filtered Expenses' : `Total ${currentTabMeta.category}`}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatINR(currentCategoryTotal, symbol)}
                    </td>
                    <td colSpan={2} />
                  </tr>
                </tfoot>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Add / Edit Expense Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white">
              <div>
                <h3 className="font-bold text-slate-900">
                  {editingExpense ? 'Edit Expense' : 'Add Expense'}
                </h3>
                <p className="text-xs text-slate-500">Saved to selected month & recalculated live</p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveExpense} className="p-5 space-y-4">
              {formError && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Billing Month *
                  </label>
                  <select
                    value={form.month_id}
                    onChange={(e) => setForm({ ...form, month_id: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    required
                  >
                    <option value="">Select month...</option>
                    {months.map((m) => (
                      <option key={m.id} value={String(m.id)}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Amount ({symbol}) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    placeholder="e.g. 15000"
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-slate-700">Category *</label>
                    <button
                      type="button"
                      onClick={() => {
                        setCatError('');
                        setCatModalOpen(true);
                      }}
                      className="text-[11px] font-semibold text-blue-600 hover:text-blue-800"
                    >
                      + New Category
                    </button>
                  </div>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {allCategoryMeta.map((c) => (
                      <option key={c.category} value={c.category}>
                        {c.category}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Name / Title *
                  </label>
                  <input
                    type="text"
                    placeholder="Employee name, Rent, Bill..."
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Vendor / Role / Note
                  </label>
                  <input
                    type="text"
                    placeholder="Optional detail"
                    value={form.vendor}
                    onChange={(e) => setForm({ ...form, vendor: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Type</label>
                  <select
                    value={form.expense_type}
                    onChange={(e) => setForm({ ...form, expense_type: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Fixed">Fixed</option>
                    <option value="Variable">Variable</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Date</label>
                  <input
                    type="date"
                    value={form.expense_date}
                    onChange={(e) => setForm({ ...form, expense_date: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Paid">Paid</option>
                    <option value="Pending">Pending</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Mode</label>
                  <select
                    value={form.payment_mode}
                    onChange={(e) => setForm({ ...form, payment_mode: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="UPI">UPI</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Card">Card</option>
                    <option value="Cash">Cash</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={form.is_recurring}
                  onChange={(e) => setForm({ ...form, is_recurring: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300 text-slate-900"
                />
                <span className="text-xs font-semibold text-slate-700">
                  Auto Monthly (Automatically continues into new months unless modified)
                </span>
              </label>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
                <input
                  type="text"
                  placeholder="Optional notes..."
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold"
                >
                  {saving ? 'Saving...' : editingExpense ? 'Update' : 'Save Expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Custom Category Modal */}
      {catModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-900">Add Custom Category</h3>
                <p className="text-xs text-slate-500">
                  Creates a new category tab in the left sidebar and All Expense analytics
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCatModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCategory} className="p-5 space-y-4">
              {catError && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                  {catError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Category Name *
                </label>
                <input
                  type="text"
                  placeholder="e.g. Travel, Internet & WiFi, Equipment"
                  value={catForm.name}
                  onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Default Type</label>
                <select
                  value={catForm.default_type}
                  onChange={(e) => setCatForm({ ...catForm, default_type: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="Variable">Variable</option>
                  <option value="Fixed">Fixed</option>
                </select>
              </div>

              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={catForm.is_recurring}
                  onChange={(e) => setCatForm({ ...catForm, is_recurring: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300 text-slate-900"
                />
                <span className="text-xs font-semibold text-slate-700">
                  Auto Monthly Recurring (carries forward to new months)
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCatModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={catSaving}
                  className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold"
                >
                  {catSaving ? 'Adding...' : 'Create Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
