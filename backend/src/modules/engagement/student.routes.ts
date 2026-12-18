/**
 * Signed-in student features: dashboard, syllabus tracker, bookmarks, study
 * planner, analytics, notifications, daily quiz and doubts.
 * Every query is scoped to the caller's own user id.
 */
import { Router } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { ApiError } from '../../lib/ApiError.js';
import { isoDay } from '../../lib/zod.js';
import { where } from '../../lib/where.js';
import { getAuth, requireAuth } from '../../middleware/auth.js';
import { getValidated, validate } from '../../middleware/validate.js';
import { BOOKMARK_TYPES, Bookmark, ChapterProgress, PROGRESS_STATUSES, StudyMaterial, Video } from '../content/content.models.js';
import { Chapter, SyllabusVersion } from '../education/syllabus.model.js';
import { Subject } from '../education/subject.model.js';
import { Question, Test, TestAttempt } from '../exams/exam.models.js';
import { classifyTopics, computeStreak, istDay } from '../exams/grading.js';
import { listTests } from '../exams/exam.service.js';
import { getStudentScope, publishedChapterIds } from '../learning/scope.js';
import { Announcement } from '../news/announcement.model.js';
import { QuestionPaper } from '../papers/paper.model.js';
import { hasPermission } from '../users/permissions.js';
import { User } from '../users/user.model.js';
import { Doubt, Notification, StudyTask } from './engagement.models.js';

const id = z.string().regex(/^[a-f\d]{24}$/i, 'Must be a valid id');
const PUBLISHED = { 'workflow.status': 'published' } as const;

