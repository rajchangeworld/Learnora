import { Types } from 'mongoose';
import { ApiError } from '../../lib/ApiError.js';
import { where } from '../../lib/where.js';
import { Chapter, Topic } from '../education/syllabus.model.js';
import { Subject } from '../education/subject.model.js';
import { Notification } from '../engagement/engagement.models.js';
import { isLocked } from '../learning/scope.js';
import { User } from '../users/user.model.js';
import { Question, Test, TestAttempt } from './exam.models.js';
import { gradeQuestion, summarise, type GradableQuestion, type Graded, type ResultStatus } from './grading.js';

/** Autosave and submission are accepted this long after the deadline (network delays). */
export const GRACE_MS = 30_000;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Doc = Record<string, any>;

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

async function loadTest(testId: string) {
  if (!Types.ObjectId.isValid(testId)) throw ApiError.badRequest('Invalid test id');
  const test = await Test.findOne(where({ _id: testId, 'workflow.status': 'published' })).lean();
  if (!test) throw ApiError.notFound('Test');
  return test;
}

/** Student-safe question payload: answers and explanations are never included. */
async function questionsForAttempt(attempt: Doc, test: Doc) {
  const qs = await Question.find({ _id: { $in: attempt.questionOrder } })
    .select('type stem options matchOptions marks negativeMarks')
    .lean();
  const byId = new Map(qs.map((q) => [String(q._id), q]));
  const overrides = new Map<string, Doc>(test.questions.map((tq: Doc) => [String(tq.question), tq]));
  return attempt.questionOrder.map((qid: Types.ObjectId, i: number) => {
    const q = byId.get(String(qid))!;
    const o = overrides.get(String(qid)) ?? {};
    return {
      _id: q._id,
      number: i + 1,
      type: q.type,
      stem: q.stem,
      options: q.options,
      matchOptions: q.matchOptions,
      marks: o.marks ?? q.marks,
      negativeMarks: o.negativeMarks ?? q.negativeMarks,
    };
  });
}

export async function attemptPayload(attempt: Doc, test: Doc) {
  return {
    attempt: {
      _id: attempt._id,
      status: attempt.status,
      startedAt: attempt.startedAt,
      deadlineAt: attempt.deadlineAt,
      responses: attempt.responses,
    },
    test: { _id: test._id, title: test.title, instructions: test.instructions, durationMinutes: test.durationMinutes, category: test.category },
    questions: await questionsForAttempt(attempt, test),
    serverNow: new Date(),
  };
}

export async function listTests(filter: { category?: string; subject?: string; chapter?: string; board?: string; classLevel?: number }, userId?: string) {
  const now = new Date();
  const f: Record<string, unknown> = {
    'workflow.status': 'published',
    $and: [
      { $or: [{ availableFrom: null }, { availableFrom: { $lte: now } }] },
      { $or: [{ availableUntil: null }, { availableUntil: { $gte: now } }] },
    ],
  };
  for (const [k, v] of Object.entries(filter)) if (v !== undefined) f[k] = v;
  const tests = await Test.find(where(f))
    .select('title description category durationMinutes questions board classLevel subject chapter scheduledDate access maxAttempts')
    .populate('subject', 'name')
    .populate('chapter', 'title')
    .sort({ updatedAt: -1 })
    .limit(100)
    .lean();
  const attempts = userId
    ? await TestAttempt.find({ user: userId, test: { $in: tests.map((t) => t._id) } }).select('test status result.percentage').lean()
    : [];
  return tests.map((t) => {
    const mine = attempts.filter((a) => String(a.test) === String(t._id));
    const best = Math.max(-1, ...mine.map((a) => a.result?.percentage ?? -1));
    return {
      ...t,
      questions: undefined,
      questionCount: t.questions.length,
      totalMarks: undefined,
      myAttempts: mine.length,
      inProgress: mine.some((a) => a.status === 'in_progress'),
      bestPercentage: best >= 0 ? best : null,
    };
  });
}

