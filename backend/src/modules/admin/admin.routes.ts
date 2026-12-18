import { Router } from 'express';
import multer from 'multer';
import { Types } from 'mongoose';
import { z } from 'zod';
import { ApiError } from '../../lib/ApiError.js';
import { buildPageMeta, paginationQuery, toSkip } from '../../lib/pagination.js';
import { MAX_UPLOAD_BYTES, storage } from '../../lib/storage.js';
import { where } from '../../lib/where.js';
import { getAuth, requireAuth, requirePermission } from '../../middleware/auth.js';
import { getValidated, validate } from '../../middleware/validate.js';
import { StudyMaterial, Video } from '../content/content.models.js';
import { Chapter, SyllabusVersion } from '../education/syllabus.model.js';
import { Doubt } from '../engagement/engagement.models.js';
import { Question, Test, TestAttempt } from '../exams/exam.models.js';
import { Announcement } from '../news/announcement.model.js';
import { QuestionPaper } from '../papers/paper.model.js';
import { RefreshToken } from '../auth/refreshToken.model.js';
import { hasPermission, ROLES } from '../users/permissions.js';
import { User, USER_STATUSES } from '../users/user.model.js';
import { AdminActivity, getSettings, PlatformSettings } from './admin.models.js';
import { IMPORT_TEMPLATES, IMPORTABLE, runImport, type Importable } from './import.js';
import { resourcesRouter } from './resources.js';

