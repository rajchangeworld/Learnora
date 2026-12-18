import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Alert, ChoiceCard } from '../../components/ui/Form';
import { Skeleton } from '../../components/ui/Skeleton';
import { ErrorState } from '../../components/ui/States';
import { useAuth } from '../../features/auth/AuthContext';
import { AuthShell } from '../../features/auth/AuthShell';
import { useBoards, useJurisdictions } from '../../features/boards/boardsApi';
import { api, ApiRequestError } from '../../lib/api';
import { cn } from '../../lib/cn';
import type { Board, PublicUser, Stream } from '../../lib/types';
import { useApi } from '../../lib/useApi';

type StepKey = 'board' | 'state' | 'class' | 'session' | 'medium' | 'stream';

const STEP_TITLES: Record<StepKey, { title: string; subtitle: string }> = {
  board: { title: 'Which board are you studying under?', subtitle: 'We’ll show only your board’s syllabus.' },
  state: { title: 'Which state are you in?', subtitle: 'Optional — it helps us show updates relevant to you.' },
  class: { title: 'Which class are you in?', subtitle: 'You can change this any time in Settings.' },
  session: { title: 'Which academic session?', subtitle: 'Most schools run from April to March.' },
  medium: { title: 'Which medium do you study in?', subtitle: 'Notes and tests will be in this language where available.' },
  stream: { title: 'Which stream did you choose?', subtitle: 'Your subjects depend on your stream.' },
};

const STREAM_INFO: Record<Stream, { title: string; description: string }> = {
  science: { title: 'Science', description: 'Physics, Chemistry, Biology / Maths' },
  commerce: { title: 'Commerce', description: 'Accountancy, Business Studies, Economics' },
  humanities: { title: 'Humanities / Arts', description: 'History, Political Science, Geography and more' },
};

interface Selection {
  board?: string;
  jurisdiction?: string;
  classLevel?: number;
  session?: string;
  medium?: string;
  stream?: Stream;
}

