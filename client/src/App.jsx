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

export default function App() {
  const [user, setUser] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [activePage, setActivePage] = useState('dashboard');
  const [selectedMonthForNav, setSelectedMonthForNav] = useState('');
  const [settings, setSettings] = useState(null);
  const [reminderCount, setReminderCount] = useState(0);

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
      const me = await apiRequest('/api/auth/me');
      setUser(me.user);
      await loadShellData();
    } catch {
      setToken('');
      setUser(null);
    } finally {
      setCheckingAuth(false);
    }
  }

  async function loadShellData() {
    try {
      const [sRes, rRes] = await Promise.all([
        apiRequest('/api/settings'),
        apiRequest('/api/reminders'),
      ]);
      setSettings(sRes.settings);
      setReminderCount((rRes.counts?.overdue || 0) + (rRes.counts?.due_today || 0));
    } catch {
      // ignore
    }
  }

  function handleLoggedIn(loggedInUser) {
    setUser(loggedInUser);
    loadShellData();
  }

  function handleLogout() {
    setToken('');
    setUser(null);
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
      activePage={activePage}
      onNavigate={(page) => {
        setActivePage(page);
        loadShellData();
      }}
      user={user}
      settings={settings}
      reminderCount={reminderCount}
      onLogout={handleLogout}
    >
      {activePage === 'dashboard' && (
        <DashboardPage
          settings={settings}
          onNavigateToMonth={(monthId) => {
            if (monthId) setSelectedMonthForNav(String(monthId));
            setActivePage('invoices');
          }}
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
    </Layout>
  );
}
