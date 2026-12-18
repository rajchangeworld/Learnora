/**
 * Pure grading functions — no database, fully unit-tested.
 * The server is the only place answers and scores are computed.
 */
import type { QuestionType } from './exam.models.js';

export type ResultStatus = 'correct' | 'incorrect' | 'partial' | 'unattempted' | 'pending';

export interface GradableQuestion {
  id: string;
  type: QuestionType;
  answer: unknown;
  marks: number;
  negativeMarks: number;
  topic?: string;
  topicLabel?: string;
  chapter?: string;
  chapterLabel?: string;
  subject?: string;
  subjectLabel?: string;
}

export interface Graded {
  question: string;
  status: ResultStatus;
  marksAwarded: number;
  maxMarks: number;
}

const norm = (s: unknown) => String(s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

export function isEmptyResponse(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  if (typeof value === 'string') return value.trim() === '';
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === 'object') return Object.keys(value as object).length === 0;
  return false;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function gradeQuestion(q: GradableQuestion, value: unknown): Graded {
  const base = { question: q.id, maxMarks: q.marks };
  if (q.type === 'short' || q.type === 'long') {
    return isEmptyResponse(value) ? { ...base, status: 'unattempted', marksAwarded: 0 } : { ...base, status: 'pending', marksAwarded: 0 };
  }
  if (isEmptyResponse(value)) return { ...base, status: 'unattempted', marksAwarded: 0 };

  const wrong = (): Graded => ({ ...base, status: 'incorrect', marksAwarded: -q.negativeMarks });
  const right = (): Graded => ({ ...base, status: 'correct', marksAwarded: q.marks });

  switch (q.type) {
    case 'single':
      return String(value) === String(q.answer) ? right() : wrong();
    case 'multiple': {
      const given = new Set((Array.isArray(value) ? value : [value]).map(String));
      const expected = new Set((Array.isArray(q.answer) ? q.answer : []).map(String));
      const same = given.size === expected.size && [...expected].every((a) => given.has(a));
      return same ? right() : wrong();
    }
    case 'true_false': {
      const v = typeof value === 'string' ? value === 'true' : Boolean(value);
      return v === Boolean(q.answer) ? right() : wrong();
    }
    case 'fill_blank': {
      const accepted = (Array.isArray(q.answer) ? q.answer : [q.answer]).map(norm);
      return accepted.includes(norm(value)) ? right() : wrong();
    }
    case 'numerical': {
      const spec = (q.answer ?? {}) as { value?: number; tolerance?: number };
      const n = typeof value === 'number' ? value : Number(String(value).trim());
      if (!Number.isFinite(n) || typeof spec.value !== 'number') return wrong();
      return Math.abs(n - spec.value) <= (spec.tolerance ?? 0) + 1e-9 ? right() : wrong();
    }
    case 'match': {
      const expected = (q.answer ?? {}) as Record<string, string>;
      const given = (typeof value === 'object' && value ? value : {}) as Record<string, string>;
      const keys = Object.keys(expected);
      if (!keys.length) return wrong();
      const hits = keys.filter((k) => String(given[k]) === String(expected[k])).length;
      if (hits === keys.length) return right();
      if (hits === 0) return wrong();
      // Partial credit for matching, no negative marking.
      return { ...base, status: 'partial', marksAwarded: round2((q.marks * hits) / keys.length) };
    }
    default:
      return wrong();
  }
}

interface GroupAcc {
  key: string;
  label: string;
  total: number;
  obtained: number;
  correct: number;
  attempted: number;
  count: number;
}

function addTo(map: Map<string, GroupAcc>, key: string | undefined, label: string | undefined, g: Graded) {
  if (!key) return;
  const acc = map.get(key) ?? { key, label: label ?? key, total: 0, obtained: 0, correct: 0, attempted: 0, count: 0 };
  acc.total += g.maxMarks;
  acc.obtained = round2(acc.obtained + g.marksAwarded);
  acc.count += 1;
  if (g.status === 'correct') acc.correct += 1;
  if (g.status !== 'unattempted') acc.attempted += 1;
  map.set(key, acc);
}

export function summarise(questions: GradableQuestion[], graded: Graded[], timeTakenSec: number) {
  const byTopic = new Map<string, GroupAcc>();
  const byChapter = new Map<string, GroupAcc>();
  const bySubject = new Map<string, GroupAcc>();
  const counts = { correct: 0, incorrect: 0, partial: 0, unattempted: 0, pending: 0 };
  let total = 0;
  let obtained = 0;

  graded.forEach((g, i) => {
    const q = questions[i]!;
    counts[g.status] += 1;
    total += g.maxMarks;
    obtained += g.marksAwarded;
    addTo(byTopic, q.topic, q.topicLabel, g);
    addTo(byChapter, q.chapter, q.chapterLabel, g);
    addTo(bySubject, q.subject, q.subjectLabel, g);
  });

  obtained = round2(obtained);
  return {
    totalMarks: round2(total),
    obtainedMarks: obtained,
    percentage: total > 0 ? round2(Math.max(0, (obtained / total) * 100)) : 0,
    ...counts,
    timeTakenSec,
    byTopic: [...byTopic.values()],
    byChapter: [...byChapter.values()],
    bySubject: [...bySubject.values()],
  };
}

/** Topics under 50% (with at least one attempt) are weak; 80%+ are strong. */
export function classifyTopics(groups: { key: string; label: string; total: number; obtained: number; attempted: number }[]) {
  const scored = groups
    .filter((g) => g.total > 0 && g.attempted > 0)
    .map((g) => ({ ...g, pct: round2(Math.max(0, (g.obtained / g.total) * 100)) }));
  return {
    weak: scored.filter((g) => g.pct < 50).sort((a, b) => a.pct - b.pct),
    strong: scored.filter((g) => g.pct >= 80).sort((a, b) => b.pct - a.pct),
  };
}

/** Consecutive-day streak ending today (or yesterday, if today isn't done yet). Days are YYYY-MM-DD. */
export function computeStreak(days: string[], today: string): number {
  const set = new Set(days);
  const prev = (d: string) => {
    const t = new Date(`${d}T00:00:00Z`);
    t.setUTCDate(t.getUTCDate() - 1);
    return t.toISOString().slice(0, 10);
  };
  let cursor = set.has(today) ? today : prev(today);
  let streak = 0;
  while (set.has(cursor)) {
    streak += 1;
    cursor = prev(cursor);
  }
  return streak;
}

/** Today's date in India (YYYY-MM-DD), independent of server timezone. */
export function istDay(date = new Date()): string {
  return new Date(date.getTime() + 330 * 60 * 1000).toISOString().slice(0, 10);
}
