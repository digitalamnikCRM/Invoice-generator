import React, { useEffect, useState } from 'react';
import { apiRequest, getToken, setToken } from './api/client';
import Layout from './components/Layout';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import InvoicesPage from './pages/InvoicesPage';
import ClientsPage from './pages/ClientsPage';
import RemindersPage from './pages/RemindersPage';
import ReportsPage from './pages/ReportsPage';
import SettingsPage from './pages/SettingsPage';
import ExpensesPage from './pages/ExpensesPage';

export default function App() {
  const [user, setUser] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [workspaceMode, setWorkspaceMode] = useState('income');
  const [activePage, setActivePage] = useState('dashboard');
  const [selectedMonthForNav, setSelectedMonthForNav] = useState('');
  const [settings, setSettings] = useState(null);
  const [reminderCount, setReminderCount] = useState(0);
  const [expenseCategories, setExpenseCategories] = useState([]);

  useEffect(() => {
    const handleExpired = () => {
      setUser(null);
      setCheckingAuth(false);
    };
    window.addEventListener('auth-expired', handleExpired);
    checkSession();
    return () => window.removeEventListener('auth-expired', handleExpired);
  }, []);

  async function checkSession() {
    if (!getToken()) {
      setCheckingAuth(false);
      return;
    }
    try {
      const boot = await apiRequest('/api/auth/bootstrap');
      setUser(boot.user);
      setSettings(boot.settings);
      setReminderCount(boot.reminder_count || 0);
      loadExpenseCategories();
    } catch {
      setToken('');
      setUser(null);
    } finally {
      setCheckingAuth(false);
    }
  }

  async function loadExpenseCategories() {
    try {
      const res = await apiRequest('/api/expenses/categories');
      setExpenseCategories(res.categories || []);
    } catch {
      // ignore
    }
  }

  async function loadBootstrap() {
    try {
      const boot = await apiRequest('/api/auth/bootstrap');
      setSettings(boot.settings);
      setReminderCount(boot.reminder_count || 0);
      loadExpenseCategories();
    } catch {
      // ignore
    }
  }

  function handleLoggedIn(loggedInUser) {
    setUser(loggedInUser);
    loadBootstrap();
  }

  function handleLogout() {
    setToken('');
    setUser(null);
  }

  function switchWorkspace(mode) {
    setWorkspaceMode(mode);
    if (mode === 'expenses') {
      setActivePage('expense-all');
    } else {
      setActivePage('dashboard');
    }
  }

  if (checkingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
        Loading Digital Amnik Invoice Manager...
      </div>
    );
  }

  if (!user) {
    return <LoginPage onLogin={handleLoggedIn} />;
  }

  return (
    <Layout
      workspaceMode={workspaceMode}
      onSwitchWorkspace={switchWorkspace}
      activePage={activePage}
      onNavigate={(page) => setActivePage(page)}
      user={user}
      settings={settings}
      reminderCount={reminderCount}
      expenseCategories={expenseCategories}
      onLogout={handleLogout}
    >
      {workspaceMode === 'expenses' ? (
        <ExpensesPage
          activeTab={activePage}
          onSelectTab={(tab) => setActivePage(tab)}
          settings={settings}
          expenseCategories={expenseCategories}
          onCategoriesChanged={(cats) => {
            if (Array.isArray(cats)) setExpenseCategories(cats);
            else loadExpenseCategories();
          }}
          onSwitchToIncome={() => switchWorkspace('income')}
        />
      ) : (
        <>
          {activePage === 'dashboard' && (
            <DashboardPage
              settings={settings}
              onNavigateToMonth={(monthId) => {
                if (monthId) setSelectedMonthForNav(String(monthId));
                setActivePage('invoices');
              }}
              onSwitchToExpenses={() => switchWorkspace('expenses')}
            />
          )}
          {activePage === 'invoices' && (
            <InvoicesPage settings={settings} initialMonthId={selectedMonthForNav} />
          )}
          {activePage === 'clients' && (
            <ClientsPage settings={settings} onNavigateToInvoices={() => setActivePage('invoices')} />
          )}
          {activePage === 'reminders' && <RemindersPage settings={settings} />}
          {activePage === 'reports' && <ReportsPage settings={settings} />}
          {activePage === 'settings' && (
            <SettingsPage
              settings={settings}
              onSettingsUpdated={(s) => setSettings(s)}
              user={user}
              onUserUpdated={(u) => setUser(u)}
            />
          )}
        </>
      )}
    </Layout>
  );
}
