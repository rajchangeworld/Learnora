import { Activity, ArrowLeft, BarChart3, CheckSquare, FileUp, Menu, MessageCircleQuestion, PenLine, Settings, Users, X } from 'lucide-react';
import { Suspense, useEffect, useState } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../features/auth/AuthContext';
import { RESOURCES } from '../../features/admin/resourceConfig';
import { cn } from '../../lib/cn';
import { Logo } from '../ui/Logo';
import { Skeleton } from '../ui/Skeleton';

const linkCls = ({ isActive }: { isActive: boolean }) =>
  cn('flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-sm transition-colors', isActive ? 'bg-raised text-fg' : 'text-muted hover:bg-white/5 hover:text-fg');

function AdminNav() {
  const { user } = useAuth();
  const can = (p: string) => user?.permissions.includes(p);
  const groups = ['Education', 'Content', 'Exams', 'News'] as const;
  return (
    <nav aria-label="Admin" className="space-y-5 text-sm">
      <div className="space-y-0.5">
        {can('reports:view') && (
          <NavLink to="/admin" end className={linkCls}>
            <BarChart3 className="size-4" /> Overview
          </NavLink>
        )}
        {can('content:review') && (
          <NavLink to="/admin/verification" className={linkCls}>
            <CheckSquare className="size-4" /> Review queue
          </NavLink>
        )}
        {can('attempts:evaluate') && (
          <NavLink to="/admin/evaluations" className={linkCls}>
            <PenLine className="size-4" /> Answer checking
          </NavLink>
        )}
        {can('doubts:answer') && (
          <NavLink to="/doubts?all=1" className={linkCls}>
            <MessageCircleQuestion className="size-4" /> Student doubts
          </NavLink>
        )}
      </div>
      {can('content:create') &&
        groups.map((g) => (
          <div key={g}>
            <p className="mb-1 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted/70">{g}</p>
            <div className="space-y-0.5">
              {RESOURCES.filter((r) => r.group === g).map((r) => (
                <NavLink key={r.name} to={`/admin/${r.name}`} className={linkCls}>
                  {r.label}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      <div className="space-y-0.5 border-t border-line pt-4">
        {can('content:create') && (
          <NavLink to="/admin/import" className={linkCls}>
            <FileUp className="size-4" /> Bulk import
          </NavLink>
        )}
        {can('users:manage') && (
          <NavLink to="/admin/users" className={linkCls}>
            <Users className="size-4" /> Users & roles
          </NavLink>
        )}
        {can('reports:view') && (
          <NavLink to="/admin/activity" className={linkCls}>
            <Activity className="size-4" /> Activity log
          </NavLink>
        )}
        {can('users:manage') && (
          <NavLink to="/admin/settings" className={linkCls}>
            <Settings className="size-4" /> Platform settings
          </NavLink>
        )}
      </div>
    </nav>
  );
}

export function AdminLayout() {
  const { user } = useAuth();
  const [drawer, setDrawer] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => {
    setDrawer(false);
  }, [pathname]);
  if (!user || user.role === 'student') return <Navigate to="/dashboard" replace />;

  const side = (
    <>
      <div className="mb-5 flex items-center justify-between px-2">
        <Link to="/admin" className="flex items-center gap-2">
          <Logo />
          <span className="rounded bg-brand-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-brand-700">Admin</span>
        </Link>
      </div>
      <AdminNav />
      <Link to="/dashboard" className="mt-6 flex items-center gap-2 px-3 text-xs text-muted hover:text-fg">
        <ArrowLeft className="size-3.5" /> Back to student site
      </Link>
    </>
  );

  return (
    <div className="min-h-dvh">
      <aside className="fixed inset-y-0 left-0 hidden w-64 overflow-y-auto border-r border-line bg-surface px-3 py-4 lg:block">{side}</aside>
      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/70" onClick={() => setDrawer(false)} />
          <div className="absolute inset-y-0 left-0 w-72 overflow-y-auto border-r border-line bg-surface px-3 py-4">
            <button onClick={() => setDrawer(false)} aria-label="Close menu" className="absolute right-3 top-3 text-muted">
              <X className="size-5" />
            </button>
            {side}
          </div>
        </div>
      )}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-12 items-center border-b border-line bg-canvas/85 px-4 backdrop-blur lg:hidden">
          <button onClick={() => setDrawer(true)} aria-label="Open admin menu" className="text-muted">
            <Menu className="size-5" />
          </button>
        </header>
        <main id="main" className="w-full px-4 py-6 sm:px-6 sm:py-8 lg:px-8 2xl:px-12">
          <Suspense fallback={<Skeleton className="h-96" />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  );
}
