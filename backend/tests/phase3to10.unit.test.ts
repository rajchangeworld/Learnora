import { describe, expect, it } from 'vitest';
import { csvToObjects, parseCsv } from '../src/lib/csv.js';
import { TRANSITION_PERMISSION } from '../src/lib/crud.js';
import { detectFileType } from '../src/lib/storage.js';
import { classifyTopics, computeStreak, gradeQuestion, isEmptyResponse, istDay, summarise, type GradableQuestion } from '../src/modules/exams/grading.js';
import { parseYouTubeId, slugify, validateQuestionShape } from '../src/modules/exams/questionRules.js';
import { hasPermission } from '../src/modules/users/permissions.js';

const q = (over: Partial<GradableQuestion>): GradableQuestion => ({ id: 'q', type: 'single', answer: 'b', marks: 4, negativeMarks: 1, ...over });

describe('grading', () => {
  it('single choice with negative marking', () => {
    expect(gradeQuestion(q({}), 'b')).toMatchObject({ status: 'correct', marksAwarded: 4 });
    expect(gradeQuestion(q({}), 'a')).toMatchObject({ status: 'incorrect', marksAwarded: -1 });
    expect(gradeQuestion(q({}), null)).toMatchObject({ status: 'unattempted', marksAwarded: 0 });
  });

  it('multiple choice is all-or-nothing and order-independent', () => {
    const m = q({ type: 'multiple', answer: ['a', 'c'] });
    expect(gradeQuestion(m, ['c', 'a']).status).toBe('correct');
    expect(gradeQuestion(m, ['a']).status).toBe('incorrect');
    expect(gradeQuestion(m, ['a', 'b', 'c']).status).toBe('incorrect');
  });

  it('true/false accepts booleans and strings', () => {
    const t = q({ type: 'true_false', answer: false });
    expect(gradeQuestion(t, false).status).toBe('correct');
    expect(gradeQuestion(t, 'false').status).toBe('correct');
    expect(gradeQuestion(t, true).status).toBe('incorrect');
  });

  it('fill in the blank ignores case and extra spaces', () => {
    const f = q({ type: 'fill_blank', answer: ['Photosynthesis', 'photo synthesis'] });
    expect(gradeQuestion(f, '  PHOTOSYNTHESIS ').status).toBe('correct');
    expect(gradeQuestion(f, 'photo   synthesis').status).toBe('correct');
    expect(gradeQuestion(f, 'respiration').status).toBe('incorrect');
  });

  it('numerical answers respect tolerance', () => {
    const n = q({ type: 'numerical', answer: { value: 9.8, tolerance: 0.1 } });
    expect(gradeQuestion(n, 9.85).status).toBe('correct');
    expect(gradeQuestion(n, '9.7').status).toBe('correct');
    expect(gradeQuestion(n, 10).status).toBe('incorrect');
    expect(gradeQuestion(n, 'abc').status).toBe('incorrect');
  });

  it('match gives partial credit without negatives', () => {
    const m = q({ type: 'match', answer: { a: '2', b: '1', c: '3', d: '4' } });
    expect(gradeQuestion(m, { a: '2', b: '1', c: '3', d: '4' }).status).toBe('correct');
    expect(gradeQuestion(m, { a: '2', b: '1', c: '4', d: '3' })).toMatchObject({ status: 'partial', marksAwarded: 2 });
    expect(gradeQuestion(m, { a: '1', b: '2', c: '4', d: '3' })).toMatchObject({ status: 'incorrect', marksAwarded: -1 });
  });

  it('written answers wait for a teacher', () => {
    expect(gradeQuestion(q({ type: 'long', answer: 'model' }), 'my essay').status).toBe('pending');
    expect(gradeQuestion(q({ type: 'short' }), '').status).toBe('unattempted');
  });

  it('summarises totals, percentage floor and topic groups', () => {
    const qs = [
      q({ id: '1', topic: 't1', topicLabel: 'Acids' }),
      q({ id: '2', topic: 't1', topicLabel: 'Acids' }),
      q({ id: '3', topic: 't2', topicLabel: 'Bases', type: 'long' }),
    ];
    const graded = [gradeQuestion(qs[0]!, 'b'), gradeQuestion(qs[1]!, 'a'), gradeQuestion(qs[2]!, 'text')];
    const s = summarise(qs, graded, 120);
    expect(s).toMatchObject({ totalMarks: 12, obtainedMarks: 3, percentage: 25, correct: 1, incorrect: 1, pending: 1, timeTakenSec: 120 });
    expect(s.byTopic).toEqual([
      expect.objectContaining({ key: 't1', label: 'Acids', total: 8, obtained: 3, correct: 1 }),
      expect.objectContaining({ key: 't2', total: 4, obtained: 0 }),
    ]);
    const allWrong = summarise([qs[0]!], [gradeQuestion(qs[0]!, 'a')], 0);
    expect(allWrong.obtainedMarks).toBe(-1);
    expect(allWrong.percentage).toBe(0);
  });

  it('empty detection', () => {
    expect([undefined, null, '', '  ', [], {}].every(isEmptyResponse)).toBe(true);
    expect([0, false, 'a', ['a'], { a: 1 }].some(isEmptyResponse)).toBe(false);
  });

  it('classifies weak and strong topics', () => {
    const r = classifyTopics([
      { key: 'a', label: 'A', total: 10, obtained: 3, attempted: 2 },
      { key: 'b', label: 'B', total: 10, obtained: 9, attempted: 2 },
      { key: 'c', label: 'C', total: 10, obtained: 0, attempted: 0 },
    ]);
    expect(r.weak.map((x) => x.key)).toEqual(['a']);
    expect(r.strong.map((x) => x.key)).toEqual(['b']);
  });
});

