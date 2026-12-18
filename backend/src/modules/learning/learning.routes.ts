/**
 * Public learning APIs: browse the hierarchy and read published content.
 * Guests can read free published content (good for SEO); signed-in students
 * additionally get progress tracking and premium checks.
 */
import { Router } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { ApiError } from '../../lib/ApiError.js';
import { buildPageMeta, paginationQuery, toSkip } from '../../lib/pagination.js';
import { where } from '../../lib/where.js';
import { getOptionalAuth, optionalAuth } from '../../middleware/auth.js';
import { getValidated, validate } from '../../middleware/validate.js';
import { ChapterProgress, MATERIAL_KINDS, StudyMaterial, Video } from '../content/content.models.js';
import { AcademicSession } from '../education/academicSession.model.js';
import { Board } from '../education/board.model.js';
import { Subject } from '../education/subject.model.js';
import { Chapter, SyllabusVersion, Topic, Unit } from '../education/syllabus.model.js';
import { Question, Test } from '../exams/exam.models.js';
import { ANNOUNCEMENT_CATEGORIES, Announcement } from '../news/announcement.model.js';
import { EXAM_TYPES, QuestionPaper } from '../papers/paper.model.js';
import { User } from '../users/user.model.js';
import { getStudentScope, isLocked, publishedChapterIds } from './scope.js';

const PUBLISHED = { 'workflow.status': 'published' } as const;
const id = z.string().regex(/^[a-f\d]{24}$/i, 'Must be a valid id');
const idParam = z.object({ id });
const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function userPlan(userId?: string) {
  if (!userId) return 'free';
  return (await User.findById(userId).select('plan').lean())?.plan ?? 'free';
}

export const learningRouter = Router();
learningRouter.use(optionalAuth);

// ── Hierarchy ────────────────────────────────────────────
learningRouter.get('/boards/:id/sessions', validate({ params: idParam }), async (req, res) => {
  const data = await AcademicSession.find({ board: String(req.params.id) }).select('label isCurrent startDate endDate').sort({ label: -1 }).lean();
  res.json({ data });
});

const subjectsQuery = z.object({
  board: id,
  classLevel: z.coerce.number().int().min(1).max(12),
  stream: z.enum(['science', 'commerce', 'humanities']).optional(),
});
async function listSubjects(q: z.infer<typeof subjectsQuery>) {
  return Subject.find(
    where({ board: q.board, classLevel: q.classLevel, ...(q.stream ? { $or: [{ streams: { $size: 0 } }, { streams: q.stream }] } : {}) }),
  )
    .select('name code classLevel streams isElective description')
    .sort({ sortOrder: 1, name: 1 })
    .lean();
}
learningRouter.get('/subjects', validate({ query: subjectsQuery }), async (_req, res) => {
  res.json({ data: await listSubjects(getValidated(res, 'query')) });
});
// Spec alias: /api/classes/:level/subjects?board=
learningRouter.get('/classes/:level/subjects', async (req, res) => {
  const q = subjectsQuery.safeParse({ ...req.query, classLevel: req.params.level });
  if (!q.success) throw ApiError.validation(q.error.issues.map((i) => ({ location: 'query', path: i.path.join('.'), message: i.message })));
  res.json({ data: await listSubjects(q.data) });
});

