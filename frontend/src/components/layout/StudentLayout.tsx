import {
  BarChart3,
  Bell,
  BookOpen,
  Bookmark,
  CalendarDays,
  ClipboardCheck,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircleQuestion,
  Newspaper,
  PlayCircle,
  Search,
  Settings,
  Shield,
  User,
  X,
  type LucideIcon,
} from 'lucide-react';
import { Suspense, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../features/auth/AuthContext';
import { api } from '../../lib/api';
import { cn } from '../../lib/cn';
import { Logo } from '../ui/Logo';
import { Skeleton } from '../ui/Skeleton';
import { PublicLayout } from './PublicLayout';

const NAV: { to: string; label: string; icon: LucideIcon }[] = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/learn', label: 'My subjects', icon: BookOpen },
  { to: '/tests', label: 'Tests', icon: ClipboardCheck },
  { to: '/papers', label: 'Question papers', icon: FileText },
  { to: '/videos', label: 'Videos', icon: PlayCircle },
  { to: '/planner', label: 'Study planner', icon: CalendarDays },
  { to: '/analytics', label: 'Performance', icon: BarChart3 },
  { to: '/bookmarks', label: 'Bookmarks', icon: Bookmark },
  { to: '/doubts', label: 'Doubts', icon: MessageCircleQuestion },
  { to: '/news', label: 'Board news', icon: Newspaper },
];

function SideNav({ onNavigate }: { onNavigate?: () => void }) {
  const { user } = useAuth();
  const staff = user && user.role !== 'student';
  return (
    <nav aria-label="Main" className="flex flex-col gap-0.5">
      {NAV.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
              isActive ? 'bg-raised text-fg' : 'text-muted hover:bg-white/5 hover:text-fg',
            )
          }
        >
          <Icon className="size-[18px]" aria-hidden="true" />
          {label}
        </NavLink>
      ))}
      {staff && (
        <NavLink
          to="/admin"
          onClick={onNavigate}
          className="mt-3 flex items-center gap-3 rounded-lg border border-line px-3 py-2 text-sm font-medium text-brand-600 hover:bg-white/5"
        >
          <Shield className="size-[18px]" aria-hidden="true" /> Admin panel
        </NavLink>
      )}
    </nav>
  );
}

function NotificationsBell() {
  const [unread, setUnread] = useState(0);
  const { pathname } = useLocation();
  useEffect(() => {
    let alive = true;
    api
      .get<unknown[]>('/notifications')
      .then((r) => alive && setUnread((r.meta as unknown as { unread?: number })?.unread ?? 0))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [pathname]);
  return (
    <Link to="/notifications" className="relative grid size-10 place-items-center rounded-lg text-muted hover:bg-white/5 hover:text-fg" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}>
      <Bell className="size-5" />
      {unread > 0 && (
        <span className="absolute right-1.5 top-1.5 grid min-w-4 place-items-center rounded-full bg-brand-500 px-1 text-[10px] font-semibold text-canvas">
          {unread > 9 ? '9+' : unread}
        </span>
      )}
    </Link>
  );
}

function SearchBox({ className }: { className?: string }) {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (q.trim().length >= 2) navigate(`/search?q=${encodeURIComponent(q.trim())}`);
  };
  return (
    <form onSubmit={submit} role="search" className={cn('relative', className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search chapters, notes, videos…"
        aria-label="Search"
        className="h-10 w-full rounded-lg border border-line bg-raised pl-9 pr-3 text-sm outline-none placeholder:text-muted/70 focus:border-brand-500"
      />
    </form>
  );
}

function UserMenu() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();
  useEffect(() => {
    setOpen(false);
  }, [pathname]);
  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, []);
  const initials = (user?.name ?? '?').split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();

  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu" className="flex items-center gap-2 rounded-lg p-1 hover:bg-white/5">
        <span className="grid size-8 place-items-center rounded-full bg-raised text-xs font-semibold text-fg ring-1 ring-line">{initials}</span>
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-11 z-50 w-56 overflow-hidden rounded-xl border border-line bg-surface py-1.5 shadow-raised">
          <div className="border-b border-line px-4 pb-2.5 pt-1.5">
            <p className="truncate text-sm font-medium text-fg">{user?.name}</p>
            <p className="truncate text-xs text-muted">{user?.email}</p>
          </div>
          <Link role="menuitem" to="/profile" className="flex items-center gap-2.5 px-4 py-2.5 text-sm hover:bg-white/5">
            <User className="size-4 text-muted" /> Profile
          </Link>
          <Link role="menuitem" to="/settings" className="flex items-center gap-2.5 px-4 py-2.5 text-sm hover:bg-white/5">
            <Settings className="size-4 text-muted" /> Settings
          </Link>
          <button
            role="menuitem"
            onClick={async () => {
              await logout();
              navigate('/', { replace: true });
            }}
            className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm text-danger-600 hover:bg-danger-50"
          >
            <LogOut className="size-4" /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}

function PageFallback() {
  return (
    <div className="space-y-4" aria-busy="true">
      <Skeleton className="h-9 w-1/3" />
      <Skeleton className="h-5 w-1/2" />
      <Skeleton className="h-48 w-full" />
    </div>
  );
}

export function StudentLayout() {
  const [drawer, setDrawer] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => {
    setDrawer(false);
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2">
        Skip to content
      </a>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-line bg-surface px-3 py-4 lg:flex">
        <Link to="/dashboard" className="mb-6 px-2" aria-label="Learnora dashboard">
          <Logo />
        </Link>
        <SideNav />
      </aside>

      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/70" onClick={() => setDrawer(false)} />
          <div className="absolute inset-y-0 left-0 w-72 overflow-y-auto border-r border-line bg-surface px-3 py-4">
            <div className="mb-6 flex items-center justify-between px-2">
              <Logo />
              <button onClick={() => setDrawer(false)} aria-label="Close menu" className="grid size-9 place-items-center rounded-lg text-muted hover:bg-white/5">
                <X className="size-5" />
              </button>
            </div>
            <SideNav onNavigate={() => setDrawer(false)} />
          </div>
        </div>
      )}

      <div className="lg:pl-60">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-line bg-canvas/85 px-4 backdrop-blur-md sm:px-6">
          <button onClick={() => setDrawer(true)} aria-label="Open menu" className="grid size-10 place-items-center rounded-lg text-muted hover:bg-white/5 lg:hidden">
            <Menu className="size-5" />
          </button>
          <SearchBox className="max-w-md flex-1" />
          <div className="ml-auto flex items-center gap-1">
            <NotificationsBell />
            <UserMenu />
          </div>
        </header>
        <main id="main" className="w-full px-4 pb-20 pt-6 sm:px-6 sm:pt-8 lg:px-8 2xl:px-12">
          <Suspense fallback={<PageFallback />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  );
}

/** Public content pages (chapters, notes, papers, news) use the app shell when signed in. */
export function AdaptiveLayout() {
  const { status } = useAuth();
  return status === 'authenticated' ? <StudentLayout /> : <PublicLayout contained />;
}
