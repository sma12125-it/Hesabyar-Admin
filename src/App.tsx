/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react';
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
import { AdminSecurityModal } from './components/AdminSecurityModal';
import { ToastProvider, useToast } from './components/ui/Toast';
import { PageSkeleton } from './components/ui/Skeleton';
import {
  apiRequest,
  ApiError,
  clearAdminClientCache,
  prefetchAdminGet,
  setSessionTokens,
  setUnauthorizedHandler,
} from './lib/api';

const UserDetailView = lazy(() =>
  import('./components/UserDetailView').then((mod) => ({ default: mod.UserDetailView }))
);
const SharingMonitorView = lazy(() =>
  import('./components/SharingMonitorView').then((mod) => ({ default: mod.SharingMonitorView }))
);
const AuditLogsView = lazy(() =>
  import('./components/AuditLogsView').then((mod) => ({ default: mod.AuditLogsView }))
);
const SystemHealthView = lazy(() =>
  import('./components/SystemHealthView').then((mod) => ({ default: mod.SystemHealthView }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((mod) => ({ default: mod.SettingsView }))
);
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
  const [userDetailReturnTo, setUserDetailReturnTo] = useState<NavPage>('users');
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
      clearAdminClientCache();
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
    prefetchAdminGet('/api/admin/overview');
    prefetchAdminGet('/api/admin/users?search=&filter=all&sortBy=created_at&sortDir=desc&page=1&limit=20');
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore logout transport error
    }
    setSessionTokens(null);
    clearAdminClientCache();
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
    setUserDetailReturnTo(activePage);
    setSelectedUserId(userId);
    setMobileMenuOpen(false);
  };

  const closeUserDetail = () => {
    setSelectedUserId(null);
    setActivePage(userDetailReturnTo);
  };

  const navigateTo = (page: NavPage) => {
    setActivePage(page);
    setSelectedUserId(null);
    setMobileMenuOpen(false);
  };

  const userDetailBackLabel =
    userDetailReturnTo === 'sharing'
      ? 'بازگشت به اشتراک'
      : userDetailReturnTo === 'audit'
        ? 'بازگشت به گزارش'
        : userDetailReturnTo === 'overview'
          ? 'بازگشت به داشبورد'
          : userDetailReturnTo === 'health'
            ? 'بازگشت به سیستم'
            : userDetailReturnTo === 'settings'
              ? 'بازگشت به تنظیمات'
              : 'بازگشت به کاربران';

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

  const navItems: Array<{
    id: NavPage;
    label: string;
    shortLabel: string;
    icon: typeof LayoutDashboard;
    activeClass: string;
    iconClass: string;
  }> = [
    {
      id: 'overview',
      label: 'داشبورد خلاصه',
      shortLabel: 'داشبورد',
      icon: LayoutDashboard,
      activeClass: 'bg-teal-500/15 text-teal-800 dark:bg-teal-400/15 dark:text-teal-300',
      iconClass: 'text-teal-600 dark:text-teal-400',
    },
    {
      id: 'users',
      label: 'مدیریت کاربران',
      shortLabel: 'کاربران',
      icon: Users,
      activeClass: 'bg-indigo-500/15 text-indigo-800 dark:bg-indigo-400/15 dark:text-indigo-300',
      iconClass: 'text-indigo-600 dark:text-indigo-400',
    },
    {
      id: 'sharing',
      label: 'اشتراک‌گذاری و دونگ',
      shortLabel: 'اشتراک',
      icon: Share2,
      activeClass: 'bg-violet-500/15 text-violet-800 dark:bg-violet-400/15 dark:text-violet-300',
      iconClass: 'text-violet-600 dark:text-violet-400',
    },
    {
      id: 'audit',
      label: 'تاریخچه اقدامات',
      shortLabel: 'گزارش',
      icon: FileText,
      activeClass: 'bg-amber-500/15 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300',
      iconClass: 'text-amber-600 dark:text-amber-400',
    },
    {
      id: 'health',
      label: 'وضعیت سیستم',
      shortLabel: 'سیستم',
      icon: Activity,
      activeClass: 'bg-emerald-500/15 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300',
      iconClass: 'text-emerald-600 dark:text-emerald-400',
    },
    {
      id: 'settings',
      label: 'تنظیمات',
      shortLabel: 'تنظیمات',
      icon: Settings,
      activeClass: 'bg-sky-500/15 text-sky-800 dark:bg-sky-400/15 dark:text-sky-300',
      iconClass: 'text-sky-600 dark:text-sky-400',
    },
  ];

  const mobilePrimaryNav = navItems.filter((item) =>
    item.id === 'overview' || item.id === 'users' || item.id === 'sharing' || item.id === 'audit'
  );

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col">
      <div className="hy-brand-bar h-1 w-full" />
      <div className="safe-pt flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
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
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 md:hidden dark:hover:bg-slate-800"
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
              className={`flex w-full min-w-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors lg:px-3.5 ${
                active
                  ? item.activeClass
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
              }`}
            >
              <Icon className={`h-4 w-4 shrink-0 ${active ? '' : item.iconClass}`} />
              <span className="truncate">{item.label}</span>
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
    <div className="min-h-dvh max-w-full overflow-x-clip bg-transparent">
      {/* Tablet/Desktop Fixed Right Sidebar */}
      <aside className="fixed inset-y-0 right-0 z-30 hidden w-56 border-l border-slate-200/80 bg-white/90 backdrop-blur-md md:block lg:w-64 dark:border-slate-800 dark:bg-slate-900/90">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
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
      <div className="flex min-h-dvh min-w-0 flex-col md:pr-56 lg:pr-64">
        <header className="safe-pt sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/90">
          <div className="hy-brand-bar h-0.5 w-full" />
          <div className="flex h-14 items-center justify-between gap-2 px-3 sm:h-16 sm:gap-4 sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-700 md:hidden dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300"
              aria-label="باز کردن منو"
            >
              <Menu className="h-4 w-4" />
            </button>

            <div className="flex min-w-0 items-center gap-2 md:hidden">
              <BrandMark className="h-7 w-7 shrink-0" />
              <span className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                مدیریت حساب‌یار
              </span>
            </div>

            <form
              onSubmit={handleQuickSearchSubmit}
              className="relative hidden w-full max-w-sm md:block"
            >
              <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="جستجوی سریع کاربر (ایمیل، handle، نام)..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-3 pr-9 text-slate-900 outline-none transition-colors focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </form>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <span className="hidden max-w-[180px] truncate font-mono text-xs text-slate-500 lg:inline ltr-inline dark:text-slate-400">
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
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 sm:px-3 dark:border-slate-700 dark:text-slate-200 dark:hover:border-rose-800 dark:hover:bg-rose-950/30 dark:hover:text-rose-300 whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">خروج</span>
            </button>
          </div>
          </div>
        </header>

        <main className="mx-auto w-full min-w-0 max-w-[1360px] flex-1 px-3 py-3 pb-20 sm:px-6 sm:py-5 md:pb-6">
          <Suspense fallback={<PageSkeleton />}>
          {selectedUserId ? (
            <UserDetailView
              userId={selectedUserId}
              smtpConfigured={Boolean(configStatus?.smtpConfigured)}
              backLabel={userDetailBackLabel}
              onBack={closeUserDetail}
              onUserDeleted={() => {
                setSelectedUserId(null);
                setActivePage(userDetailReturnTo);
              }}
            />
          ) : (
            <>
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

          {activePage === 'users' && (
              <UsersView
                initialSearch={userSearchQuery}
                initialFilter={userFilter}
                onSelectUser={openUserDetail}
              />
          )}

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
            </>
          )}
          </Suspense>
        </main>
      </div>

      <nav
        className="safe-pb fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-sm md:hidden dark:border-slate-800 dark:bg-slate-900/95"
        aria-label="ناوبری اصلی"
      >
        <div className="grid grid-cols-4" data-mobile-nav="true">
          {mobilePrimaryNav.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`flex min-w-0 flex-col items-center gap-0.5 px-1 py-2 text-[10px] font-medium ${
                  active ? item.iconClass : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <span
                  className={`inline-flex h-7 w-7 items-center justify-center rounded-full ${
                    active ? item.activeClass : ''
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                </span>
                <span className="truncate">{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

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