export default function OnboardingPage() {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();
  const boards = useBoards({ limit: 100 });
  const states = useJurisdictions();
  const sessions = useApi<{ label: string; isCurrent: boolean }[]>((signal) => api.get('/academic-sessions/options', undefined, signal), []);

  const prefs = user?.preferences;
  const [sel, setSel] = useState<Selection>(() => ({
    board: prefs?.board?._id,
    jurisdiction: prefs?.jurisdiction?._id,
    classLevel: prefs?.classLevel,
    session: prefs?.session,
    medium: prefs?.medium?._id,
    stream: prefs?.stream,
  }));
  const [stepIndex, setStepIndex] = useState(0);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const board: Board | undefined = boards.data?.find((b) => b._id === sel.board);

  const steps = useMemo<StepKey[]>(() => {
    const s: StepKey[] = ['board'];
    if (board?.category !== 'state') s.push('state');
    s.push('class', 'session', 'medium');
    if ((sel.classLevel ?? 0) >= 11 && (board?.streams.length ?? 0) > 0) s.push('stream');
    return s;
  }, [board, sel.classLevel]);

  const step = steps[Math.min(stepIndex, steps.length - 1)]!;
  const isLast = stepIndex >= steps.length - 1;

  // Default the session to the current one; a single-medium board needs no choice.
  useEffect(() => {
    if (!sel.session && sessions.data?.[0]) setSel((s) => ({ ...s, session: sessions.data!.find((o) => o.isCurrent)?.label }));
  }, [sessions.data, sel.session]);
  useEffect(() => {
    if (board?.mediums.length === 1 && sel.medium !== board.mediums[0]!._id) setSel((s) => ({ ...s, medium: board.mediums[0]!._id }));
  }, [board, sel.medium]);

  function chooseBoard(id: string) {
    const next = boards.data?.find((b) => b._id === id);
    setSel((s) => ({
      ...s,
      board: id,
      // Clear choices the new board might not offer.
      classLevel: next && s.classLevel && next.classes.includes(s.classLevel) ? s.classLevel : undefined,
      medium: next?.mediums.some((m) => m._id === s.medium) ? s.medium : undefined,
      stream: next?.streams.includes(s.stream ?? '') ? s.stream : undefined,
      jurisdiction: next?.category === 'state' ? undefined : s.jurisdiction,
    }));
  }

  const canContinue: Record<StepKey, boolean> = {
    board: Boolean(sel.board),
    state: true,
    class: Boolean(sel.classLevel),
    session: Boolean(sel.session),
    medium: Boolean(sel.medium),
    stream: Boolean(sel.stream),
  };

  async function finish() {
    setError('');
    setSaving(true);
    try {
      const { data } = await api.put<PublicUser>('/student/preferences', {
        board: sel.board,
        jurisdiction: board?.category === 'state' ? undefined : sel.jurisdiction || undefined,
        classLevel: sel.classLevel,
        session: sel.session,
        medium: sel.medium,
        stream: (sel.classLevel ?? 0) >= 11 ? sel.stream : undefined,
      });
      setUser(data);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiRequestError
          ? Object.values(err.fieldErrors)[0] ?? err.message
          : 'Something went wrong. Please try again.',
      );
    } finally {
      setSaving(false);
    }
  }

  const loading = boards.loading || states.loading || sessions.loading;
  const loadError = boards.error ?? states.error ?? sessions.error;

  return (
    <AuthShell wide title={STEP_TITLES[step].title} subtitle={STEP_TITLES[step].subtitle}>
      {/* progress */}
      <ol className="-mt-2 mb-6 flex items-center gap-1.5" aria-label={`Step ${stepIndex + 1} of ${steps.length}`}>
        {steps.map((s, i) => (
          <li
            key={s}
            className={cn('h-1.5 flex-1 rounded-full transition-colors', i < stepIndex ? 'bg-leaf-500' : i === stepIndex ? 'bg-brand-500' : 'bg-line')}
          />
        ))}
      </ol>

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
      ) : loadError ? (
        <ErrorState message={loadError.message} onRetry={() => (boards.reload(), states.reload(), sessions.reload())} />
      ) : (
        <div className="max-h-[52vh] overflow-y-auto px-1 py-1">
          {step === 'board' && (
            <div className="grid gap-3">
              {boards.data?.map((b) => (
                <ChoiceCard
                  key={b._id}
                  name="board"
                  value={b._id}
                  checked={sel.board === b._id}
                  onChange={chooseBoard}
                  size="lg"
                  icon={<span className="grid h-10 min-w-10 place-items-center rounded-lg border border-line bg-raised px-2 text-xs font-semibold text-fg">{b.abbreviation}</span>}
                  title={b.name}
                  description={b.availability === 'coming_soon' ? 'Content coming soon' : undefined}
                />
              ))}
              {!boards.data?.length && <Alert>No boards are available yet. Please check back soon.</Alert>}
            </div>
          )}

          {step === 'state' && (
            <div>
              <label htmlFor="state" className="mb-1.5 block text-sm font-medium text-fg">
                State or union territory
              </label>
              <select
                id="state"
                value={sel.jurisdiction ?? ''}
                onChange={(e) => setSel((s) => ({ ...s, jurisdiction: e.target.value || undefined }))}
                className="h-12 w-full rounded-xl border border-line bg-surface px-4 text-[15px] outline-none focus:border-brand-600 focus:ring-4 focus:ring-brand-100"
              >
                <option value="">Prefer not to say</option>
                {states.data
                  ?.filter((j) => j.type !== 'national')
                  .map((j) => (
                    <option key={j._id} value={j._id}>
                      {j.name}
                    </option>
                  ))}
              </select>
            </div>
          )}

          {step === 'class' && board && (
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
              {[...board.classes].sort((a, b) => a - b).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setSel((s) => ({ ...s, classLevel: c, stream: c >= 11 ? s.stream : undefined }))}
                  aria-pressed={sel.classLevel === c}
                  className={cn(
                    'flex h-20 flex-col items-center justify-center rounded-xl border transition-[border-color,background-color,box-shadow]',
                    sel.classLevel === c ? 'border-brand-600 bg-brand-50 ring-4 ring-brand-100' : 'border-line bg-surface hover:border-brand-200',
                  )}
                >
                  <span className="text-xs text-muted">Class</span>
                  <span className="text-2xl font-semibold text-fg">{c}</span>
                </button>
              ))}
            </div>
          )}

          {step === 'session' && (
            <div className="grid gap-3 sm:grid-cols-2">
              {sessions.data?.map((o) => (
                <ChoiceCard
                  key={o.label}
                  name="session"
                  value={o.label}
                  checked={sel.session === o.label}
                  onChange={(v) => setSel((s) => ({ ...s, session: v }))}
                  title={o.label}
                  description={o.isCurrent ? 'Current session' : 'Next session'}
                />
              ))}
            </div>
          )}

          {step === 'medium' && board && (
            <div className="grid gap-3 sm:grid-cols-2">
              {board.mediums.map((m) => (
                <ChoiceCard
                  key={m._id}
                  name="medium"
                  value={m._id}
                  checked={sel.medium === m._id}
                  onChange={(v) => setSel((s) => ({ ...s, medium: v }))}
                  title={m.name}
                  description={m.nativeName && m.nativeName !== m.name ? m.nativeName : undefined}
                />
              ))}
            </div>
          )}

          {step === 'stream' && board && (
            <div className="grid gap-3">
              {board.streams.map((st) => (
                <ChoiceCard
                  key={st}
                  name="stream"
                  value={st}
                  checked={sel.stream === st}
                  onChange={(v) => setSel((s) => ({ ...s, stream: v as Stream }))}
                  title={STREAM_INFO[st as Stream]?.title ?? st}
                  description={STREAM_INFO[st as Stream]?.description}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {error && (
        <Alert tone="error" className="mt-5">
          {error}
        </Alert>
      )}

      <div className="mt-7 flex items-center justify-between gap-3">
        <Button variant="ghost" onClick={() => setStepIndex((i) => Math.max(0, i - 1))} disabled={stepIndex === 0 || saving}>
          <ArrowLeft className="size-4" /> Back
        </Button>
        {isLast ? (
          <Button size="lg" onClick={finish} disabled={!canContinue[step] || saving}>
            {saving ? 'Saving…' : 'Finish setup'} <Check className="size-4" />
          </Button>
        ) : (
          <Button size="lg" onClick={() => setStepIndex((i) => i + 1)} disabled={!canContinue[step] || loading}>
            Continue <ArrowRight className="size-4" />
          </Button>
        )}
      </div>
    </AuthShell>
  );
}