/** Subjects for the signed-in student with chapter counts and their progress. */
learningRouter.get('/student/subjects', async (_req, res) => {
  const auth = getOptionalAuth(res);
  if (!auth) throw ApiError.unauthorized();
  const scope = await getStudentScope(auth.userId);
  const [subjects, syllabi] = await Promise.all([
    Subject.find({ _id: { $in: scope.subjectIds } }).select('name code isElective description').sort({ sortOrder: 1, name: 1 }).lean(),
    SyllabusVersion.find({ _id: { $in: scope.syllabusIds } }).select('subject').lean(),
  ]);
  const chapters = await Chapter.find(where({ syllabusVersion: { $in: scope.syllabusIds }, ...PUBLISHED })).select('syllabusVersion').lean();
  const progress = await ChapterProgress.find({ user: auth.userId, chapter: { $in: chapters.map((c) => c._id) } }).select('chapter status').lean();
  const doneSet = new Set(progress.filter((p) => p.status === 'completed').map((p) => String(p.chapter)));
  const svToSubject = new Map(syllabi.map((s) => [String(s._id), String(s.subject)]));

  const stats = new Map<string, { total: number; completed: number }>();
  for (const c of chapters) {
    const sid = svToSubject.get(String(c.syllabusVersion))!;
    const st = stats.get(sid) ?? { total: 0, completed: 0 };
    st.total += 1;
    if (doneSet.has(String(c._id))) st.completed += 1;
    stats.set(sid, st);
  }
  res.json({
    data: subjects.map((s) => ({
      ...s,
      hasSyllabus: syllabi.some((sv) => String(sv.subject) === String(s._id)),
      chapters: stats.get(String(s._id)) ?? { total: 0, completed: 0 },
    })),
  });
});

const chaptersQuery = z.object({ session: z.string().regex(/^\d{4}-\d{2}$/).optional(), medium: id.optional() });
learningRouter.get('/subjects/:id/chapters', validate({ params: idParam, query: chaptersQuery }), async (req, res) => {
  const subject = await Subject.findById(String(req.params.id)).populate('board', 'name abbreviation slug').lean();
  if (!subject) throw ApiError.notFound('Subject');
  let { session: sessionLabel, medium } = getValidated<z.infer<typeof chaptersQuery>>(res, 'query');
  const auth = getOptionalAuth(res);
  if (auth && (!sessionLabel || !medium)) {
    const u = await User.findById(auth.userId).select('preferences').lean();
    sessionLabel ??= u?.preferences?.session ?? undefined;
    medium ??= u?.preferences?.medium ? String(u.preferences.medium) : undefined;
  }

  const svFilter: Record<string, unknown> = { subject: subject._id, ...PUBLISHED };
  if (medium) svFilter.medium = medium;
  if (sessionLabel) {
    const session = await AcademicSession.findOne({ board: subject.board, label: sessionLabel }).select('_id').lean();
    if (!session) return res.json({ data: { subject, syllabus: null, units: [], chapters: [] } });
    svFilter.session = session._id;
  }
  const syllabus = await SyllabusVersion.findOne(where(svFilter))
    .populate('session', 'label')
    .populate('medium', 'name code')
    .sort({ createdAt: -1 })
    .select('title sourceUrl session medium updatedAt')
    .lean();
  if (!syllabus) return res.json({ data: { subject, syllabus: null, units: [], chapters: [] } });

  const [units, chapters] = await Promise.all([
    Unit.find({ syllabusVersion: syllabus._id }).select('title order').sort({ order: 1 }).lean(),
    Chapter.find(where({ syllabusVersion: syllabus._id, ...PUBLISHED })).select('title slug order unit summary contentStats').sort({ order: 1 }).lean(),
  ]);
  let progress: Record<string, string> = {};
  if (auth) {
    const rows = await ChapterProgress.find({ user: auth.userId, chapter: { $in: chapters.map((c) => c._id) } }).select('chapter status').lean();
    progress = Object.fromEntries(rows.map((r) => [String(r.chapter), r.status]));
  }
  res.json({ data: { subject, syllabus, units, chapters: chapters.map((c) => ({ ...c, progress: progress[String(c._id)] ?? 'not_started' })) } });
});