export const adminRouter = Router();
adminRouter.use(requireAuth, (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

// Generic content CRUD: /api/admin/<resource>
adminRouter.use(resourcesRouter);

const WORKFLOW_MODELS = [
  { type: 'syllabi', label: 'Syllabus', model: SyllabusVersion },
  { type: 'chapters', label: 'Chapter', model: Chapter },
  { type: 'materials', label: 'Study material', model: StudyMaterial },
  { type: 'videos', label: 'Video', model: Video },
  { type: 'papers', label: 'Question paper', model: QuestionPaper },
  { type: 'questions', label: 'Question', model: Question },
  { type: 'tests', label: 'Test', model: Test },
  { type: 'announcements', label: 'Announcement', model: Announcement },
] as const;

/** Content waiting for a reviewer or publisher, across every type. */
adminRouter.get('/verification-queue', requirePermission('content:review'), async (req, res) => {
  const status = req.query.status === 'verified' ? 'verified' : 'under_review';
  const lists = await Promise.all(
    WORKFLOW_MODELS.map(async ({ type, label, model }) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const items = await (model as any)
        .find({ 'workflow.status': status })
        .select('title stem workflow updatedAt')
        .sort({ updatedAt: 1 })
        .limit(50)
        .lean();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return items.map((i: any) => ({ id: String(i._id), type, label, title: i.title ?? String(i.stem ?? '').slice(0, 120), updatedAt: i.updatedAt, version: i.workflow?.version }));
    }),
  );
  res.json({ data: lists.flat().sort((a, b) => +new Date(a.updatedAt) - +new Date(b.updatedAt)) });
});

adminRouter.get('/reports/overview', requirePermission('reports:view'), async (_req, res) => {
  const since = new Date(Date.now() - 30 * 24 * 3600 * 1000);
  const [usersByRole, usersByStatus, newUsers, content, attempts30, attemptsByDay, openDoubts, pendingEvaluations] = await Promise.all([
    User.aggregate([{ $group: { _id: '$role', n: { $sum: 1 } } }]),
    User.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    User.countDocuments({ createdAt: { $gte: since } }),
    Promise.all(
      WORKFLOW_MODELS.map(async ({ type, label, model }) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const rows: { _id: string; n: number }[] = await (model as any).aggregate([{ $group: { _id: '$workflow.status', n: { $sum: 1 } } }]);
        return { type, label, byStatus: Object.fromEntries(rows.map((r) => [r._id ?? 'draft', r.n])) };
      }),
    ),
    TestAttempt.countDocuments({ createdAt: { $gte: since } }),
    TestAttempt.aggregate([
      { $match: { createdAt: { $gte: since } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'Asia/Kolkata' } }, n: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
    Doubt.countDocuments({ status: 'open' }),
    TestAttempt.countDocuments({ pendingManualReview: true }),
  ]);
  res.json({
    data: {
      users: {
        byRole: Object.fromEntries(usersByRole.map((r) => [r._id, r.n])),
        byStatus: Object.fromEntries(usersByStatus.map((r) => [r._id, r.n])),
        newLast30Days: newUsers,
      },
      content,
      attempts: { last30Days: attempts30, byDay: attemptsByDay.map((d) => ({ day: d._id, count: d.n })) },
      openDoubts,
      pendingEvaluations,
    },
  });
});

// ── Users ────────────────────────────────────────────────
const usersQuery = paginationQuery.extend({
  q: z.string().trim().max(100).optional(),
  role: z.enum(ROLES).optional(),
  status: z.enum(USER_STATUSES).optional(),
});

adminRouter.get('/users', requirePermission('users:manage'), validate({ query: usersQuery }), async (_req, res) => {
  const q = getValidated<z.infer<typeof usersQuery>>(res, 'query');
  const filter: Record<string, unknown> = {};
  if (q.role) filter.role = q.role;
  if (q.status) filter.status = q.status;
  if (q.q) {
    const rx = new RegExp(q.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: rx }, { email: rx }];
  }
  const [data, total] = await Promise.all([
    User.find(where(filter))
      .select('name email role status ageGroup plan createdAt lastLoginAt preferences.classLevel')
      .populate('preferences.board', 'abbreviation')
      .sort({ createdAt: -1 })
      .skip(toSkip(q))
      .limit(q.limit)
      .lean(),
    User.countDocuments(where(filter)),
  ]);
  res.json({ data, meta: buildPageMeta(q, total) });
});

const userUpdate = z.object({
  role: z.enum(ROLES).optional(),
  status: z.enum(['active', 'disabled'] as const).optional(),
  plan: z.enum(['free', 'premium'] as const).optional(),
});

adminRouter.patch('/users/:id', requirePermission('users:manage'), validate({ body: userUpdate }), async (req, res) => {
  const { userId, role: actorRole } = getAuth(res);
  const body = getValidated<z.infer<typeof userUpdate>>(res, 'body');
  if (!Types.ObjectId.isValid(String(req.params.id))) throw ApiError.badRequest('Invalid id');
  if (String(req.params.id) === userId && (body.role || body.status)) throw ApiError.badRequest('You can’t change your own role or status.');
  const target = await User.findById(req.params.id).select('role');
  if (!target) throw ApiError.notFound('User');
  const touchesAdmin = ['admin', 'super_admin'].includes(target.role) || ['admin', 'super_admin'].includes(body.role ?? '');
  if (touchesAdmin && actorRole !== 'super_admin') throw ApiError.forbidden('Only a super admin can change admin accounts.');
  target.set(body);
  await target.save();
  if (body.status === 'disabled') await RefreshToken.updateMany({ user: target._id, revokedAt: null }, { revokedAt: new Date() });
  await AdminActivity.create({ actor: userId, action: 'user:update', entityType: 'User', entityId: target._id, meta: body, ip: req.ip });
  res.json({ data: await User.findById(target._id).select('name email role status plan').lean() });
});

// ── Activity log ─────────────────────────────────────────
adminRouter.get('/activity', requirePermission('reports:view'), validate({ query: paginationQuery }), async (_req, res) => {
  const q = getValidated<z.infer<typeof paginationQuery>>(res, 'query');
  const [data, total] = await Promise.all([
    AdminActivity.find().populate('actor', 'name role').sort({ createdAt: -1 }).skip(toSkip(q)).limit(q.limit).lean(),
    AdminActivity.countDocuments(),
  ]);
  res.json({ data, meta: buildPageMeta(q, total) });
});

// ── CSV import ───────────────────────────────────────────
adminRouter.get('/import/templates', requirePermission('content:create'), (_req, res) => {
  res.json({ data: IMPORT_TEMPLATES });
});

const importBody = z.object({ csv: z.string().min(1).max(5_000_000), dryRun: z.boolean().default(true) });
adminRouter.post('/import/:resource', requirePermission('content:create'), validate({ body: importBody }), async (req, res) => {
  const resource = String(req.params.resource) as Importable;
  if (!IMPORTABLE.includes(resource)) throw ApiError.badRequest(`Import supports: ${IMPORTABLE.join(', ')}`);
  if (resource === 'subjects' && !hasPermission(getAuth(res).role, 'boards:manage')) throw ApiError.forbidden();
  const { csv, dryRun } = getValidated<z.infer<typeof importBody>>(res, 'body');
  res.json({ data: await runImport(resource, csv, dryRun, getAuth(res).userId) });
});

// ── Uploads ──────────────────────────────────────────────
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } });
adminRouter.post('/uploads', requirePermission('content:create'), upload.single('file'), async (req, res) => {
  if (!req.file) throw ApiError.badRequest('Choose a file to upload.');
  const stored = await storage.save(req.file.buffer, req.file.originalname, req.file.mimetype);
  await AdminActivity.create({ actor: getAuth(res).userId, action: 'upload', meta: { url: stored.url, size: stored.size }, ip: req.ip });
  res.status(201).json({ data: stored });
});

// ── Platform settings ────────────────────────────────────
const settingsBody = z.object({
  premiumEnabled: z.boolean().optional(),
  siteNotice: z.string().trim().max(300).optional(),
  allowRegistrations: z.boolean().optional(),
});
adminRouter.get('/settings', requirePermission('users:manage'), async (_req, res) => {
  res.json({ data: await getSettings() });
});
adminRouter.put('/settings', requirePermission('users:manage'), validate({ body: settingsBody }), async (req, res) => {
  const body = getValidated<z.infer<typeof settingsBody>>(res, 'body');
  const data = await PlatformSettings.findOneAndUpdate({ key: 'platform' }, { $set: body }, { upsert: true, new: true }).lean();
  await AdminActivity.create({ actor: getAuth(res).userId, action: 'settings:update', meta: body, ip: req.ip });
  res.json({ data });
});
