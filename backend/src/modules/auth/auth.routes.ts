import { Router, type CookieOptions, type Response } from 'express';
import { isProd } from '../../config/env.js';
import { getAuth, requireAuth } from '../../middleware/auth.js';
import { authLimiter } from '../../middleware/rateLimit.js';
import { getValidated, validate } from '../../middleware/validate.js';
import { toPublicUser } from '../users/users.service.js';
import {
  forgotPasswordBody,
  guardianConsentBody,
  loginBody,
  registerBody,
  resetPasswordBody,
  type LoginBody,
  type RegisterBody,
} from './auth.schemas.js';
import * as auth from './auth.service.js';
import type { IssuedSession } from './auth.service.js';

export const REFRESH_COOKIE = 'lr_rt';

const cookieBase: CookieOptions = {
  httpOnly: true,
  secure: isProd,
  // Lax blocks cross-site POSTs carrying the cookie (CSRF) while keeping normal navigation working.
  // If the API and frontend live on different sites in production, switch to 'none' (+ secure).
  sameSite: 'lax',
  path: '/api/auth',
};

function sendSession(res: Response, status: number, session: IssuedSession, user: unknown) {
  res.cookie(REFRESH_COOKIE, session.refreshToken, { ...cookieBase, expires: session.refreshExpiresAt });
  res.set('Cache-Control', 'no-store');
  res.status(status).json({ data: { user, accessToken: session.accessToken } });
}

export const authRouter = Router();
authRouter.use(authLimiter);

authRouter.post('/register', validate({ body: registerBody }), async (req, res) => {
  const { user, session } = await auth.register(getValidated<RegisterBody>(res, 'body'), req.get('user-agent'));
  sendSession(res, 201, session, user);
});

authRouter.post('/login', validate({ body: loginBody }), async (req, res) => {
  const { user, session } = await auth.login(getValidated<LoginBody>(res, 'body'), req.get('user-agent'));
  sendSession(res, 200, session, user);
});

authRouter.post('/refresh', async (req, res) => {
  try {
    const { user, session } = await auth.refresh(req.cookies?.[REFRESH_COOKIE], req.get('user-agent'));
    sendSession(res, 200, session, user);
  } catch (err) {
    res.clearCookie(REFRESH_COOKIE, cookieBase);
    throw err;
  }
});

authRouter.post('/logout', async (req, res) => {
  await auth.logout(req.cookies?.[REFRESH_COOKIE]);
  res.clearCookie(REFRESH_COOKIE, cookieBase);
  res.status(204).end();
});

authRouter.post('/forgot-password', validate({ body: forgotPasswordBody }), async (_req, res) => {
  const { email } = getValidated<{ email: string }>(res, 'body');
  await auth.forgotPassword(email);
  res.json({ data: { message: 'If an account exists for that email, we’ve sent a reset link.' } });
});

authRouter.post('/reset-password', validate({ body: resetPasswordBody }), async (_req, res) => {
  const { token, password } = getValidated<{ token: string; password: string }>(res, 'body');
  await auth.resetPassword(token, password);
  res.clearCookie(REFRESH_COOKIE, cookieBase);
  res.json({ data: { message: 'Your password has been changed. Please sign in.' } });
});

authRouter.post('/guardian-consent', validate({ body: guardianConsentBody }), async (_req, res) => {
  const { token, approve } = getValidated<{ token: string; approve: boolean }>(res, 'body');
  res.json({ data: await auth.respondToGuardianConsent(token, approve) });
});

authRouter.post('/guardian-consent/resend', requireAuth, async (_req, res) => {
  await auth.resendGuardianConsent(getAuth(res).userId);
  res.json({ data: { message: 'We’ve sent the approval email again.' } });
});

authRouter.get('/me', requireAuth, async (_req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ data: await toPublicUser(getAuth(res).userId) });
});