learningRouter.get('/chapters/:id', validate({ params: idParam }), async (req, res) => {
  const chapter = await Chapter.findOne(where({ _id: String(req.params.id), ...PUBLISHED }))
    .select('title slug order summary unit syllabusVersion contentStats updatedAt')
    .populate('unit', 'title')
    .lean();
  if (!chapter) throw ApiError.notFound('Chapter');
  const syllabus = await SyllabusVersion.findOne(where({ _id: chapter.syllabusVersion, ...PUBLISHED }))
    .select('title subject session medium')
    .populate({ path: 'subject', select: 'name classLevel board', populate: { path: 'board', select: 'name abbreviation slug' } })
    .populate('session', 'label')
    .populate('medium', 'name code')
    .lean();
  if (!syllabus) throw ApiError.notFound('Chapter');

  const auth = getOptionalAuth(res);
  const [topics, siblings, materials, videos, tests, importantCount, progress] = await Promise.all([
    Topic.find({ chapter: chapter._id }).select('title order').sort({ order: 1 }).lean(),
    Chapter.find(where({ syllabusVersion: chapter.syllabusVersion, ...PUBLISHED })).select('title order').sort({ order: 1 }).lean(),
    StudyMaterial.find(where({ chapter: chapter._id, ...PUBLISHED }))
      .select('kind title access file.url file.name file.size topic updatedAt source.kind source.name source.isSample')
      .sort({ kind: 1, updatedAt: -1 })
      .lean(),
    Video.find(where({ chapter: chapter._id, ...PUBLISHED })).select('youtubeId title durationMinutes thumbnail source.name').lean(),
    Test.find(where({ chapter: chapter._id, ...PUBLISHED })).select('title category durationMinutes questions').lean(),
    Question.countDocuments(where({ chapter: chapter._id, isImportant: true, ...PUBLISHED })),
    auth
      ? ChapterProgress.findOneAndUpdate(
          { user: auth.userId, chapter: chapter._id },
          { $set: { lastViewedAt: new Date() }, $setOnInsert: { status: 'in_progress' } },
          { upsert: true, new: true },
        ).lean()
      : null,
  ]);
  const idx = siblings.findIndex((s) => String(s._id) === String(chapter._id));
  res.json({
    data: {
      chapter,
      syllabus,
      topics,
      prev: idx > 0 ? siblings[idx - 1] : null,
      next: idx >= 0 && idx < siblings.length - 1 ? siblings[idx + 1] : null,
      materials,
      videos,
      tests: tests.map((t) => ({ _id: t._id, title: t.title, category: t.category, durationMinutes: t.durationMinutes, questionCount: t.questions.length })),
      importantQuestionCount: importantCount,
      progress: progress?.status ?? null,
    },
  });
});

/** Important questions with answers — practice material, never used inside timed tests. */
learningRouter.get('/chapters/:id/important-questions', validate({ params: idParam }), async (req, res) => {
  const data = await Question.find(where({ chapter: String(req.params.id), isImportant: true, ...PUBLISHED }))
    .select('+answer +explanation type stem options matchOptions marks difficulty topic')
    .sort({ createdAt: 1 })
    .limit(200)
    .lean();
  res.json({ data });
});

// ── Materials & notes ────────────────────────────────────
const materialsQuery = paginationQuery.extend({
  chapter: id.optional(),
  kind: z.enum(MATERIAL_KINDS).optional(),
  q: z.string().trim().max(100).optional(),
});
async function listMaterials(q: z.infer<typeof materialsQuery>, kinds?: readonly string[]) {
  const filter: Record<string, unknown> = { ...PUBLISHED };
  if (q.chapter) filter.chapter = q.chapter;
  if (q.kind) filter.kind = q.kind;
  else if (kinds) filter.kind = { $in: kinds };
  if (q.q) filter.title = new RegExp(escapeRegex(q.q), 'i');
  const [data, total] = await Promise.all([
    StudyMaterial.find(where(filter)).select('kind title chapter access file.url updatedAt').populate('chapter', 'title').sort({ updatedAt: -1 }).skip(toSkip(q)).limit(q.limit).lean(),
    StudyMaterial.countDocuments(where(filter)),
  ]);
  return { data, meta: buildPageMeta(q, total) };
}
learningRouter.get('/materials', validate({ query: materialsQuery }), async (_req, res) => {
  res.json(await listMaterials(getValidated(res, 'query')));
});
learningRouter.get('/notes', validate({ query: materialsQuery }), async (_req, res) => {
  res.json(await listMaterials(getValidated(res, 'query'), ['detailed_notes', 'short_notes', 'revision_notes', 'definitions', 'formula_sheet']));
});

