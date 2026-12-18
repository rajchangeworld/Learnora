/**
 * Generic, permission-checked CRUD + publishing workflow for admin resources.
 * Every content type in the CMS is one `defineResource()` call instead of
 * a hand-written router, so behaviour (validation, versioning, audit log,
 * workflow rules) is identical everywhere.
 */
import { Router, type Request, type Response } from 'express';
import { Types, type Model, type PopulateOptions } from 'mongoose';
import { z, type ZodObject, type ZodRawShape } from 'zod';
import { getAuth, requireAuth } from '../middleware/auth.js';
import { AdminActivity, ContentVersion } from '../modules/admin/admin.models.js';
import { hasPermission, type Permission } from '../modules/users/permissions.js';
import { canTransition, WORKFLOW_STATUSES, type WorkflowStatus } from '../shared/contentMeta.js';
import { ApiError } from './ApiError.js';
import { buildPageMeta, paginationQuery, toSkip } from './pagination.js';
import { where } from './where.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyModel = Model<any>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Doc = Record<string, any>;

export interface ResourceConfig {
  /** URL segment, e.g. "chapters" */
  name: string;
  /** Stored in versions/activity, e.g. "Chapter" */
  entityType: string;
  model: AnyModel;
  schema: ZodObject<ZodRawShape>;
  read: Permission;
  write: Permission;
  /** Equality filters allowed from the query string. */
  filters?: string[];
  /** Fields searched with a case-insensitive regex for ?q= */
  searchFields?: string[];
  populate?: PopulateOptions[];
  sort?: Record<string, 1 | -1>;
  /** Extra hidden fields admins need, e.g. "+answer +explanation". */
  select?: string;
  workflow?: boolean;
  /** Normalise/validate data before insert/update (e.g. resolve slugs, check references). */
  prepare?: (data: Doc, ctx: { existing?: Doc; actorId: string }) => Promise<Doc> | Doc;
  /** Extra rules before a status change (e.g. "needs a licence to publish"). */
  beforeTransition?: (doc: Doc, to: WorkflowStatus) => Promise<void> | void;
  /** Side effects after a status change (stats, notifications). */
  afterTransition?: (doc: Doc, from: WorkflowStatus, to: WorkflowStatus) => Promise<void> | void;
  afterWrite?: (doc: Doc) => Promise<void> | void;
}

export const TRANSITION_PERMISSION: Record<WorkflowStatus, Permission> = {
  draft: 'content:update',
  under_review: 'content:update',
  verified: 'content:verify',
  published: 'content:publish',
  archived: 'content:publish',
};

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function logActivity(req: Request, actorId: string, action: string, entityType: string, entityId: unknown, meta?: unknown) {
  await AdminActivity.create(where({ actor: actorId, action, entityType, entityId, meta, ip: req.ip }));
}

async function snapshot(cfg: ResourceConfig, doc: Doc, actorId: string, action: string) {
  if (!cfg.workflow) return;
  await ContentVersion.create({
    entityType: cfg.entityType,
    entityId: doc._id,
    version: doc.workflow?.version ?? 1,
    snapshot: doc,
    changedBy: actorId,
    action,
  });
}

function guard(res: Response, perm: Permission) {
  const { role } = getAuth(res);
  if (!hasPermission(role, perm)) throw ApiError.forbidden();
}

function parse<T>(schema: z.ZodType<T>, data: unknown): T {
  const r = schema.safeParse(data);
  if (!r.success) {
    throw ApiError.validation(r.error.issues.map((i) => ({ location: 'body', path: i.path.join('.'), message: i.message })));
  }
  return r.data;
}

export async function applyTransition(cfg: ResourceConfig, id: string, to: WorkflowStatus, actorId: string, role: string) {
  if (!hasPermission(role, TRANSITION_PERMISSION[to])) throw ApiError.forbidden(`You can’t move content to “${to.replace('_', ' ')}”.`);
  const doc = await cfg.model.findById(id).select(cfg.select ?? '');
  if (!doc) throw ApiError.notFound(cfg.entityType);
  const from = (doc.get('workflow.status') ?? 'draft') as WorkflowStatus;
  if (!canTransition(from, to)) throw ApiError.badRequest(`Can’t move from “${from}” to “${to}”.`);
  await cfg.beforeTransition?.(doc.toObject(), to);

  const now = new Date();
  doc.set('workflow.status', to);
  doc.set('workflow.version', (doc.get('workflow.version') ?? 1) + 1);
  if (to === 'under_review') doc.set('workflow.reviewedBy', undefined);
  if (to === 'verified') {
    doc.set('workflow.verifiedBy', actorId);
    doc.set('workflow.verifiedAt', now);
  }
  if (to === 'published') {
    doc.set('workflow.publishedBy', actorId);
    doc.set('workflow.publishedAt', now);
  }
  await doc.save();
  const saved = doc.toObject();
  await snapshot(cfg, saved, actorId, `status:${to}`);
  await cfg.afterTransition?.(saved, from, to);
  return saved;
}

