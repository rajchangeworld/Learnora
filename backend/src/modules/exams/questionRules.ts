/** Pure validation of a question's options/answer for its type. */
import type { QuestionType } from './exam.models.js';

interface Opt {
  id: string;
  text: string;
}
export interface QuestionShape {
  type: QuestionType;
  options?: Opt[];
  matchOptions?: Opt[];
  answer?: unknown;
}

export function validateQuestionShape(q: QuestionShape): { path: string; message: string }[] {
  const issues: { path: string; message: string }[] = [];
  const opts = q.options ?? [];
  const ids = new Set(opts.map((o) => o.id));
  if (ids.size !== opts.length) issues.push({ path: 'options', message: 'Option ids must be unique' });

  switch (q.type) {
    case 'single':
      if (opts.length < 2) issues.push({ path: 'options', message: 'Add at least two options' });
      if (typeof q.answer !== 'string' || !ids.has(q.answer)) issues.push({ path: 'answer', message: 'Pick the correct option' });
      break;
    case 'multiple':
      if (opts.length < 2) issues.push({ path: 'options', message: 'Add at least two options' });
      if (!Array.isArray(q.answer) || q.answer.length === 0 || !q.answer.every((a) => ids.has(String(a)))) {
        issues.push({ path: 'answer', message: 'Pick one or more correct options' });
      }
      break;
    case 'true_false':
      if (typeof q.answer !== 'boolean') issues.push({ path: 'answer', message: 'Answer must be true or false' });
      break;
    case 'fill_blank':
      if (!Array.isArray(q.answer) || !q.answer.length || !q.answer.every((a) => typeof a === 'string' && a.trim())) {
        issues.push({ path: 'answer', message: 'Give at least one accepted answer' });
      }
      break;
    case 'numerical': {
      const a = q.answer as { value?: unknown; tolerance?: unknown } | undefined;
      if (!a || typeof a.value !== 'number' || !Number.isFinite(a.value)) issues.push({ path: 'answer', message: 'Give the numeric answer' });
      if (a?.tolerance !== undefined && (typeof a.tolerance !== 'number' || a.tolerance < 0)) {
        issues.push({ path: 'answer', message: 'Tolerance must be zero or more' });
      }
      break;
    }
    case 'match': {
      const right = new Set((q.matchOptions ?? []).map((o) => o.id));
      const a = (q.answer ?? {}) as Record<string, unknown>;
      if (opts.length < 2 || right.size < 2) issues.push({ path: 'options', message: 'Add at least two items in each column' });
      if (!opts.every((o) => right.has(String(a[o.id])))) issues.push({ path: 'answer', message: 'Match every left item to a right item' });
      break;
    }
    case 'short':
    case 'long':
      if (q.answer !== undefined && typeof q.answer !== 'string') issues.push({ path: 'answer', message: 'Model answer must be text' });
      break;
  }
  return issues;
}

/** Extracts an 11-char YouTube id from a URL or returns the id itself. */
export function parseYouTubeId(input: string): string | null {
  const s = input.trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  try {
    const u = new URL(s);
    const host = u.hostname.replace(/^www\.|^m\./, '');
    if (host === 'youtu.be') return /^[\w-]{11}$/.test(u.pathname.slice(1)) ? u.pathname.slice(1) : null;
    if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      const v = u.searchParams.get('v');
      if (v && /^[\w-]{11}$/.test(v)) return v;
      const m = /^\/(?:embed|shorts|live)\/([\w-]{11})/.exec(u.pathname);
      return m ? m[1]! : null;
    }
  } catch {
    /* not a URL */
  }
  return null;
}

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100) || 'chapter';
}