async function getMaterial(materialId: string, userId?: string) {
  const m = await StudyMaterial.findOne(where({ _id: materialId, ...PUBLISHED })).populate('topic', 'title').lean();
  if (!m) throw ApiError.notFound('Material');
  const chapter = await Chapter.findById(m.chapter).select('title syllabusVersion').lean();
  const syllabus = chapter
    ? await SyllabusVersion.findById(chapter.syllabusVersion)
        .select('subject')
        .populate({ path: 'subject', select: 'name classLevel board', populate: { path: 'board', select: 'abbreviation slug' } })
        .lean()
    : null;
  const locked = await isLocked(m.access, await userPlan(userId));
  const [videos, tests] = await Promise.all([
    Video.find(where({ chapter: m.chapter, ...PUBLISHED })).select('youtubeId title').limit(6).lean(),
    Test.find(where({ chapter: m.chapter, ...PUBLISHED })).select('title durationMinutes').limit(6).lean(),
  ]);
  return {
    ...m,
    body: locked ? undefined : m.body,
    file: locked ? undefined : m.file,
    locked,
    chapter: chapter ? { _id: chapter._id, title: chapter.title } : null,
    subject: syllabus?.subject ?? null,
    related: { videos, tests },
  };
}
learningRouter.get('/materials/:id', validate({ params: idParam }), async (req, res) => {
  res.json({ data: await getMaterial(String(req.params.id), getOptionalAuth(res)?.userId) });
});
learningRouter.get('/notes/:id', validate({ params: idParam }), async (req, res) => {
  res.json({ data: await getMaterial(String(req.params.id), getOptionalAuth(res)?.userId) });
});

// ── Videos ───────────────────────────────────────────────
const videosQuery = paginationQuery.extend({ chapter: id.optional(), subject: id.optional(), q: z.string().trim().max(100).optional(), mine: z.coerce.boolean().optional() });
learningRouter.get('/videos', validate({ query: videosQuery }), async (_req, res) => {
  const q = getValidated<z.infer<typeof videosQuery>>(res, 'query');
  const filter: Record<string, unknown> = { ...PUBLISHED };
  if (q.chapter) filter.chapter = q.chapter;
  if (q.subject) filter.subject = q.subject;
  if (q.q) filter.title = new RegExp(escapeRegex(q.q), 'i');
  const auth = getOptionalAuth(res);
  if (q.mine && auth) {
    const scope = await getStudentScope(auth.userId);
    filter.$or = [{ chapter: { $in: await publishedChapterIds(scope.syllabusIds) } }, { subject: { $in: scope.subjectIds } }];
  }
  const [data, total] = await Promise.all([
    Video.find(where(filter)).select('youtubeId title description durationMinutes chapter subject source.name').populate('chapter', 'title').populate('subject', 'name').sort({ updatedAt: -1 }).skip(toSkip(q)).limit(q.limit).lean(),
    Video.countDocuments(where(filter)),
  ]);
  res.json({ data, meta: buildPageMeta(q, total) });
});
learningRouter.get('/videos/:id', validate({ params: idParam }), async (req, res) => {
  const v = await Video.findOne(where({ _id: String(req.params.id), ...PUBLISHED })).populate('chapter', 'title').populate('subject', 'name').lean();
  if (!v) throw ApiError.notFound('Video');
  const locked = await isLocked(v.access, await userPlan(getOptionalAuth(res)?.userId));
  const chapterId = (v.chapter as { _id?: Types.ObjectId } | null)?._id;
  const [notes, tests, more] = await Promise.all([
    chapterId ? StudyMaterial.find(where({ chapter: chapterId, ...PUBLISHED })).select('kind title').limit(6).lean() : [],
    chapterId ? Test.find(where({ chapter: chapterId, ...PUBLISHED })).select('title durationMinutes').limit(4).lean() : [],
    Video.find(where({ _id: { $ne: v._id }, ...(chapterId ? { chapter: chapterId } : v.subject ? { subject: (v.subject as { _id: unknown })._id } : {}), ...PUBLISHED }))
      .select('youtubeId title')
      .limit(6)
      .lean(),
  ]);
  res.json({ data: { ...v, youtubeId: locked ? undefined : v.youtubeId, locked, related: { notes, tests, videos: more } } });
});

