import { ArrowUpRight, Clock, Languages, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { Skeleton } from '../../components/ui/Skeleton';
import type { Board } from '../../lib/types';

export function classRange(classes: number[]): string {
  if (!classes.length) return 'Classes to be announced';
  const sorted = [...classes].sort((a, b) => a - b);
  const contiguous = sorted.every((c, i) => i === 0 || c === sorted[i - 1]! + 1);
  if (contiguous && sorted.length > 1) return `Classes ${sorted[0]}–${sorted[sorted.length - 1]}`;
  return sorted.length === 1 ? `Class ${sorted[0]}` : `Classes ${sorted.join(', ')}`;
}

export function AvailabilityBadge({ availability }: { availability: Board['availability'] }) {
  return availability === 'live' ? (
    <Badge tone="leaf">
      <span className="size-1.5 rounded-full bg-leaf-500" aria-hidden="true" /> Live
    </Badge>
  ) : (
    <Badge tone="warn">
      <Clock className="size-3" aria-hidden="true" /> Coming soon
    </Badge>
  );
}

export function BoardCard({ board }: { board: Board }) {
  return (
    <Card interactive className="group relative flex h-full flex-col p-5">
      <div className="flex items-start justify-between gap-3">
        <span className="grid h-11 min-w-11 place-items-center rounded-xl border border-line bg-raised px-2.5 text-sm font-semibold tracking-wide text-fg">
          {board.abbreviation}
        </span>
        <AvailabilityBadge availability={board.availability} />
      </div>
      <h3 className="mt-4 text-[17px] font-semibold leading-snug">
        <Link to={`/boards/${board.slug}`} className="after:absolute after:inset-0 after:rounded-[var(--radius-card)]">
          {board.name}
        </Link>
      </h3>
      {board.description && <p className="mt-1.5 line-clamp-2 text-sm text-muted">{board.description}</p>}
      <dl className="mt-auto space-y-1.5 pt-5 text-sm text-muted">
        <div className="flex items-center gap-2">
          <MapPin className="size-4 shrink-0" aria-hidden="true" />
          <dt className="sr-only">Jurisdiction</dt>
          <dd>{board.jurisdiction?.type === 'national' ? 'All India' : board.jurisdiction?.name}</dd>
          <span aria-hidden="true">·</span>
          <dd>{classRange(board.classes)}</dd>
        </div>
        {board.mediums.length > 0 && (
          <div className="flex items-center gap-2">
            <Languages className="size-4 shrink-0" aria-hidden="true" />
            <dt className="sr-only">Mediums</dt>
            <dd>{board.mediums.map((m) => m.name).join(', ')}</dd>
          </div>
        )}
      </dl>
      <ArrowUpRight
        className="absolute bottom-5 right-5 size-4 text-muted opacity-0 transition-opacity group-hover:opacity-100"
        aria-hidden="true"
      />
    </Card>
  );
}

export function BoardCardSkeleton() {
  return (
    <Card className="p-5">
      <div className="flex justify-between">
        <Skeleton className="h-11 w-16 rounded-xl" />
        <Skeleton className="h-5 w-24 rounded-full" />
      </div>
      <Skeleton className="mt-4 h-5 w-4/5" />
      <Skeleton className="mt-2 h-5 w-3/5" />
      <Skeleton className="mt-6 h-4 w-2/3" />
      <Skeleton className="mt-2 h-4 w-1/2" />
    </Card>
  );
}