export function defineResource(cfg: ResourceConfig): Router {
  const router = Router();
  router.use(requireAuth);
  const updateSchema = cfg.schema.partial();

  const listQuery = paginationQuery.extend({
    q: z.string().trim().max(100).optional(),
    status: z.enum(WORKFLOW_STATUSES).optional(),
  });

  router.get('/', async (req, res) => {
    guard(res, cfg.read);
    const query = parse(listQuery, req.query);
    const filter: Doc = {};
    for (const f of cfg.filters ?? []) {
      const v = req.query[f];
      if (typeof v === 'string' && v) {
        filter[f] = Types.ObjectId.isValid(v) && v.length === 24 ? new Types.ObjectId(v) : /^\d+$/.test(v) ? Number(v) : v;
      }
    }
    if (cfg.workflow && query.status) filter['workflow.status'] = query.status;
    if (query.q && cfg.searchFields?.length) {
      const rx = new RegExp(escapeRegex(query.q), 'i');
      filter.$or = cfg.searchFields.map((f) => ({ [f]: rx }));
    }
    const [data, total] = await Promise.all([
      cfg.model
        .find(filter)
        .select(cfg.select ?? '')
        .populate(cfg.populate ?? [])
        .sort(cfg.sort ?? { updatedAt: -1 })
        .skip(toSkip(query))
        .limit(query.limit)
        .lean(),
      cfg.model.countDocuments(filter),
    ]);
    res.json({ data, meta: buildPageMeta(query, total) });
  });

  router.get('/:id', async (req, res) => {
    guard(res, cfg.read);
    if (!Types.ObjectId.isValid(String(req.params.id))) throw ApiError.badRequest('Invalid id');
    const doc = await cfg.model.findById(req.params.id).select(cfg.select ?? '').populate(cfg.populate ?? []).lean();
    if (!doc) throw ApiError.notFound(cfg.entityType);
    res.json({ data: doc });
  });

  router.post('/', async (req, res) => {
    guard(res, cfg.write);
    const { userId } = getAuth(res);
    let data = parse(cfg.schema, req.body) as Doc;
    if (cfg.prepare) data = await cfg.prepare(data, { actorId: userId });
    if (cfg.workflow) data.workflow = { status: 'draft', version: 1, createdBy: userId };
    const created = await cfg.model.create(data);
    const doc = created.toObject();
    await snapshot(cfg, doc, userId, 'create');
    await logActivity(req, userId, 'create', cfg.entityType, doc._id);
    await cfg.afterWrite?.(doc);
    res.status(201).json({ data: doc });
  });

  router.patch('/:id', async (req, res) => {
    guard(res, cfg.write);
    const { userId, role } = getAuth(res);
    const existing = await cfg.model.findById(req.params.id).select(cfg.select ?? '');
    if (!existing) throw ApiError.notFound(cfg.entityType);
    let data = parse(updateSchema, req.body) as Doc;
    if (cfg.prepare) data = await cfg.prepare(data, { existing: existing.toObject(), actorId: userId });
    delete data.workflow;

    existing.set(data);
    if (cfg.workflow) {
      existing.set('workflow.version', (existing.get('workflow.version') ?? 1) + 1);
      // Editing reviewed content sends it back for review — unless a publisher is hot-fixing it.
      const status = existing.get('workflow.status') as WorkflowStatus;
      if ((status === 'verified' || status === 'published') && !hasPermission(role, 'content:publish')) {
        existing.set('workflow.status', 'under_review');
      }
    }
    await existing.save();
    const doc = existing.toObject();
    await snapshot(cfg, doc, userId, 'update');
    await logActivity(req, userId, 'update', cfg.entityType, doc._id, { fields: Object.keys(data) });
    await cfg.afterWrite?.(doc);
    res.json({ data: doc });
  });

  router.delete('/:id', async (req, res) => {
    guard(res, cfg.write);
    const { userId, role } = getAuth(res);
    const doc = await cfg.model.findById(req.params.id).lean<Doc>();
    if (!doc) throw ApiError.notFound(cfg.entityType);
    if (cfg.workflow && !['draft', 'archived'].includes(doc.workflow?.status)) {
      throw ApiError.badRequest('Archive this item before deleting it.');
    }
    if (!cfg.workflow && !hasPermission(role, 'boards:manage')) throw ApiError.forbidden();
    await cfg.model.deleteOne({ _id: doc._id });
    await logActivity(req, userId, 'delete', cfg.entityType, doc._id, { title: doc.title ?? doc.name });
    await cfg.afterWrite?.(doc);
    res.status(204).end();
  });

  if (cfg.workflow) {
    router.post('/:id/transition', async (req, res) => {
      guard(res, cfg.write);
      const { userId, role } = getAuth(res);
      const { to } = parse(z.object({ to: z.enum(WORKFLOW_STATUSES) }), req.body);
      const doc = await applyTransition(cfg, String(req.params.id), to, userId, role);
      await logActivity(req, userId, `status:${to}`, cfg.entityType, doc._id);
      res.json({ data: doc });
    });

    router.get('/:id/versions', async (req, res) => {
      guard(res, cfg.read);
      const data = await ContentVersion.find({ entityType: cfg.entityType, entityId: String(req.params.id) })
        .select('version action changedBy createdAt')
        .populate('changedBy', 'name')
        .sort({ version: -1 })
        .limit(50)
        .lean();
      res.json({ data });
    });
  }

  return router;
}
