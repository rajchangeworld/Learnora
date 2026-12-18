import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

/**
 * Two kinds of token:
 *  - Access token: short-lived JWT, sent as `Authorization: Bearer …`, kept in memory by the client.
 *  - Opaque tokens (refresh, password reset, guardian consent): random strings.
 *    Only their SHA-256 hash is stored, so a database leak can't be replayed.
 */

export interface AccessPayload {
  sub: string;
  role: string;
}

const ISSUER = 'learnora';

export function signAccessToken(payload: AccessPayload): string {
  return jwt.sign({ role: payload.role }, env.JWT_ACCESS_SECRET, {
    subject: payload.sub,
    issuer: ISSUER,
    algorithm: 'HS256',
    expiresIn: env.JWT_ACCESS_TTL_MIN * 60,
  });
}

/** Returns the payload plus issued-at (seconds), or null when invalid/expired. */
export function verifyAccessToken(token: string): (AccessPayload & { iat: number }) | null {
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, { issuer: ISSUER, algorithms: ['HS256'] });
    if (typeof decoded === 'string' || !decoded.sub || typeof decoded.iat !== 'number') return null;
    return { sub: decoded.sub, role: String(decoded.role), iat: decoded.iat };
  } catch {
    return null;
  }
}

export function generateOpaqueToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

export const minutes = (n: number) => n * 60 * 1000;
export const days = (n: number) => n * 24 * 60 * 60 * 1000;