describe('daily quiz streaks', () => {
  it('counts consecutive days ending today or yesterday', () => {
    expect(computeStreak(['2026-12-16', '2026-12-17', '2026-12-18'], '2026-12-18')).toBe(3);
    expect(computeStreak(['2026-12-16', '2026-12-17'], '2026-12-18')).toBe(2);
    expect(computeStreak(['2026-12-15', '2026-12-17'], '2026-12-18')).toBe(1);
    expect(computeStreak(['2026-12-10'], '2026-12-18')).toBe(0);
    expect(computeStreak(['2026-12-31', '2027-01-01'], '2027-01-01')).toBe(2);
  });

  it('uses India time for "today"', () => {
    expect(istDay(new Date('2026-12-18T20:00:00Z'))).toBe('2026-12-19');
    expect(istDay(new Date('2026-12-18T18:00:00Z'))).toBe('2026-12-18');
  });
});

describe('question rules', () => {
  it('validates answers per type', () => {
    const opts = [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }];
    expect(validateQuestionShape({ type: 'single', options: opts, answer: 'b' })).toEqual([]);
    expect(validateQuestionShape({ type: 'single', options: opts, answer: 'z' }).map((i) => i.path)).toEqual(['answer']);
    expect(validateQuestionShape({ type: 'multiple', options: opts, answer: [] }).map((i) => i.path)).toEqual(['answer']);
    expect(validateQuestionShape({ type: 'true_false', answer: 'yes' }).map((i) => i.path)).toEqual(['answer']);
    expect(validateQuestionShape({ type: 'numerical', answer: { value: 3, tolerance: -1 } }).map((i) => i.path)).toEqual(['answer']);
    expect(validateQuestionShape({ type: 'match', options: opts, matchOptions: [{ id: '1', text: 'x' }, { id: '2', text: 'y' }], answer: { a: '1', b: '2' } })).toEqual([]);
    expect(validateQuestionShape({ type: 'single', options: [{ id: 'a', text: 'A' }, { id: 'a', text: 'B' }], answer: 'a' }).map((i) => i.path)).toContain('options');
  });

  it('extracts YouTube ids safely', () => {
    expect(parseYouTubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1')).toBe('dQw4w9WgXcQ');
    expect(parseYouTubeId('https://youtu.be/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(parseYouTubeId('https://www.youtube.com/embed/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(parseYouTubeId('dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(parseYouTubeId('https://evil.example.com/watch?v=dQw4w9WgXcQ')).toBeNull();
    expect(parseYouTubeId('javascript:alert(1)')).toBeNull();
  });

  it('slugifies titles', () => {
    expect(slugify('Acids, Bases & Salts')).toBe('acids-bases-and-salts');
    expect(slugify('रसायन')).toBe('chapter');
  });
});

describe('publishing permissions', () => {
  it('only reviewers verify and only publishers publish', () => {
    expect(TRANSITION_PERMISSION.verified).toBe('content:verify');
    expect(TRANSITION_PERMISSION.published).toBe('content:publish');
    expect(hasPermission('content_editor', TRANSITION_PERMISSION.published)).toBe(false);
    expect(hasPermission('reviewer', TRANSITION_PERMISSION.published)).toBe(false);
    expect(hasPermission('reviewer', TRANSITION_PERMISSION.verified)).toBe(true);
    expect(hasPermission('student', TRANSITION_PERMISSION.under_review)).toBe(false);
    expect(hasPermission('teacher', 'attempts:evaluate')).toBe(true);
    expect(hasPermission('student', 'attempts:evaluate')).toBe(false);
  });
});

describe('CSV', () => {
  it('handles quotes, commas, newlines and BOM', () => {
    const rows = parseCsv('\uFEFFa,b\r\n"x, y","he said ""hi"""\n"multi\nline",2\n\n');
    expect(rows).toEqual([['a', 'b'], ['x, y', 'he said "hi"'], ['multi\nline', '2']]);
  });
  it('maps rows to lower-cased headers', () => {
    expect(csvToObjects('Name,ClassLevel\nScience,10')).toEqual([{ name: 'Science', classlevel: '10' }]);
  });
});

describe('upload type detection', () => {
  it('trusts file bytes, not names', () => {
    expect(detectFileType(Buffer.from('%PDF-1.7\n...'))?.mime).toBe('application/pdf');
    expect(detectFileType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))?.ext).toBe('png');
    expect(detectFileType(Buffer.from('<script>alert(1)</script>'))).toBeNull();
    expect(detectFileType(Buffer.from('MZ\x90\x00'))).toBeNull();
  });
});
