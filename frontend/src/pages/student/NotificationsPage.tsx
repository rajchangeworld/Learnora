import { Bell, BookOpen, ClipboardCheck, MessageCircle, Newspaper, PlayCircle } from 'lucide-react';
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { PageHeader } from '../../components/ui/Kit';
import { Skeleton } from '../../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { api } from '../../lib/api';
import { cn } from '../../lib/cn';
import { formatDate } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { useDocumentMeta } from '../../lib/useDocumentMeta';

interface N {
  _id: string;
  type: string;
  title: string;
  body?: string;
  link?: string;
  createdAt: string;
  unread: boolean;
}
const ICONS: Record<string, typeof Bell> = { new_material: BookOpen, new_video: PlayCircle, new_test: ClipboardCheck, announcement: Newspaper, doubt_answered: MessageCircle };

export default function NotificationsPage() {
  useDocumentMeta('Notifications');
  const res = useApi<N[]>((s) => api.get('/notifications', undefined, s), []);
  useEffect(() => {
    if (res.data) void api.post('/notifications/read-all').catch(() => undefined);
  }, [res.data]);
  return (
    <div className="w-full">
      <PageHeader title="Notifications" />
      {res.loading ? (
        <Skeleton className="h-40" />
      ) : res.error ? (
        <ErrorState message={res.error.message} onRetry={res.reload} />
      ) : !res.data?.length ? (
        <EmptyState icon={Bell} title="You’re all caught up" description="New notes, videos, tests and board updates for your class will show up here." />
      ) : (
        <Card className="divide-y divide-line">
          {res.data.map((n) => {
            const Icon = ICONS[n.type] ?? Bell;
            const inner = (
              <>
                <Icon className="mt-0.5 size-5 shrink-0 text-muted" />
                <div className="min-w-0 flex-1">
                  <p className={cn('text-sm', n.unread ? 'font-semibold text-fg' : 'text-ink')}>{n.title}</p>
                  {n.body && <p className="text-sm text-muted">{n.body}</p>}
                  <p className="mt-0.5 text-xs text-muted">{formatDate(n.createdAt, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</p>
                </div>
                {n.unread && <span className="mt-2 size-2 shrink-0 rounded-full bg-brand-500" aria-label="Unread" />}
              </>
            );
            return n.link ? (
              <Link key={n._id} to={n.link} className="flex gap-3 px-5 py-4 hover:bg-white/5">
                {inner}
              </Link>
            ) : (
              <div key={n._id} className="flex gap-3 px-5 py-4">
                {inner}
              </div>
            );
          })}
        </Card>
      )}
    </div>
  );
}
