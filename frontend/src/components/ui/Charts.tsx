/** Minimal dependency-free SVG charts sized for dashboards. */
import { cn } from '../../lib/cn';

export function BarChart({
  data,
  series,
  height = 160,
  className,
}: {
  data: { label: string; [k: string]: number | string }[];
  series: { key: string; label: string; color: string }[];
  height?: number;
  className?: string;
}) {
  const max = Math.max(1, ...data.flatMap((d) => series.map((s) => Number(d[s.key]) || 0)));
  return (
    <figure className={className}>
      <div className="flex items-end gap-0.5 sm:gap-2" style={{ height }} role="img" aria-label={`Bar chart: ${series.map((s) => s.label).join(' and ')} by week`}>
        {data.map((d) => (
          <div key={d.label} className="flex h-full min-w-0 flex-1 flex-col justify-end">
            <div className="flex h-full items-end justify-center gap-1">
              {series.map((s) => {
                const v = Number(d[s.key]) || 0;
                return (
                  <div
                    key={s.key}
                    title={`${d.label}: ${v} ${s.label.toLowerCase()}`}
                    className="w-full max-w-4 rounded-t-[3px]"
                    style={{ height: `${(v / max) * 100}%`, minHeight: v ? 3 : 0, background: s.color }}
                  />
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-0.5 sm:gap-2">
        {data.map((d, i) => (
          <span key={d.label} className="min-w-0 flex-1 overflow-hidden text-center text-[10px] text-muted sm:text-[11px]">
            {data.length <= 10 || i % Math.ceil(data.length / 8) === 0 ? d.label : ''}
          </span>
        ))}
      </div>
      <figcaption className="mt-3 flex flex-wrap gap-4 text-xs text-muted">
        {series.map((s) => (
          <span key={s.key} className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm" style={{ background: s.color }} /> {s.label}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}

export function LineChart({ points, height = 180, className }: { points: { label: string; value: number }[]; height?: number; className?: string }) {
  const W = 600;
  const H = height;
  const pad = { l: 34, r: 12, t: 12, b: 24 };
  if (!points.length) return null;
  const x = (i: number) => pad.l + (points.length === 1 ? (W - pad.l - pad.r) / 2 : (i * (W - pad.l - pad.r)) / (points.length - 1));
  const y = (v: number) => pad.t + (1 - Math.max(0, Math.min(100, v)) / 100) * (H - pad.t - pad.b);
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.value)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={cn('w-full', className)} role="img" aria-label="Score progression in percent">
      {[0, 50, 100].map((g) => (
        <g key={g}>
          <line x1={pad.l} x2={W - pad.r} y1={y(g)} y2={y(g)} stroke="var(--color-line)" strokeDasharray={g === 0 ? undefined : '3 4'} />
          <text x={pad.l - 8} y={y(g) + 4} textAnchor="end" fontSize="11" fill="var(--color-muted)">
            {g}%
          </text>
        </g>
      ))}
      <path d={path} fill="none" stroke="var(--color-brand-500)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {points.map((p, i) => (
        <circle key={i} cx={x(i)} cy={y(p.value)} r="4" fill="var(--color-surface)" stroke="var(--color-brand-500)" strokeWidth="2">
          <title>{`${p.label}: ${p.value}%`}</title>
        </circle>
      ))}
    </svg>
  );
}

export function Ring({ value, size = 72, label }: { value: number; size?: number; label?: string }) {
  const r = (size - 8) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--color-raised)" strokeWidth="7" fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--color-leaf-500)" strokeWidth="7" fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - v / 100)} />
      </svg>
      <span className="absolute text-sm font-semibold text-fg">{label ?? `${Math.round(v)}%`}</span>
    </div>
  );
}
