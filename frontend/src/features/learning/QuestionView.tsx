/**
 * Renders any question type, either as an answerable control (exam) or a
 * read-only review with correct answers highlighted (results, practice).
 */
import { Check, X } from 'lucide-react';
import { Markdown } from '../../components/ui/Markdown';
import { cn } from '../../lib/cn';

export interface Opt {
  id: string;
  text: string;
}
export interface QuestionData {
  _id: string;
  type: string;
  stem: string;
  options?: Opt[];
  matchOptions?: Opt[];
}

interface Props {
  question: QuestionData;
  value: unknown;
  onChange?: (v: unknown) => void;
  /** Show correct answer (review mode). */
  correctAnswer?: unknown;
  large?: boolean;
}

const optionBase = 'flex w-full items-start gap-3 rounded-xl border px-4 py-3 text-left transition-colors';

export function QuestionView({ question: q, value, onChange, correctAnswer, large }: Props) {
  const readOnly = !onChange;
  const review = correctAnswer !== undefined;
  const set = (v: unknown) => onChange?.(v);

  const optionState = (id: string, selected: boolean) => {
    if (!review) return selected ? 'border-brand-500 bg-brand-50 text-fg' : 'border-line bg-raised hover:border-white/20';
    const correct = Array.isArray(correctAnswer) ? correctAnswer.map(String).includes(id) : String(correctAnswer) === id;
    if (correct) return 'border-leaf-500 bg-leaf-50 text-fg';
    if (selected) return 'border-danger-600 bg-danger-50 text-fg';
    return 'border-line bg-raised opacity-80';
  };

  return (
    <div className={cn('space-y-5', large && 'text-[17px]')}>
      <Markdown source={q.stem} />

      {(q.type === 'single' || q.type === 'multiple') && (
        <div className="space-y-2.5" role={q.type === 'single' ? 'radiogroup' : 'group'}>
          {q.type === 'multiple' && !readOnly && <p className="text-sm text-muted">Select all that apply.</p>}
          {q.options?.map((o, i) => {
            const selected = q.type === 'single' ? value === o.id : Array.isArray(value) && value.includes(o.id);
            return (
              <button
                key={o.id}
                type="button"
                disabled={readOnly}
                role={q.type === 'single' ? 'radio' : 'checkbox'}
                aria-checked={selected}
                onClick={() => {
                  if (q.type === 'single') set(o.id);
                  else {
                    const arr = Array.isArray(value) ? (value as string[]) : [];
                    set(selected ? arr.filter((x) => x !== o.id) : [...arr, o.id]);
                  }
                }}
                className={cn(optionBase, optionState(o.id, selected), readOnly && 'cursor-default')}
              >
                <span className={cn('grid size-6 shrink-0 place-items-center border text-xs font-semibold', q.type === 'single' ? 'rounded-full' : 'rounded-md', selected ? 'border-brand-500 bg-brand-500 text-canvas' : 'border-line text-muted')}>
                  {String.fromCharCode(65 + i)}
                </span>
                <span className="min-w-0 flex-1 pt-0.5">{o.text}</span>
              </button>
            );
          })}
        </div>
      )}

      {q.type === 'true_false' && (
        <div className="grid grid-cols-2 gap-3" role="radiogroup">
          {[true, false].map((b) => {
            const selected = value === b;
            const state = review
              ? correctAnswer === b
                ? 'border-leaf-500 bg-leaf-50'
                : selected
                  ? 'border-danger-600 bg-danger-50'
                  : 'border-line bg-raised opacity-80'
              : selected
                ? 'border-brand-500 bg-brand-50'
                : 'border-line bg-raised hover:border-white/20';
            return (
              <button key={String(b)} type="button" role="radio" aria-checked={selected} disabled={readOnly} onClick={() => set(b)} className={cn(optionBase, 'justify-center font-medium text-fg', state)}>
                {b ? 'True' : 'False'}
              </button>
            );
          })}
        </div>
      )}

      {(q.type === 'fill_blank' || q.type === 'numerical') && (
        <div>
          <input
            type={q.type === 'numerical' ? 'text' : 'text'}
            inputMode={q.type === 'numerical' ? 'decimal' : 'text'}
            value={value == null ? '' : String(value)}
            readOnly={readOnly}
            onChange={(e) => set(q.type === 'numerical' && e.target.value.trim() !== '' && !Number.isNaN(Number(e.target.value)) ? Number(e.target.value) : e.target.value)}
            placeholder={q.type === 'numerical' ? 'Enter a number' : 'Type your answer'}
            aria-label="Your answer"
            className="h-12 w-full max-w-sm rounded-xl border border-line bg-raised px-4 text-[15px] outline-none focus:border-brand-500"
          />
          {review && (
            <p className="mt-2 text-sm text-leaf-700">
              Correct answer:{' '}
              {q.type === 'numerical'
                ? `${(correctAnswer as { value?: number })?.value}${(correctAnswer as { tolerance?: number })?.tolerance ? ` (± ${(correctAnswer as { tolerance?: number }).tolerance})` : ''}`
                : (correctAnswer as string[])?.join(' / ')}
            </p>
          )}
        </div>
      )}

      {q.type === 'match' && (
        <div className="space-y-2.5">
          {q.options?.map((left) => {
            const map = (value ?? {}) as Record<string, string>;
            const right = (correctAnswer as Record<string, string> | undefined)?.[left.id];
            const ok = review && map[left.id] === right;
            return (
              <div key={left.id} className="flex flex-col gap-2 rounded-xl border border-line bg-raised p-3 sm:flex-row sm:items-center">
                <span className="flex-1">{left.text}</span>
                <select
                  value={map[left.id] ?? ''}
                  disabled={readOnly}
                  onChange={(e) => set({ ...map, [left.id]: e.target.value })}
                  aria-label={`Match for ${left.text}`}
                  className={cn('h-10 rounded-lg border bg-surface px-3 text-sm sm:w-56', review ? (ok ? 'border-leaf-500' : 'border-danger-600') : 'border-line')}
                >
                  <option value="">Choose…</option>
                  {q.matchOptions?.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.text}
                    </option>
                  ))}
                </select>
                {review && !ok && <span className="text-xs text-leaf-700">→ {q.matchOptions?.find((r) => r.id === right)?.text}</span>}
              </div>
            );
          })}
        </div>
      )}

      {(q.type === 'short' || q.type === 'long') && (
        <div>
          <textarea
            value={value == null ? '' : String(value)}
            readOnly={readOnly}
            onChange={(e) => set(e.target.value)}
            rows={q.type === 'long' ? 10 : 4}
            maxLength={q.type === 'long' ? 8000 : 2000}
            placeholder="Write your answer"
            aria-label="Your answer"
            className="w-full rounded-xl border border-line bg-raised px-4 py-3 text-[15px] leading-relaxed outline-none focus:border-brand-500"
          />
          {!review && <p className="mt-1 text-xs text-muted">Written answers are checked by a teacher.</p>}
          {review && typeof correctAnswer === 'string' && correctAnswer && (
            <div className="mt-3 rounded-xl border border-leaf-500/30 bg-leaf-50 p-4 text-sm">
              <p className="mb-1 font-medium text-leaf-700">Model answer</p>
              <p className="text-ink">{correctAnswer}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function ResultBadge({ status, marks, max }: { status?: string; marks: number; max: number }) {
  const map: Record<string, { label: string; cls: string; icon?: typeof Check }> = {
    correct: { label: 'Correct', cls: 'bg-leaf-50 text-leaf-700', icon: Check },
    incorrect: { label: 'Incorrect', cls: 'bg-danger-50 text-danger-600', icon: X },
    partial: { label: 'Partly correct', cls: 'bg-warn-50 text-warn-600' },
    unattempted: { label: 'Not attempted', cls: 'bg-white/5 text-muted' },
    pending: { label: 'Awaiting teacher review', cls: 'bg-brand-50 text-brand-700' },
  };
  const m = map[status ?? 'unattempted']!;
  const Icon = m.icon;
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium', m.cls)}>
      {Icon && <Icon className="size-3.5" />} {m.label} · {marks}/{max}
    </span>
  );
}
