import { ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input, PageHeader, ProgressBar, Select } from '../../components/ui/Kit';
import { Skeleton } from '../../components/ui/Skeleton';
import { ErrorState } from '../../components/ui/States';
import { useAuth } from '../../features/auth/AuthContext';
import { api, ApiRequestError } from '../../lib/api';
import { cn } from '../../lib/cn';
import { isoDay } from '../../lib/format';
import { useApi } from '../../lib/useApi';
import { useDocumentMeta } from '../../lib/useDocumentMeta';

interface Task {
  _id: string;
  title: string;
  date: string;
  minutes?: number;
  done: boolean;
  subject?: { _id: string; name: string };
  chapter?: { _id: string; title: string };
}

function monthGrid(year: number, month: number) {
  const first = new Date(year, month, 1);
  const start = new Date(first);
  start.setDate(1 - ((first.getDay() + 6) % 7)); // Monday first
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return d;
  });
}

export default function PlannerPage() {
  useDocumentMeta('Study planner');
  const { user, setUser } = useAuth();
  const today = isoDay();
  const [cursor, setCursor] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [selected, setSelected] = useState(today);
  const days = useMemo(() => monthGrid(cursor.getFullYear(), cursor.getMonth()), [cursor]);
  const from = isoDay(days[0]!);
  const to = isoDay(days[41]!);
  const tasks = useApi<Task[]>((s) => api.get('/student/study-plan', { from, to }, s), [from, to]);
  const subjects = useApi<{ _id: string; name: string }[]>((s) => api.get('/student/subject-options', undefined, s), []);
  const [form, setForm] = useState({ title: '', subject: '', minutes: '30' });
  const [error, setError] = useState('');
  const [goal, setGoal] = useState(String(user?.dailyGoalMinutes ?? 60));

  const byDay = useMemo(() => {
    const m = new Map<string, Task[]>();
    for (const t of tasks.data ?? []) m.set(t.date, [...(m.get(t.date) ?? []), t]);
    return m;
  }, [tasks.data]);
  const dayTasks = byDay.get(selected) ?? [];
  const doneMin = dayTasks.filter((t) => t.done).reduce((s, t) => s + (t.minutes ?? 0), 0);
  const goalMin = user?.dailyGoalMinutes ?? 60;

  async function add(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await api.post('/student/study-plan/tasks', { title: form.title, date: selected, subject: form.subject, minutes: Number(form.minutes) || undefined });
      setForm((f) => ({ ...f, title: '' }));
      tasks.reload();
    } catch (err) {
      setError(err instanceof ApiRequestError ? Object.values(err.fieldErrors)[0] ?? err.message : 'Could not add task.');
    }
  }
  async function toggle(t: Task) {
    await api.patch(`/student/study-plan/tasks/${t._id}`, { done: !t.done });
    tasks.reload();
  }
  async function remove(t: Task) {
    await api.delete(`/student/study-plan/tasks/${t._id}`);
    tasks.reload();
  }
  async function saveGoal() {
    const minutes = Math.max(0, Math.min(720, Number(goal) || 0));
    await api.put('/student/daily-goal', { minutes });
    if (user) setUser({ ...user, dailyGoalMinutes: minutes });
  }

  return (
    <>
      <PageHeader title="Study planner" description="Plan what to study each day and tick it off as you go." />
      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <Card className="p-4 sm:p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-semibold">{cursor.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</h2>
            <div className="flex gap-1">
              <button onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))} aria-label="Previous month" className="grid size-9 place-items-center rounded-lg hover:bg-white/5">
                <ChevronLeft className="size-4" />
              </button>
              <button onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))} aria-label="Next month" className="grid size-9 place-items-center rounded-lg hover:bg-white/5">
                <ChevronRight className="size-4" />
              </button>
            </div>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
              <span key={d} className="py-1">
                {d}
              </span>
            ))}
          </div>
          {tasks.loading ? (
            <Skeleton className="h-72" />
          ) : (
            <div className="grid grid-cols-7 gap-1">
              {days.map((d) => {
                const key = isoDay(d);
                const list = byDay.get(key) ?? [];
                const done = list.filter((t) => t.done).length;
                const inMonth = d.getMonth() === cursor.getMonth();
                return (
                  <button
                    key={key}
                    onClick={() => setSelected(key)}
                    aria-pressed={selected === key}
                    aria-label={`${d.toDateString()}, ${list.length} tasks`}
                    className={cn(
                      'flex aspect-square flex-col items-center justify-start rounded-lg border p-1 text-sm transition-colors sm:p-1.5',
                      selected === key ? 'border-brand-500 bg-brand-50' : 'border-transparent hover:bg-white/5',
                      !inMonth && 'opacity-40',
                    )}
                  >
                    <span className={cn('grid size-6 place-items-center rounded-full', key === today && 'bg-fg font-semibold text-canvas')}>{d.getDate()}</span>
                    {list.length > 0 && (
                      <span className="mt-auto flex gap-0.5">
                        {list.slice(0, 4).map((t) => (
                          <span key={t._id} className={cn('size-1.5 rounded-full', t.done ? 'bg-leaf-500' : 'bg-muted')} />
                        ))}
                      </span>
                    )}
                    {list.length > 0 && <span className="sr-only">{done} done</span>}
                  </button>
                );
              })}
            </div>
          )}
        </Card>

        <div className="space-y-4">
          <Card className="p-5">
            <div className="flex items-baseline justify-between">
              <h2 className="font-semibold">{new Date(`${selected}T00:00`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
              <span className="text-xs text-muted">
                {dayTasks.filter((t) => t.done).length}/{dayTasks.length} done
              </span>
            </div>
            {selected === today && (
              <div className="mt-4">
                <div className="mb-1 flex justify-between text-xs text-muted">
                  <span>Daily goal</span>
                  <span>
                    {doneMin} / {goalMin} min
                  </span>
                </div>
                <ProgressBar value={goalMin ? (doneMin / goalMin) * 100 : 0} />
              </div>
            )}
            {tasks.error ? (
              <ErrorState message={tasks.error.message} onRetry={tasks.reload} />
            ) : (
              <ul className="mt-4 space-y-1.5">
                {dayTasks.map((t) => (
                  <li key={t._id} className="group flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-white/5">
                    <input type="checkbox" checked={t.done} onChange={() => toggle(t)} aria-label={`Mark “${t.title}” done`} className="size-4 accent-[var(--color-leaf-500)]" />
                    <span className={cn('min-w-0 flex-1 text-sm', t.done ? 'text-muted line-through' : 'text-fg')}>
                      {t.title}
                      <span className="block text-xs text-muted no-underline">{[t.subject?.name, t.minutes ? `${t.minutes} min` : ''].filter(Boolean).join(' · ')}</span>
                    </span>
                    <button onClick={() => remove(t)} aria-label={`Delete “${t.title}”`} className="text-muted opacity-0 hover:text-danger-600 group-hover:opacity-100 focus:opacity-100">
                      <Trash2 className="size-4" />
                    </button>
                  </li>
                ))}
                {!dayTasks.length && <li className="px-2 py-3 text-sm text-muted">Nothing planned yet.</li>}
              </ul>
            )}
            <form onSubmit={add} className="mt-4 space-y-3 border-t border-line pt-4">
              <Input placeholder="e.g. Revise Chapter 3 notes" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} aria-label="Task" error={error} maxLength={200} />
              <div className="grid grid-cols-[1fr_96px_auto] gap-2">
                <Select value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} aria-label="Subject">
                  <option value="">Any subject</option>
                  {subjects.data?.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
                <Input type="number" min={0} max={720} value={form.minutes} onChange={(e) => setForm({ ...form, minutes: e.target.value })} aria-label="Minutes" />
                <Button type="submit" disabled={!form.title.trim()} aria-label="Add task">
                  <Plus className="size-4" />
                </Button>
              </div>
            </form>
          </Card>
          <Card className="flex items-end gap-3 p-5">
            <Input label="Daily study goal (minutes)" type="number" min={0} max={720} value={goal} onChange={(e) => setGoal(e.target.value)} className="flex-1" />
            <Button variant="secondary" onClick={saveGoal}>
              Save
            </Button>
          </Card>
        </div>
      </div>
    </>
  );
}