// ── Question papers ──────────────────────────────────────
const papersQuery = paginationQuery.extend({
  board: id.optional(),
  jurisdiction: id.optional(),
  classLevel: z.coerce.number().int().min(1).max(12).optional(),
  subject: id.optional(),
  year: z.coerce.number().int().min(1990).max(2100).optional(),
  examType: z.enum(EXAM_TYPES).optional(),
  medium: id.optional(),
  q: z.string().trim().max(100).optional(),
});
learningRouter.get('/papers', validate({ query: papersQuery }), async (_req, res) => {
  const q = getValidated<z.infer<typeof papersQuery>>(res, 'query');
  const filter: Record<string, unknown> = { ...PUBLISHED };
  for (const k of ['board', 'jurisdiction', 'classLevel', 'subject', 'year', 'examType', 'medium'] as const) if (q[k] !== undefined) filter[k] = q[k];
  if (q.q) filter.title = new RegExp(escapeRegex(q.q), 'i');
  const [data, total, years] = await Promise.all([
    QuestionPaper.find(where(filter))
      .select('title board subject classLevel year examType medium isOfficial lastVerifiedAt source.name source.kind source.url file.url externalUrl solutionFile.url markingSchemeFile.url answerKeyFile.url access updatedAt')
      .populate('board', 'abbreviation')
      .populate('subject', 'name')
      .populate('medium', 'name')
      .sort({ year: -1, title: 1 })
      .skip(toSkip(q))
      .limit(q.limit)
      .lean(),
    QuestionPaper.countDocuments(where(filter)),
    QuestionPaper.distinct('year', where({ ...PUBLISHED, ...(q.board ? { board: q.board } : {}) })),
  ]);
  res.json({ data, meta: { ...buildPageMeta(q, total), years: years.sort((a, b) => b - a) } });
});
learningRouter.get('/papers/:id', validate({ params: idParam }), async (req, res) => {
  const p = await QuestionPaper.findOne(where({ _id: String(req.params.id), ...PUBLISHED }))
    .populate('board', 'name abbreviation slug')
    .populate('subject', 'name')
    .populate('medium', 'name')
    .populate('jurisdiction', 'name')
    .lean();
  if (!p) throw ApiError.notFound('Paper');
  const locked = await isLocked(p.access, await userPlan(getOptionalAuth(res)?.userId));
  res.json({ data: locked ? { ...p, file: undefined, solutionFile: undefined, markingSchemeFile: undefined, answerKeyFile: undefined, locked } : { ...p, locked } });
});

