/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState, type FormEvent } from 'react';
import {
  Activity,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  Share2,
  ShieldCheck,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { BrandMark } from './components/BrandMark';
import { LoginView } from './components/LoginView';
import { OverviewView } from './components/OverviewView';
import { UsersView } from './components/UsersView';
import { UserDetailView } from './components/UserDetailView';
import { SharingMonitorView } from './components/SharingMonitorView';
import { AuditLogsView } from './components/AuditLogsView';
import { SystemHealthView } from './components/SystemHealthView';
import { SettingsView } from './components/SettingsView';
import { AdminSecurityModal } from './components/AdminSecurityModal';
import { ToastProvider, useToast } from './components/ui/Toast';
import { apiRequest, ApiError, setSessionTokens, setUnauthorizedHandler } from './lib/api';
import type {
  AdminUserSession,
  AuthConfigStatus,
  SessionTokens,
  UserFilter,
} from './types/admin';

type NavPage = 'overview' | 'users' | 'sharing' | 'audit' | 'health' | 'settings';

function AdminShell() {
  const { pushToast } = useToast();
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const saved = window.localStorage.getItem('hesabyar-admin-theme');
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  });

  const [configStatus, setConfigStatus] = useState<AuthConfigStatus | null>(null);
  const [checkingStatus, setCheckingStatus] = useState(true);
  const [staticHostError, setStaticHostError] = useState<string | null>(null);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [admin, setAdmin] = useState<AdminUserSession | null>(null);
  const [expiredMessage, setExpiredMessage] = useState<string | null>(null);

  const [activePage, setActivePage] = useState<NavPage>('overview');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [userFilter, setUserFilter] = useState<UserFilter>('all');
  const [quickSearch, setQuickSearch] = useState('');

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [securityModalOpen, setSecurityModalOpen] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    window.localStorage.setItem('hesabyar-admin-theme', isDark ? 'dark' : 'light');
  }, [isDark]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setAdmin(null);
      setSelectedUserId(null);
      setExpiredMessage('نشست شما منقضی شده است. لطفاً دوباره وارد شوید.');
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  const checkServerStatus = async (attempt = 0): Promise<void> => {
    setCheckingStatus(true);
    try {
      const res = await apiRequest<AuthConfigStatus>('/api/auth/status', {
        auth: false,
        cache: 'no-store',
      });
      setStaticHostError(null);
      setConnectionError(null);
      setConfigStatus(res);
      setCheckingStatus(false);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'STATIC_HOST_NO_API') {
        setStaticHostError(err.message);
        setConnectionError(null);
        setConfigStatus(null);
        setCheckingStatus(false);
        return;
      }

      const isTransient =
        err instanceof ApiError &&
        (err.code === 'NETWORK_ERROR' || err.status === 0 || err.status === 502 || err.status === 503 || err.status === 504);

      if (isTransient && attempt < 2) {
        window.setTimeout(() => {
          void checkServerStatus(attempt + 1);
        }, (attempt + 1) * 700);
        return;
      }

      setStaticHostError(null);
      setConfigStatus(null);
      setConnectionError(
        err instanceof ApiError
          ? err.message
          : 'بررسی وضعیت اتصال به سرور ناموفق بود. لطفاً دوباره تلاش کنید.'
      );
      setCheckingStatus(false);
    }
  };

  useEffect(() => {
    void checkServerStatus(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleApiBaseUrlChanged = () => {
    setStaticHostError(null);
    setConnectionError(null);
    setConfigStatus(null);
    setExpiredMessage(null);
    setSessionTokens(null);
    if (admin) {
      setAdmin(null);
      setSelectedUserId(null);
    }
    void checkServerStatus(0);
  };

  const handleLoginSuccess = (session: SessionTokens, user: AdminUserSession) => {
    setSessionTokens(session);
    setAdmin(user);
    setExpiredMessage(null);
    setActivePage('overview');
    setSelectedUserId(null);
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore logout transport error
    }
    setSessionTokens(null);
    setAdmin(null);
    setSelectedUserId(null);
    setExpiredMessage(null);
    pushToast({ tone: 'info', title: 'با موفقیت از پنل خارج شدید' });
  };

  const refreshAdminProfile = async () => {
    try {
      const res = await apiRequest<{ user: AdminUserSession }>('/api/auth/me');
      setAdmin(res.user);
    } catch {
      // ignore
    }
  };

  const openUserDetail = (userId: string) => {
    setSelectedUserId(userId);
    setActivePage('users');
    setMobileMenuOpen(false);
  };

  const navigateTo = (page: NavPage) => {
    setActivePage(page);
    setSelectedUserId(null);
    setMobileMenuOpen(false);
  };

  const handleQuickSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    setUserSearchQuery(quickSearch.trim());
    setUserFilter('all');
    setSelectedUserId(null);
    setActivePage('users');
  };

  if (!admin) {
    return (
      <LoginView
        configStatus={configStatus}
        checkingStatus={checkingStatus}
        staticHostError={staticHostError}
        connectionError={connectionError}
        onRetryStatus={() => void checkServerStatus(0)}
        onApiBaseUrlChanged={handleApiBaseUrlChanged}
        expiredMessage={expiredMessage}
        isDark={isDark}
        onToggleTheme={() => setIsDark((d) => !d)}
        onSuccess={handleLoginSuccess}
      />
    );
  }

  const navItems: Array<{ id: NavPage; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'داشبورد خلاصه', icon: LayoutDashboard },
    { id: 'users', label: 'مدیریت کاربران', icon: Users },
    { id: 'sharing', label: 'اشتراک‌گذاری و دونگ', icon: Share2 },
    { id: 'audit', label: 'تاریخچه اقدامات', icon: FileText },
    { id: 'health', label: 'وضعیت سیستم', icon: Activity },
    { id: 'settings', label: 'تنظیمات', icon: Settings },
  ];

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
        <div className="flex items-center gap-2.5 min-w-0">
          <BrandMark className="h-8 w-8 shrink-0" />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
              مدیریت حساب‌یار
            </p>
            <p className="ltr-inline text-right font-mono text-[10px] text-slate-500 dark:text-slate-400">
              HesabYar Admin
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 lg:hidden dark:hover:bg-slate-800"
          aria-label="بستن منو"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 p-3">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTo(item.id)}
              className={`flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-teal-700/10 text-teal-800 dark:bg-teal-500/15 dark:text-teal-300'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="border-t border-slate-200 p-3 space-y-2 dark:border-slate-800">
        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            setSecurityModalOpen(true);
          }}
          className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <ShieldCheck
            className={`h-4 w-4 shrink-0 ${
              admin.mfaEnabled
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-amber-600 dark:text-amber-400'
            }`}
          />
          <span className="truncate">
            {admin.mfaEnabled ? 'MFA فعال · امنیت حساب' : 'تنظیم ورود دومرحله‌ای'}
          </span>
        </button>

        <div className="px-3 pt-1">
          <p className="ltr-inline truncate text-right font-mono text-[11px] text-slate-500 dark:text-slate-400">
            {admin.email}
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      {/* Desktop Fixed Right Sidebar */}
      <aside className="fixed inset-y-0 right-0 z-30 hidden w-64 border-l border-slate-200 bg-white lg:block dark:border-slate-800 dark:bg-slate-900">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="absolute inset-0 bg-slate-950/50 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="fixed inset-y-0 right-0 w-72 max-w-[85vw] border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-h-screen flex-col lg:pr-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-sm sm:px-6 dark:border-slate-800 dark:bg-slate-900/95">
          <div className="flex flex-1 items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 lg:hidden dark:border-slate-800 dark:text-slate-300"
              aria-label="باز کردن منو"
            >
              <Menu className="h-4 w-4" />
            </button>

            <form
              onSubmit={handleQuickSearchSubmit}
              className="relative hidden w-full max-w-sm sm:block"
            >
              <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="جستجوی سریع کاربر (ایمیل، handle، نام)..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-3 pr-9 text-xs text-slate-900 outline-none transition-colors focus:border-teal-600 focus:bg-white focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </form>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden font-mono text-xs text-slate-500 md:inline ltr-inline dark:text-slate-400">
              {admin.email}
            </span>

            <button
              type="button"
              onClick={() => setIsDark((d) => !d)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
              aria-label={isDark ? 'تغییر به حالت روشن' : 'تغییر به حالت تاریک'}
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 dark:border-slate-700 dark:text-slate-200 dark:hover:border-rose-800 dark:hover:bg-rose-950/30 dark:hover:text-rose-300 whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>خروج</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-6 sm:px-6">
          {activePage === 'overview' && (
            <OverviewView
              isDark={isDark}
              onNavigateUsers={(filter) => {
                setUserFilter(filter || 'all');
                setUserSearchQuery('');
                setSelectedUserId(null);
                setActivePage('users');
              }}
              onNavigateAudit={() => navigateTo('audit')}
              onSelectUser={openUserDetail}
            />
          )}

          {activePage === 'users' &&
            (selectedUserId ? (
              <UserDetailView
                userId={selectedUserId}
                smtpConfigured={Boolean(configStatus?.smtpConfigured)}
                onBack={() => setSelectedUserId(null)}
                onUserDeleted={() => {
                  setSelectedUserId(null);
                  setActivePage('users');
                }}
              />
            ) : (
              <UsersView
                initialSearch={userSearchQuery}
                initialFilter={userFilter}
                onSelectUser={openUserDetail}
              />
            ))}

          {activePage === 'sharing' && (
            <SharingMonitorView onSelectUser={openUserDetail} />
          )}

          {activePage === 'audit' && <AuditLogsView onSelectUser={openUserDetail} />}

          {activePage === 'health' && <SystemHealthView />}

          {activePage === 'settings' && (
            <SettingsView
              adminEmail={admin.email}
              onSettingsSaved={() => {
                void checkServerStatus(0);
              }}
              onApiBaseUrlChanged={handleApiBaseUrlChanged}
            />
          )}
        </main>
      </div>

      <AdminSecurityModal
        open={securityModalOpen}
        adminEmail={admin.email}
        onClose={() => setSecurityModalOpen(false)}
        onUpdated={refreshAdminProfile}
      />
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AdminShell />
    </ToastProvider>
  );
}