export const studentRouter = Router();
studentRouter.use(['/student', '/notifications', '/doubts'], requireAuth, (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

// ── Syllabus tracker ─────────────────────────────────────
async function syllabusProgress(userId: string) {
  const scope = await getStudentScope(userId);
  const [syllabi, chapters] = await Promise.all([
    SyllabusVersion.find({ _id: { $in: scope.syllabusIds } }).select('subject').populate('subject', 'name').lean(),
    Chapter.find(where({ syllabusVersion: { $in: scope.syllabusIds }, ...PUBLISHED })).select('title syllabusVersion order').sort({ order: 1 }).lean(),
  ]);
  const progress = await ChapterProgress.find({ user: userId, chapter: { $in: chapters.map((c) => c._id) } }).select('chapter status').lean();
  const status = new Map(progress.map((p) => [String(p.chapter), p.status]));
  const subjects = syllabi.map((sv) => {
    const list = chapters.filter((c) => String(c.syllabusVersion) === String(sv._id));
    const completed = list.filter((c) => status.get(String(c._id)) === 'completed').length;
    const inProgress = list.filter((c) => status.get(String(c._id)) === 'in_progress').length;
    return {
      subject: sv.subject,
      total: list.length,
      completed,
      inProgress,
      remaining: list.length - completed - inProgress,
      percentage: list.length ? Math.round((completed / list.length) * 100) : 0,
      chapters: list.map((c) => ({ _id: c._id, title: c.title, status: status.get(String(c._id)) ?? 'not_started' })),
    };
  });
  const total = chapters.length;
  const completed = subjects.reduce((s, x) => s + x.completed, 0);
  const inProgress = subjects.reduce((s, x) => s + x.inProgress, 0);
  return { scope, total, completed, inProgress, remaining: total - completed - inProgress, percentage: total ? Math.round((completed / total) * 100) : 0, subjects };
}

studentRouter.get('/student/progress', async (_req, res) => {
  const { scope: _scope, ...data } = await syllabusProgress(getAuth(res).userId);
  res.json({ data });
});

studentRouter.put(
  '/student/progress/:chapterId',
  validate({ params: z.object({ chapterId: id }), body: z.object({ status: z.enum(PROGRESS_STATUSES) }) }),
  async (req, res) => {
    const { userId } = getAuth(res);
    const { status } = getValidated<{ status: (typeof PROGRESS_STATUSES)[number] }>(res, 'body');
    const chapter = await Chapter.exists(where({ _id: String(req.params.chapterId), ...PUBLISHED }));
    if (!chapter) throw ApiError.notFound('Chapter');
    const data = await ChapterProgress.findOneAndUpdate(
      { user: userId, chapter: String(req.params.chapterId) },
      { status, lastViewedAt: new Date(), completedAt: status === 'completed' ? new Date() : undefined },
      { upsert: true, new: true },
    ).lean();
    res.json({ data });
  },
);

// ── Dashboard ────────────────────────────────────────────
studentRouter.get('/student/dashboard', async (_req, res) => {
  const { userId } = getAuth(res);
  const user = await User.findById(userId).select('preferences dailyGoalMinutes').lean();
  if (!user?.preferences?.board) throw ApiError.badRequest('Finish setting up your board and class first.');
  const progress = await syllabusProgress(userId);
  const { scope } = progress;
  const chapterIds = await publishedChapterIds(scope.syllabusIds);
  const today = istDay();
  const since = new Date(Date.now() - 56 * 24 * 3600 * 1000);

  const [continueLearning, bookmarks, recentResults, upcomingTests, news, videos, tasks, activity] = await Promise.all([
    ChapterProgress.find({ user: userId, status: 'in_progress' }).sort({ lastViewedAt: -1 }).limit(4).populate('chapter', 'title').lean(),
    Bookmark.find({ user: userId }).sort({ createdAt: -1 }).limit(5).lean(),
    TestAttempt.find({ user: userId, status: { $ne: 'in_progress' } })
      .sort({ submittedAt: -1 })
      .limit(5)
      .select('test result.percentage result.obtainedMarks result.totalMarks submittedAt pendingManualReview')
      .populate('test', 'title')
      .lean(),
    listTests({ board: String(scope.board), classLevel: scope.classLevel }, userId).then((t) => t.filter((x) => !x.myAttempts).slice(0, 4)),
    Announcement.find(where({ ...PUBLISHED, $or: [{ board: scope.board }, { board: null }] })).select('title category publishedAt').sort({ publishedAt: -1 }).limit(4).lean(),
    Video.find(where({ ...PUBLISHED, $or: [{ chapter: { $in: chapterIds } }, { subject: { $in: scope.subjectIds } }] })).select('youtubeId title').sort({ updatedAt: -1 }).limit(4).lean(),
    StudyTask.find({ user: userId, date: today }).sort({ done: 1, createdAt: 1 }).lean(),
    // Weekly activity: chapters completed and tests taken over the last 8 weeks.
    Promise.all([
      ChapterProgress.find({ user: userId, completedAt: { $gte: since } }).select('completedAt').lean(),
      TestAttempt.find({ user: userId, submittedAt: { $gte: since } }).select('submittedAt').lean(),
    ]),
  ]);

  const weeks = Array.from({ length: 8 }, (_, i) => {
    const start = new Date(Date.now() - (7 - i) * 7 * 24 * 3600 * 1000);
    return { label: istDay(start).slice(5), start: start.getTime() - 7 * 24 * 3600 * 1000, end: start.getTime(), chapters: 0, tests: 0 };
  });
  const bucket = (d?: Date | null) => (d ? weeks.find((w) => d.getTime() > w.start && d.getTime() <= w.end) : undefined);
  for (const p of activity[0]) {
    const w = bucket(p.completedAt);
    if (w) w.chapters += 1;
  }
  for (const a of activity[1]) {
    const w = bucket(a.submittedAt);
    if (w) w.tests += 1;
  }

  const minutesPlanned = tasks.reduce((s, t) => s + (t.minutes ?? 0), 0);
  const minutesDone = tasks.filter((t) => t.done).reduce((s, t) => s + (t.minutes ?? 0), 0);

  res.json({
    data: {
      syllabus: { total: progress.total, completed: progress.completed, inProgress: progress.inProgress, remaining: progress.remaining, percentage: progress.percentage },
      subjects: progress.subjects.map((s) => ({ subject: s.subject, total: s.total, completed: s.completed, percentage: s.percentage })),
      subjectCount: scope.subjectIds.length,
      hasPublishedContent: scope.syllabusIds.length > 0,
      continueLearning,
      bookmarks,
      recentResults,
      upcomingTests,
      news,
      videos,
      dailyTarget: { goalMinutes: user.dailyGoalMinutes ?? 60, plannedMinutes: minutesPlanned, doneMinutes: minutesDone, tasks },
      activity: weeks.map(({ label, chapters, tests }) => ({ label, chapters, tests })),
    },
  });
});

// ── Bookmarks ────────────────────────────────────────────
const MODEL_FOR = {
  chapter: { model: Chapter, field: 'title' },
  material: { model: StudyMaterial, field: 'title' },
  video: { model: Video, field: 'title' },
  paper: { model: QuestionPaper, field: 'title' },
  question: { model: Question, field: 'stem' },
} as const;

studentRouter.get('/student/bookmarks', async (req, res) => {
  const type = typeof req.query.type === 'string' && (BOOKMARK_TYPES as readonly string[]).includes(req.query.type) ? req.query.type : undefined;
  const data = await Bookmark.find(where({ user: getAuth(res).userId, ...(type ? { targetType: type } : {}) })).sort({ createdAt: -1 }).limit(200).lean();
  res.json({ data });
});

const bookmarkBody = z.object({ targetType: z.enum(BOOKMARK_TYPES), targetId: id });
studentRouter.post('/student/bookmarks', validate({ body: bookmarkBody }), async (_req, res) => {
  const { userId } = getAuth(res);
  const { targetType, targetId } = getValidated<z.infer<typeof bookmarkBody>>(res, 'body');
  const { model, field } = MODEL_FOR[targetType];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const target = await (model as any).findOne({ _id: targetId, 'workflow.status': 'published' }).select(field).lean();
  if (!target) throw ApiError.notFound('Item');
  const data = await Bookmark.findOneAndUpdate(
    { user: userId, targetType, targetId },
    { $setOnInsert: { title: String(target[field]).slice(0, 200) } },
    { upsert: true, new: true },
  ).lean();
  res.status(201).json({ data });
});

studentRouter.delete('/student/bookmarks', validate({ body: bookmarkBody }), async (_req, res) => {
  const { targetType, targetId } = getValidated<z.infer<typeof bookmarkBody>>(res, 'body');
  await Bookmark.deleteOne({ user: getAuth(res).userId, targetType, targetId });
  res.status(204).end();
});

// ── Study planner ────────────────────────────────────────
const tasksQuery = z.object({ from: isoDay, to: isoDay });
studentRouter.get('/student/study-plan', validate({ query: tasksQuery }), async (_req, res) => {
  const { from, to } = getValidated<z.infer<typeof tasksQuery>>(res, 'query');
  const data = await StudyTask.find({ user: getAuth(res).userId, date: { $gte: from, $lte: to } })
    .populate('subject', 'name')
    .populate('chapter', 'title')
    .sort({ date: 1, done: 1, createdAt: 1 })
    .limit(500)
    .lean();
  res.json({ data });
});

const taskBody = z.object({
  title: z.string().trim().min(1).max(200),
  date: isoDay,
  subject: id.optional().or(z.literal('').transform(() => undefined)),
  chapter: id.optional().or(z.literal('').transform(() => undefined)),
  minutes: z.coerce.number().int().min(0).max(720).optional(),
  done: z.boolean().optional(),
});
studentRouter.post('/student/study-plan/tasks', validate({ body: taskBody }), async (_req, res) => {
  const body = getValidated<z.infer<typeof taskBody>>(res, 'body');
  const data = await StudyTask.create({ ...body, user: getAuth(res).userId, doneAt: body.done ? new Date() : undefined });
  res.status(201).json({ data });
});
studentRouter.patch('/student/study-plan/tasks/:id', validate({ params: z.object({ id }), body: taskBody.partial() }), async (req, res) => {
  const body = getValidated<Partial<z.infer<typeof taskBody>>>(res, 'body');
  const data = await StudyTask.findOneAndUpdate(
    { _id: String(req.params.id), user: getAuth(res).userId },
    { ...body, ...(body.done !== undefined ? { doneAt: body.done ? new Date() : null } : {}) },
    { new: true },
  ).lean();
  if (!data) throw ApiError.notFound('Task');
  res.json({ data });
});
studentRouter.delete('/student/study-plan/tasks/:id', validate({ params: z.object({ id }) }), async (req, res) => {
  await StudyTask.deleteOne({ _id: String(req.params.id), user: getAuth(res).userId });
  res.status(204).end();
});
studentRouter.put('/student/daily-goal', validate({ body: z.object({ minutes: z.coerce.number().int().min(0).max(720) }) }), async (_req, res) => {
  const { minutes } = getValidated<{ minutes: number }>(res, 'body');
  await User.updateOne({ _id: getAuth(res).userId }, { dailyGoalMinutes: minutes });
  res.json({ data: { minutes } });
});

// ── Performance analytics ────────────────────────────────
studentRouter.get('/student/analytics', async (_req, res) => {
  const attempts = await TestAttempt.find({ user: getAuth(res).userId, status: { $ne: 'in_progress' } })
    .select('test submittedAt result')
    .populate('test', 'title category')
    .sort({ submittedAt: 1 })
    .limit(500)
    .lean();
  const merge = (key: 'byTopic' | 'byChapter' | 'bySubject') => {
    const map = new Map<string, { key: string; label: string; total: number; obtained: number; attempted: number; correct: number; count: number }>();
    for (const a of attempts)
      for (const g of a.result?.[key] ?? []) {
        if (!g.key) continue;
        const acc = map.get(g.key) ?? { key: g.key, label: g.label ?? '', total: 0, obtained: 0, attempted: 0, correct: 0, count: 0 };
        acc.total += g.total ?? 0;
        acc.obtained += g.obtained ?? 0;
        acc.attempted += g.attempted ?? 0;
        acc.correct += g.correct ?? 0;
        acc.count += g.count ?? 0;
        map.set(g.key, acc);
      }
    return [...map.values()];
  };
  const topics = merge('byTopic');
  const objective = attempts.reduce(
    (s, a) => ({ correct: s.correct + (a.result?.correct ?? 0), attempted: s.attempted + (a.result?.correct ?? 0) + (a.result?.incorrect ?? 0) + (a.result?.partial ?? 0) }),
    { correct: 0, attempted: 0 },
  );
  const pcts = attempts.map((a) => a.result?.percentage ?? 0);
  res.json({
    data: {
      testsTaken: attempts.length,
      averagePercentage: pcts.length ? Math.round((pcts.reduce((a, b) => a + b, 0) / pcts.length) * 10) / 10 : null,
      bestPercentage: pcts.length ? Math.max(...pcts) : null,
      accuracy: objective.attempted ? Math.round((objective.correct / objective.attempted) * 1000) / 10 : null,
      progression: attempts.map((a) => ({
        attemptId: a._id,
        title: (a.test as { title?: string } | null)?.title ?? 'Test',
        date: a.submittedAt,
        percentage: a.result?.percentage ?? 0,
      })),
      ...classifyTopics(topics),
      subjects: merge('bySubject').map((s) => ({ ...s, pct: s.total ? Math.round((Math.max(0, s.obtained) / s.total) * 1000) / 10 : 0 })),
    },
  });
});

// ── Daily quiz ───────────────────────────────────────────
studentRouter.get('/student/daily-quiz', async (_req, res) => {
  const { userId } = getAuth(res);
  const scope = await getStudentScope(userId);
  const today = istDay();
  const test = await Test.findOne(
    where({ ...PUBLISHED, category: 'daily', scheduledDate: today, $and: [{ $or: [{ board: scope.board }, { board: null }] }, { $or: [{ classLevel: scope.classLevel }, { classLevel: null }] }] }),
  )
    .select('title durationMinutes questions')
    .lean();
  const days = await TestAttempt.distinct('quizDate', { user: userId, status: { $ne: 'in_progress' }, quizDate: { $ne: null } });
  const attempt = test
    ? await TestAttempt.findOne({ user: userId, test: test._id }).select('status result.percentage').sort({ createdAt: -1 }).lean()
    : null;
  res.json({
    data: {
      today,
      quiz: test ? { _id: test._id, title: test.title, durationMinutes: test.durationMinutes, questionCount: test.questions.length } : null,
      attempt,
      streak: computeStreak(days.filter(Boolean) as string[], today),
      totalDays: days.length,
    },
  });
});

// ── Notifications ────────────────────────────────────────
async function notificationFilter(userId: string) {
  const u = await User.findById(userId).select('preferences notificationsSeenAt').lean();
  const board = u?.preferences?.board;
  const classLevel = u?.preferences?.classLevel;
  return {
    seenAt: u?.notificationsSeenAt,
    filter: {
      $or: [
        { user: new Types.ObjectId(userId) },
        { user: null, 'audience.board': null },
        ...(board ? [{ user: null, 'audience.board': board, 'audience.classLevel': { $in: [classLevel, null] } }] : []),
      ],
    },
  };
}
studentRouter.get('/notifications', async (_req, res) => {
  const { filter, seenAt } = await notificationFilter(getAuth(res).userId);
  const data = await Notification.find(where(filter)).sort({ createdAt: -1 }).limit(40).lean();
  const unread = await Notification.countDocuments(where({ ...filter, ...(seenAt ? { createdAt: { $gt: seenAt } } : {}) }));
  res.json({ data: data.map((n) => ({ ...n, unread: !seenAt || n.createdAt > seenAt })), meta: { unread } });
});
studentRouter.post('/notifications/read-all', async (_req, res) => {
  await User.updateOne({ _id: getAuth(res).userId }, { notificationsSeenAt: new Date() });
  res.status(204).end();
});

// ── Doubts ───────────────────────────────────────────────
const doubtsQuery = z.object({ status: z.enum(['open', 'answered', 'closed']).optional(), all: z.coerce.boolean().optional() });
studentRouter.get('/doubts', validate({ query: doubtsQuery }), async (_req, res) => {
  const { userId, role } = getAuth(res);
  const q = getValidated<z.infer<typeof doubtsQuery>>(res, 'query');
  const staff = hasPermission(role, 'doubts:answer') && q.all;
  const filter: Record<string, unknown> = staff ? {} : { user: userId };
  if (q.status) filter.status = q.status;
  const data = await Doubt.find(where(filter))
    .select('title status subject chapter createdAt updatedAt replies.authorRole user')
    .populate('subject', 'name')
    .populate('chapter', 'title')
    .populate(staff ? { path: 'user', select: 'name' } : [])
    .sort(staff ? { status: 1, createdAt: 1 } : { updatedAt: -1 })
    .limit(200)
    .lean();
  res.json({ data: data.map((d) => ({ ...d, replyCount: d.replies.length, replies: undefined })) });
});

const doubtBody = z.object({
  title: z.string().trim().min(5, 'Write a short title').max(200),
  body: z.string().trim().min(10, 'Describe your doubt in a little more detail').max(5000),
  subject: id.optional().or(z.literal('').transform(() => undefined)),
  chapter: id.optional().or(z.literal('').transform(() => undefined)),
});
studentRouter.post('/doubts', validate({ body: doubtBody }), async (_req, res) => {
  const { userId } = getAuth(res);
  const recent = await Doubt.countDocuments({ user: userId, createdAt: { $gt: new Date(Date.now() - 3600_000) } });
  if (recent >= 10) throw new ApiError(429, 'RATE_LIMITED', 'You’ve asked a lot of questions this hour. Please wait a bit.');
  const data = await Doubt.create({ ...getValidated<z.infer<typeof doubtBody>>(res, 'body'), user: userId });
  res.status(201).json({ data });
});

async function visibleDoubt(doubtId: string, userId: string, role: string) {
  if (!Types.ObjectId.isValid(doubtId)) throw ApiError.badRequest('Invalid id');
  const doubt = await Doubt.findById(doubtId);
  if (!doubt || (String(doubt.user) !== userId && !hasPermission(role, 'doubts:answer'))) throw ApiError.notFound('Doubt');
  return doubt;
}

studentRouter.get('/doubts/:id', async (req, res) => {
  const { userId, role } = getAuth(res);
  const doubt = await visibleDoubt(String(req.params.id), userId, role);
  await doubt.populate([
    { path: 'subject', select: 'name' },
    { path: 'chapter', select: 'title' },
    { path: 'user', select: 'name' },
  ]);
  res.json({ data: doubt.toObject() });
});

studentRouter.post('/doubts/:id/replies', validate({ body: z.object({ body: z.string().trim().min(2).max(5000) }) }), async (req, res) => {
  const { userId, role } = getAuth(res);
  const doubt = await visibleDoubt(String(req.params.id), userId, role);
  if (doubt.status === 'closed') throw ApiError.badRequest('This doubt is closed.');
  const me = await User.findById(userId).select('name').lean();
  const isStaff = String(doubt.user) !== userId;
  doubt.replies.push({ author: userId, authorName: me?.name, authorRole: isStaff ? role : 'student', body: getValidated<{ body: string }>(res, 'body').body });
  if (isStaff) doubt.status = 'answered';
  else if (doubt.status === 'answered') doubt.status = 'open';
  await doubt.save();
  if (isStaff) {
    await Notification.create({ user: doubt.user, type: 'doubt_answered', title: `Your doubt was answered: ${doubt.title}`, link: `/doubts/${doubt._id}` });
  }
  res.status(201).json({ data: doubt.toObject() });
});

studentRouter.patch('/doubts/:id/status', validate({ body: z.object({ status: z.enum(['open', 'closed']) }) }), async (req, res) => {
  const { userId, role } = getAuth(res);
  const doubt = await visibleDoubt(String(req.params.id), userId, role);
  doubt.status = getValidated<{ status: 'open' | 'closed' }>(res, 'body').status;
  await doubt.save();
  res.json({ data: { status: doubt.status } });
});

// Subjects for pickers (planner / doubts)
studentRouter.get('/student/subject-options', async (_req, res) => {
  const scope = await getStudentScope(getAuth(res).userId);
  const subjects = await Subject.find({ _id: { $in: scope.subjectIds } }).select('name').sort({ sortOrder: 1, name: 1 }).lean();
  res.json({ data: subjects });
});