// ── News ─────────────────────────────────────────────────
const newsQuery = paginationQuery.extend({ board: id.optional(), category: z.enum(ANNOUNCEMENT_CATEGORIES).optional() });
learningRouter.get('/announcements', validate({ query: newsQuery }), async (_req, res) => {
  const q = getValidated<z.infer<typeof newsQuery>>(res, 'query');
  const filter: Record<string, unknown> = { ...PUBLISHED };
  if (q.board) filter.board = q.board;
  if (q.category) filter.category = q.category;
  const [data, total] = await Promise.all([
    Announcement.find(where(filter)).select('title summary board category publishedAt officialUrl attachmentUrl verification.status verification.checkedAt').populate('board', 'abbreviation slug').sort({ publishedAt: -1 }).skip(toSkip(q)).limit(q.limit).lean(),
    Announcement.countDocuments(where(filter)),
  ]);
  res.set('Cache-Control', 'public, max-age=120');
  res.json({ data, meta: buildPageMeta(q, total) });
});
learningRouter.get('/announcements/:id', validate({ params: idParam }), async (req, res) => {
  const a = await Announcement.findOne(where({ _id: String(req.params.id), ...PUBLISHED }))
    .select('title summary board category publishedAt officialUrl attachmentUrl verification.status verification.checkedAt updatedAt')
    .populate('board', 'name abbreviation slug')
    .lean();
  if (!a) throw ApiError.notFound('Announcement');
  res.json({ data: a });
});

// ── Global search ────────────────────────────────────────
const searchQuery = z.object({
  q: z.string().trim().min(2, 'Type at least 2 characters').max(100),
  type: z.enum(['subjects', 'chapters', 'notes', 'videos', 'papers', 'questions', 'news']).optional(),
});
learningRouter.get('/search', validate({ query: searchQuery }), async (_req, res) => {
  const { q, type } = getValidated<z.infer<typeof searchQuery>>(res, 'query');
  const rx = new RegExp(escapeRegex(q), 'i');
  const auth = getOptionalAuth(res);
  // Signed-in, onboarded students only see results from their own board/class/medium.
  const scope = auth ? await getStudentScope(auth.userId).catch(() => null) : null;
  const chapterIds = scope ? await publishedChapterIds(scope.syllabusIds) : null;
  const want = (t: string) => !type || type === t;
  const LIMIT = type ? 30 : 6;

  const [subjects, chapters, notes, videos, papers, questions, news] = await Promise.all([
    want('subjects')
      ? Subject.find(where({ name: rx, ...(scope ? { _id: { $in: scope.subjectIds } } : {}) })).select('name classLevel').populate('board', 'abbreviation').limit(LIMIT).lean()
      : [],
    want('chapters')
      ? Chapter.find(where({ title: rx, ...PUBLISHED, ...(chapterIds ? { _id: { $in: chapterIds } } : {}) })).select('title').limit(LIMIT).lean()
      : [],
    want('notes')
      ? StudyMaterial.find(where({ title: rx, ...PUBLISHED, ...(chapterIds ? { chapter: { $in: chapterIds } } : {}) })).select('title kind').limit(LIMIT).lean()
      : [],
    want('videos')
      ? Video.find(where({ title: rx, ...PUBLISHED, ...(scope ? { $or: [{ chapter: { $in: chapterIds } }, { subject: { $in: scope.subjectIds } }] } : {}) })).select('title youtubeId').limit(LIMIT).lean()
      : [],
    want('papers')
      ? QuestionPaper.find(where({ title: rx, ...PUBLISHED, ...(scope ? { board: scope.board, classLevel: scope.classLevel } : {}) })).select('title year').limit(LIMIT).lean()
      : [],
    want('questions')
      ? Question.find(where({ stem: rx, isImportant: true, ...PUBLISHED, ...(chapterIds ? { chapter: { $in: chapterIds } } : {}) })).select('stem chapter').limit(LIMIT).lean()
      : [],
    want('news')
      ? Announcement.find(where({ title: rx, ...PUBLISHED, ...(scope ? { $or: [{ board: scope.board }, { board: null }] } : {}) })).select('title publishedAt').limit(LIMIT).lean()
      : [],
  ]);
  res.json({ data: { subjects, chapters, notes, videos, papers, questions, news }, meta: { scoped: Boolean(scope) } });
});

// Board lookups used by filters (published boards only)
learningRouter.get('/filters/papers', async (_req, res) => {
  const boards = await Board.find({ availability: { $ne: 'hidden' } }).select('abbreviation').sort({ sortOrder: 1 }).lean();
  res.json({ data: { boards, examTypes: EXAM_TYPES } });
});
