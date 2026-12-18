import { Router } from 'express';
import { getAuth, requireAuth, requirePermission } from '../../middleware/auth.js';
import { getValidated, validate } from '../../middleware/validate.js';
import { sessionOptions } from './academicSession.js';
import {
  changePasswordBody,
  deletionRequestBody,
  preferencesBody,
  updateProfileBody,
  type PreferencesBody,
} from './users.schemas.js';
import * as users from './users.service.js';

export const usersRouter = Router();

/** Session choices for onboarding (public: no personal data). */
usersRouter.get('/academic-sessions/options', (_req, res) => {
  res.json({ data: sessionOptions() });
});

usersRouter.use(['/users', '/student'], requireAuth, requirePermission('profile:self'), (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

usersRouter.patch('/users/me', validate({ body: updateProfileBody }), async (_req, res) => {
  const { name } = getValidated<{ name: string }>(res, 'body');
  res.json({ data: await users.updateProfile(getAuth(res).userId, name) });
});

usersRouter.post('/users/me/password', validate({ body: changePasswordBody }), async (_req, res) => {
  const { currentPassword, newPassword } = getValidated<{ currentPassword: string; newPassword: string }>(res, 'body');
  await users.changePassword(getAuth(res).userId, currentPassword, newPassword);
  res.json({ data: { message: 'Password changed. Please sign in again on your other devices.' } });
});

usersRouter.post('/users/me/deletion-request', validate({ body: deletionRequestBody }), async (_req, res) => {
  const { password } = getValidated<{ password: string }>(res, 'body');
  await users.requestDeletion(getAuth(res).userId, password);
  res.clearCookie('lr_rt', { path: '/api/auth' });
  res.json({ data: { message: 'Your account is closed. Your data will be deleted within 30 days.' } });
});

usersRouter.put('/student/preferences', validate({ body: preferencesBody }), async (_req, res) => {
  res.json({ data: await users.updatePreferences(getAuth(res).userId, getValidated<PreferencesBody>(res, 'body')) });
});