export async function getTestInfo(testId: string, userId?: string) {
  const test = await loadTest(testId);
  const qs = await Question.find({ _id: { $in: test.questions.map((q) => q.question) } }).select('marks negativeMarks type').lean();
  const marks = new Map(qs.map((q) => [String(q._id), q.marks]));
  const negative = new Map(qs.map((q) => [String(q._id), q.negativeMarks]));
  const totalMarks = test.questions.reduce((s, q) => s + (q.marks ?? marks.get(String(q.question)) ?? 0), 0);
  const attempts = userId
    ? await TestAttempt.find({ user: userId, test: test._id }).select('status startedAt submittedAt result.percentage result.obtainedMarks result.totalMarks pendingManualReview').sort({ createdAt: -1 }).lean()
    : [];
  return {
    _id: test._id,
    title: test.title,
    description: test.description,
    instructions: test.instructions,
    category: test.category,
    durationMinutes: test.durationMinutes,
    questionCount: test.questions.length,
    totalMarks,
    hasNegativeMarking: test.questions.some((q) => (q.negativeMarks ?? negative.get(String(q.question)) ?? 0) > 0),
    hasSubjective: qs.some((q) => q.type === 'short' || q.type === 'long'),
    maxAttempts: test.maxAttempts,
    access: test.access,
    attempts,
  };
}

export async function startAttempt(testId: string, userId: string) {
  const test = await loadTest(testId);
  const now = new Date();
  if (test.availableFrom && test.availableFrom > now) throw ApiError.badRequest('This test hasn’t opened yet.');
  if (test.availableUntil && test.availableUntil < now) throw ApiError.badRequest('This test has closed.');
  const user = await User.findById(userId).select('plan').lean();
  if (await isLocked(test.access, user?.plan)) throw ApiError.forbidden('This test is part of the premium plan.');

  // Resume an unfinished attempt instead of starting a second one.
  const open = await TestAttempt.findOne({ user: userId, test: test._id, status: 'in_progress' });
  if (open) {
    if (open.deadlineAt.getTime() + GRACE_MS > now.getTime()) return attemptPayload(open.toObject(), test);
    await finalizeAttempt(open, test, true);
  }

  if (test.maxAttempts > 0) {
    const used = await TestAttempt.countDocuments({ user: userId, test: test._id });
    if (used >= test.maxAttempts) throw ApiError.badRequest(`You’ve used all ${test.maxAttempts} attempt(s) for this test.`);
  }
  if (!test.questions.length) throw ApiError.badRequest('This test has no questions yet.');

  const order = test.questions.map((q) => q.question);
  const attempt = await TestAttempt.create({
    test: test._id,
    user: userId,
    startedAt: now,
    deadlineAt: new Date(now.getTime() + test.durationMinutes * 60_000),
    questionOrder: test.shuffleQuestions ? shuffle(order) : order,
    quizDate: test.category === 'daily' ? test.scheduledDate : undefined,
  });
  return attemptPayload(attempt.toObject(), test);
}

async function ownAttempt(attemptId: string, userId: string) {
  if (!Types.ObjectId.isValid(attemptId)) throw ApiError.badRequest('Invalid attempt id');
  const attempt = await TestAttempt.findById(attemptId);
  // Same 404 for "not yours" and "doesn't exist": no information leak.
  if (!attempt || String(attempt.user) !== userId) throw ApiError.notFound('Attempt');
  return attempt;
}

export async function resumeAttempt(attemptId: string, userId: string) {
  const attempt = await ownAttempt(attemptId, userId);
  const test = await Test.findById(attempt.test).lean();
  if (!test) throw ApiError.notFound('Test');
  if (attempt.status === 'in_progress' && attempt.deadlineAt.getTime() + GRACE_MS < Date.now()) {
    await finalizeAttempt(attempt, test, true);
  }
  return attemptPayload(attempt.toObject(), test);
}

export interface ResponseInput {
  question: string;
  value?: unknown;
  markedForReview?: boolean;
}

function mergeResponses(attempt: Doc, input: ResponseInput[]) {
  const allowed = new Set(attempt.questionOrder.map(String));
  const byQ = new Map<string, Doc>(attempt.responses.map((r: Doc) => [String(r.question), r]));
  const now = new Date();
  for (const r of input) {
    if (!allowed.has(r.question)) continue; // ignore questions not in this attempt
    byQ.set(r.question, { question: new Types.ObjectId(r.question), value: r.value ?? null, markedForReview: Boolean(r.markedForReview), savedAt: now });
  }
  return [...byQ.values()];
}

export async function saveResponses(attemptId: string, userId: string, responses: ResponseInput[]) {
  const attempt = await ownAttempt(attemptId, userId);
  if (attempt.status !== 'in_progress') throw ApiError.conflict('This test has already been submitted.');
  if (attempt.deadlineAt.getTime() + GRACE_MS < Date.now()) {
    const test = await Test.findById(attempt.test).lean();
    await finalizeAttempt(attempt, test!, true);
    throw ApiError.conflict('Time is up. Your saved answers were submitted.');
  }
  attempt.set('responses', mergeResponses(attempt.toObject(), responses));
  await attempt.save();
  return { savedAt: new Date(), count: attempt.responses.length };
}

