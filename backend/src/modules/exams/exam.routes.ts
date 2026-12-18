import { Router } from 'express';
import { z } from 'zod';
import { getAuth, getOptionalAuth, optionalAuth, requireAuth, requirePermission } from '../../middleware/auth.js';
import { getValidated, validate } from '../../middleware/validate.js';
import { hasPermission } from '../users/permissions.js';
import { TEST_CATEGORIES } from './exam.models.js';
import * as exams from './exam.service.js';

const id = z.string().regex(/^[a-f\d]{24}$/i, 'Must be a valid id');
const responses = z
  .array(z.object({ question: id, value: z.unknown().optional(), markedForReview: z.boolean().optional() }))
  .max(400);

export const examRouter = Router();

const listQuery = z.object({
  category: z.enum(TEST_CATEGORIES).optional(),
  subject: id.optional(),
  chapter: id.optional(),
  board: id.optional(),
  classLevel: z.coerce.number().int().min(1).max(12).optional(),
});
examRouter.get('/tests', optionalAuth, validate({ query: listQuery }), async (_req, res) => {
  res.json({ data: await exams.listTests(getValidated(res, 'query'), getOptionalAuth(res)?.userId) });
});

// Attempt routes before /tests/:id so "attempts" isn't read as an id.
examRouter.get('/tests/attempts', requireAuth, async (_req, res) => {
  res.json({ data: await exams.listMyAttempts(getAuth(res).userId) });
});
examRouter.get('/tests/attempts/:id/result', requireAuth, async (req, res) => {
  const { userId, role } = getAuth(res);
  res.set('Cache-Control', 'no-store');
  res.json({ data: await exams.getResult(String(req.params.id), { userId, canEvaluate: hasPermission(role, 'attempts:evaluate') }) });
});

examRouter.get('/tests/:id', optionalAuth, validate({ params: z.object({ id }) }), async (req, res) => {
  res.json({ data: await exams.getTestInfo(String(req.params.id), getOptionalAuth(res)?.userId) });
});

examRouter.post('/tests/:id/start', requireAuth, validate({ params: z.object({ id }) }), async (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.status(201).json({ data: await exams.startAttempt(String(req.params.id), getAuth(res).userId) });
});

const submitBody = z.object({ attemptId: id, responses: responses.optional() });
examRouter.post('/tests/:id/submit', requireAuth, validate({ body: submitBody }), async (_req, res) => {
  const { attemptId, responses: r } = getValidated<z.infer<typeof submitBody>>(res, 'body');
  res.json({ data: await exams.submitAttempt(attemptId, getAuth(res).userId, r as exams.ResponseInput[] | undefined) });
});

examRouter.get('/attempts/:id', requireAuth, async (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ data: await exams.resumeAttempt(String(req.params.id), getAuth(res).userId) });
});

examRouter.patch('/attempts/:id/responses', requireAuth, validate({ body: z.object({ responses }) }), async (req, res) => {
  const body = getValidated<{ responses: exams.ResponseInput[] }>(res, 'body');
  res.json({ data: await exams.saveResponses(String(req.params.id), getAuth(res).userId, body.responses) });
});

// Manual evaluation of written answers (teachers / admins)
examRouter.get('/admin/evaluations', requireAuth, requirePermission('attempts:evaluate'), async (_req, res) => {
  res.json({ data: await exams.pendingEvaluations() });
});
const evaluateBody = z.object({
  evaluations: z.array(z.object({ question: id, marks: z.coerce.number().min(0), feedback: z.string().trim().max(2000).optional() })).min(1).max(200),
});
examRouter.post('/admin/attempts/:id/evaluate', requireAuth, requirePermission('attempts:evaluate'), validate({ body: evaluateBody }), async (req, res) => {
  const { evaluations } = getValidated<z.infer<typeof evaluateBody>>(res, 'body');
  res.json({ data: await exams.evaluateAttempt(String(req.params.id), evaluations, getAuth(res).userId) });
});
