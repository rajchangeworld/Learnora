import type { NextFunction, Request, Response } from 'express';
import { ApiError } from '../lib/ApiError.js';
import { verifyAccessToken } from '../lib/tokens.js';
import { hasPermission, type Permission } from '../modules/users/permissions.js';
import { User } from '../modules/users/user.model.js';

export interface AuthContext {
  userId: string;
  role: string;
  status: string;
}

/**
 * Requires a valid Bearer access token. Also re-reads the user so that
 * disabled accounts and tokens issued before a password change stop working
 * immediately rather than when the token expires.
 */
export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
  if (!token) return next(ApiError.unauthorized());

  const payload = verifyAccessToken(token);
  if (!payload) return next(new ApiError(401, 'UNAUTHORIZED', 'Your session has expired. Please sign in again.'));

  const user = await User.findById(payload.sub).select('role status passwordChangedAt').lean();
  if (!user) return next(ApiError.unauthorized());
  if (user.status === 'disabled') return next(ApiError.forbidden('This account has been disabled.'));
  if (user.status === 'deletion_requested') return next(ApiError.forbidden('This account is closed.'));
  if (user.passwordChangedAt && payload.iat * 1000 < user.passwordChangedAt.getTime() - 1000) {
    return next(new ApiError(401, 'UNAUTHORIZED', 'Your password was changed. Please sign in again.'));
  }

  res.locals.auth = { userId: String(user._id), role: user.role, status: user.status } satisfies AuthContext;
  next();
}

export function getAuth(res: Response): AuthContext {
  const auth = res.locals.auth as AuthContext | undefined;
  if (!auth) throw ApiError.unauthorized();
  return auth;
}

/** Use after requireAuth. */
export function requirePermission(...permissions: Permission[]) {
  return (_req: Request, res: Response, next: NextFunction) => {
    const { role } = getAuth(res);
    if (!permissions.every((p) => hasPermission(role, p))) return next(ApiError.forbidden());
    next();
  };
}

/** Attaches auth when a valid token is present; otherwise continues as a guest. */
export async function optionalAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return next();
  const payload = verifyAccessToken(header.slice(7));
  if (!payload) return next();
  const user = await User.findById(payload.sub).select('role status passwordChangedAt').lean();
  if (!user || user.status === 'disabled' || user.status === 'deletion_requested') return next();
  if (user.passwordChangedAt && payload.iat * 1000 < user.passwordChangedAt.getTime() - 1000) return next();
  res.locals.auth = { userId: String(user._id), role: user.role, status: user.status } satisfies AuthContext;
  next();
}

export function getOptionalAuth(res: Response): AuthContext | undefined {
  return res.locals.auth as AuthContext | undefined;
}