async function gradables(test: Doc, questionIds: Types.ObjectId[]): Promise<GradableQuestion[]> {
  const qs = await Question.find({ _id: { $in: questionIds } }).select('+answer type marks negativeMarks topic chapter subject').lean();
  const [topics, chapters, subjects] = await Promise.all([
    Topic.find({ _id: { $in: qs.map((q) => q.topic).filter(Boolean) } }).select('title').lean(),
    Chapter.find({ _id: { $in: qs.map((q) => q.chapter).filter(Boolean) } }).select('title').lean(),
    Subject.find({ _id: { $in: qs.map((q) => q.subject).filter(Boolean) } }).select('name').lean(),
  ]);
  const label = (rows: { _id: unknown; title?: string; name?: string }[]) => new Map(rows.map((r) => [String(r._id), r.title ?? r.name ?? '']));
  const tl = label(topics);
  const cl = label(chapters);
  const sl = label(subjects);
  const byId = new Map(qs.map((q) => [String(q._id), q]));
  const overrides = new Map<string, Doc>(test.questions.map((tq: Doc) => [String(tq.question), tq]));
  return questionIds.map((qid) => {
    const q = byId.get(String(qid))!;
    const o = overrides.get(String(qid)) ?? {};
    return {
      id: String(qid),
      type: q.type,
      answer: q.answer,
      marks: o.marks ?? q.marks,
      negativeMarks: o.negativeMarks ?? q.negativeMarks,
      topic: q.topic ? String(q.topic) : undefined,
      topicLabel: q.topic ? tl.get(String(q.topic)) : undefined,
      chapter: q.chapter ? String(q.chapter) : undefined,
      chapterLabel: q.chapter ? cl.get(String(q.chapter)) : undefined,
      subject: q.subject ? String(q.subject) : undefined,
      subjectLabel: q.subject ? sl.get(String(q.subject)) : undefined,
    };
  });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function finalizeAttempt(attempt: any, test: Doc, auto: boolean) {
  const questions = await gradables(test, attempt.questionOrder);
  const responses = new Map<string, unknown>(attempt.responses.map((r: Doc) => [String(r.question), r.value]));
  const graded = questions.map((q) => gradeQuestion(q, responses.get(q.id)));
  const submittedAt = new Date(Math.min(Date.now(), attempt.deadlineAt.getTime() + GRACE_MS));
  const timeTakenSec = Math.round((Math.min(submittedAt.getTime(), attempt.deadlineAt.getTime()) - attempt.startedAt.getTime()) / 1000);
  attempt.set({
    status: auto ? 'auto_submitted' : 'submitted',
    submittedAt,
    questionResults: graded,
    result: summarise(questions, graded, Math.max(0, timeTakenSec)),
    pendingManualReview: graded.some((g) => g.status === 'pending'),
  });
  await attempt.save();
  return attempt;
}

export async function submitAttempt(attemptId: string, userId: string, finalResponses?: ResponseInput[]) {
  const attempt = await ownAttempt(attemptId, userId);
  if (attempt.status !== 'in_progress') return { attemptId: attempt._id, alreadySubmitted: true };
  const test = await Test.findById(attempt.test).lean();
  if (!test) throw ApiError.notFound('Test');
  const late = attempt.deadlineAt.getTime() + GRACE_MS < Date.now();
  if (finalResponses?.length && !late) attempt.set('responses', mergeResponses(attempt.toObject(), finalResponses));
  // Guard against double submission races: only one finalisation wins.
  const claimed = await TestAttempt.updateOne({ _id: attempt._id, status: 'in_progress' }, { $set: { status: 'submitted' } });
  if (claimed.modifiedCount === 0) return { attemptId: attempt._id, alreadySubmitted: true };
  attempt.set('status', 'in_progress');
  await finalizeAttempt(attempt, test, late);
  return { attemptId: attempt._id, alreadySubmitted: false };
}

export async function listMyAttempts(userId: string) {
  return TestAttempt.find({ user: userId, status: { $ne: 'in_progress' } })
    .select('test status startedAt submittedAt result.percentage result.obtainedMarks result.totalMarks pendingManualReview')
    .populate('test', 'title category')
    .sort({ submittedAt: -1 })
    .limit(100)
    .lean();
}

/** Full result with answers and explanations — only once the attempt is submitted. */
export async function getResult(attemptId: string, viewer: { userId: string; canEvaluate: boolean }) {
  if (!Types.ObjectId.isValid(attemptId)) throw ApiError.badRequest('Invalid attempt id');
  const attempt = await TestAttempt.findById(attemptId).populate('test', 'title category durationMinutes').populate('user', 'name').lean();
  if (!attempt) throw ApiError.notFound('Attempt');
  const ownerId = String((attempt.user as { _id?: unknown })?._id ?? attempt.user);
  if (ownerId !== viewer.userId && !viewer.canEvaluate) throw ApiError.notFound('Attempt');
  if (attempt.status === 'in_progress') throw ApiError.badRequest('Submit the test to see your result.');

  const qs = await Question.find({ _id: { $in: attempt.questionOrder } }).select('+answer +explanation type stem options matchOptions').lean();
  const byId = new Map(qs.map((q) => [String(q._id), q]));
  const responses = new Map(attempt.responses.map((r) => [String(r.question), r.value]));
  const results = new Map(attempt.questionResults.map((r) => [String(r.question), r]));
  return {
    _id: attempt._id,
    test: attempt.test,
    student: ownerId === viewer.userId ? undefined : attempt.user,
    status: attempt.status,
    startedAt: attempt.startedAt,
    submittedAt: attempt.submittedAt,
    result: attempt.result,
    pendingManualReview: attempt.pendingManualReview,
    questions: attempt.questionOrder.map((qid, i) => {
      const q = byId.get(String(qid));
      const r = results.get(String(qid));
      return {
        number: i + 1,
        _id: qid,
        type: q?.type,
        stem: q?.stem,
        options: q?.options,
        matchOptions: q?.matchOptions,
        correctAnswer: q?.answer,
        explanation: q?.explanation,
        response: responses.get(String(qid)) ?? null,
        status: r?.status,
        marksAwarded: r?.marksAwarded ?? 0,
        maxMarks: r?.maxMarks ?? 0,
        feedback: r?.feedback,
      };
    }),
  };
}

export async function pendingEvaluations() {
  return TestAttempt.find({ pendingManualReview: true })
    .select('test user submittedAt result.pending')
    .populate('test', 'title')
    .populate('user', 'name')
    .sort({ submittedAt: 1 })
    .limit(100)
    .lean();
}

export async function evaluateAttempt(attemptId: string, evaluations: { question: string; marks: number; feedback?: string }[], evaluatorId: string) {
  const attempt = await TestAttempt.findById(attemptId);
  if (!attempt) throw ApiError.notFound('Attempt');
  if (attempt.status === 'in_progress') throw ApiError.badRequest('The attempt hasn’t been submitted yet.');
  const test = await Test.findById(attempt.test).lean();
  const questions = await gradables(test!, attempt.questionOrder);

  const current = new Map<string, Doc>(attempt.toObject().questionResults.map((r: Doc) => [String(r.question), r]));
  for (const e of evaluations) {
    const r = current.get(e.question);
    if (!r) throw ApiError.badRequest('A question isn’t part of this attempt.');
    if (!['pending', 'correct', 'partial', 'incorrect'].includes(r.status) || !['short', 'long'].includes(questions.find((q) => q.id === e.question)?.type ?? '')) {
      throw ApiError.badRequest('Only written answers can be marked manually.');
    }
    if (e.marks < 0 || e.marks > r.maxMarks) throw ApiError.badRequest(`Marks must be between 0 and ${r.maxMarks}.`);
    const status: ResultStatus = e.marks === r.maxMarks ? 'correct' : e.marks > 0 ? 'partial' : 'incorrect';
    current.set(e.question, { ...r, status, marksAwarded: e.marks, feedback: e.feedback, evaluatedBy: new Types.ObjectId(evaluatorId) });
  }
  const graded = questions.map((q) => current.get(q.id) as Graded);
  attempt.set({
    questionResults: [...current.values()],
    result: summarise(questions, graded, attempt.result?.timeTakenSec ?? 0),
    pendingManualReview: graded.some((g) => g.status === 'pending'),
  });
  await attempt.save();
  if (!attempt.pendingManualReview) {
    await Notification.create({ user: attempt.user, type: 'system', title: 'Your answers have been checked', link: `/results/${attempt._id}` });
  }
  return { pendingManualReview: attempt.pendingManualReview, result: attempt.result };
}
