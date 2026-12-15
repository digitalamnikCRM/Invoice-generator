import React, { useState } from 'react';
import {
  LayoutDashboard,
  FileText,
  Users,
  Bell,
  BarChart3,
  Settings,
  LogOut,
  Menu,
  X,
  Wallet,
  ArrowLeftRight,
  Home,
  Coffee,
  Sparkles,
  Megaphone,
  Zap,
  Tag,
  User,
} from 'lucide-react';

const INCOME_NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'invoices', label: 'Monthly Invoices', icon: FileText },
  { id: 'clients', label: 'Clients', icon: Users },
  { id: 'reminders', label: 'Reminders', icon: Bell },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const EXPENSE_DEFAULT_NAV_ITEMS = [
  { id: 'expense-salary', label: '1. Salary', icon: Users },
  { id: 'expense-rents', label: '2. Rents', icon: Home },
  { id: 'expense-tea', label: '3. Tea / Coffee / Extra', icon: Coffee },
  { id: 'expense-housekeeping', label: '4. House Keeping', icon: Sparkles },
  { id: 'expense-marketing', label: '5. AI Tool / Marketing', icon: Megaphone },
  { id: 'expense-light', label: '6. Light Bill', icon: Zap },
  { id: 'expense-personal', label: '7. Personal Expenses', icon: User },
];

export default function Layout({
  workspaceMode = 'income',
  onSwitchWorkspace,
  activePage,
  onNavigate,
  user,
  settings,
  reminderCount = 0,
  expenseCategories = [],
  onLogout,
  children,
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const customExpenseItems = expenseCategories
    .filter((c) => !c.is_default)
    .map((c, idx) => ({
      id: `expense-cat:${c.name}`,
      label: `${8 + idx}. ${c.name}`,
      icon: Tag,
    }));

  const finalIndex = 8 + customExpenseItems.length;
  const navItems =
    workspaceMode === 'expenses'
      ? [
          ...EXPENSE_DEFAULT_NAV_ITEMS,
          ...customExpenseItems,
          { id: 'expense-all', label: `${finalIndex}. All Expense (Final)`, icon: BarChart3 },
        ]
      : INCOME_NAV_ITEMS;

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
        <div className="flex items-center gap-3 min-w-0">
          {settings?.logo_url ? (
            <img
              src={settings.logo_url}
              alt={settings.business_name || 'Digital Amnik'}
              className="h-9 w-9 rounded-lg object-contain border border-slate-200 bg-white p-0.5 shrink-0"
            />
          ) : (
            <div className="h-9 w-9 rounded-lg bg-slate-900 text-white flex items-center justify-center font-bold text-sm shrink-0">
              DA
            </div>
          )}
          <div className="min-w-0">
            <div className="font-bold text-slate-900 text-sm truncate">
              {settings?.business_name || 'Digital Amnik'}
            </div>
            <div className="text-[11px] font-medium text-blue-600 truncate">
              {workspaceMode === 'expenses' ? 'Expense Manager' : 'Invoice Manager'}
            </div>
          </div>
        </div>
        <button
          type="button"
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
          onClick={() => setMobileOpen(false)}
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Mode Switcher: Income vs Expenses */}
      <div className="px-3 pt-3 pb-2 border-b border-slate-100">
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100">
          <button
            type="button"
            onClick={() => {
              onSwitchWorkspace('income');
              setMobileOpen(false);
            }}
            className={`py-2 px-2.5 rounded-lg text-xs font-semibold transition-all ${
              workspaceMode === 'income'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Income
          </button>
          <button
            type="button"
            onClick={() => {
              onSwitchWorkspace('expenses');
              setMobileOpen(false);
            }}
            className={`py-2 px-2.5 rounded-lg text-xs font-semibold transition-all ${
              workspaceMode === 'expenses'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Expenses
          </button>
        </div>
      </div>

      <nav className="flex-1 px-3 py-3 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onNavigate(item.id);
                setMobileOpen(false);
              }}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                active
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon className={`h-4 w-4 ${active ? 'text-white' : 'text-slate-500'}`} />
                {item.label}
              </span>
              {item.id === 'reminders' && reminderCount > 0 && (
                <span
                  className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                    active ? 'bg-red-500 text-white' : 'bg-red-100 text-red-700'
                  }`}
                >
                  {reminderCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-100 bg-slate-50/70">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 truncate">{user?.name || 'Admin'}</div>
            <div className="text-[11px] text-slate-500 truncate">{user?.email || ''}</div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            title="Sign out"
            className="p-2 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 overflow-x-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/50" onClick={() => setMobileOpen(false)} />
          <div className="relative w-72 max-w-[82vw] h-full z-10">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="lg:hidden sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2">
          <button
            type="button"
            aria-label="Open menu"
            onClick={() => setMobileOpen(true)}
            className="p-2 -ml-1 rounded-lg text-slate-700 hover:bg-slate-100 active:bg-slate-200"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-2 min-w-0">
            {settings?.logo_url ? (
              <img
                src={settings.logo_url}
                alt={settings.business_name || 'Digital Amnik'}
                className="h-7 w-7 rounded object-contain border border-slate-200 bg-white p-0.5 shrink-0"
              />
            ) : (
              <div className="h-7 w-7 rounded bg-slate-900 text-white flex items-center justify-center font-bold text-xs shrink-0">
                DA
              </div>
            )}
            <span className="font-bold text-slate-900 text-sm truncate">
              {settings?.business_name || 'Digital Amnik'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onSwitchWorkspace(workspaceMode === 'income' ? 'expenses' : 'income')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-900 text-white shrink-0"
          >
            <ArrowLeftRight className="h-3 w-3" />
            {workspaceMode === 'income' ? 'Expenses' : 'Income'}
          </button>
        </header>

        <main className="flex-1 p-3 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
