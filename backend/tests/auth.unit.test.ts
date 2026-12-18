import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { describe, expect, it, vi } from 'vitest';
import { env } from '../src/config/env.js';
import { hashPassword, passwordSchema, verifyPassword } from '../src/lib/password.js';
import { generateOpaqueToken, hashToken, signAccessToken, verifyAccessToken } from '../src/lib/tokens.js';
import { requirePermission } from '../src/middleware/auth.js';
import { registerBody } from '../src/modules/auth/auth.schemas.js';
import { sessionLabelFor, sessionOptions } from '../src/modules/users/academicSession.js';
import { hasPermission } from '../src/modules/users/permissions.js';
import { validatePreferencesForBoard } from '../src/modules/users/users.service.js';

describe('access tokens', () => {
  it('round-trips subject and role', () => {
    const t = signAccessToken({ sub: 'abc', role: 'student' });
    expect(verifyAccessToken(t)).toMatchObject({ sub: 'abc', role: 'student' });
  });

  it('rejects tampered, foreign and expired tokens', () => {
    const t = signAccessToken({ sub: 'abc', role: 'student' });
    expect(verifyAccessToken(t.slice(0, -2) + 'xx')).toBeNull();
    expect(verifyAccessToken(jwt.sign({ role: 'admin' }, 'another-secret-another-secret-123', { subject: 'abc', issuer: 'learnora' }))).toBeNull();
    const expired = jwt.sign({ role: 'student' }, env.JWT_ACCESS_SECRET, { subject: 'abc', issuer: 'learnora', expiresIn: -10 });
    expect(verifyAccessToken(expired)).toBeNull();
  });

  it('rejects the "none" algorithm', () => {
    const unsigned = jwt.sign({ role: 'admin' }, '', { algorithm: 'none', subject: 'abc', issuer: 'learnora' });
    expect(verifyAccessToken(unsigned)).toBeNull();
  });
});

describe('opaque tokens', () => {
  it('are random and stored only as a hash', () => {
    const a = generateOpaqueToken();
    expect(a).not.toBe(generateOpaqueToken());
    expect(hashToken(a)).toMatch(/^[a-f0-9]{64}$/);
    expect(hashToken(a)).toBe(hashToken(a));
  });
});

describe('passwords', () => {
  it('enforces the policy', () => {
    expect(passwordSchema.safeParse('short1').success).toBe(false);
    expect(passwordSchema.safeParse('onlyletters').success).toBe(false);
    expect(passwordSchema.safeParse('12345678').success).toBe(false);
    expect(passwordSchema.safeParse('study2026').success).toBe(true);
  });

  it('hashes and verifies', async () => {
    const h = await hashPassword('study2026');
    expect(h).not.toContain('study2026');
    expect(await verifyPassword('study2026', h)).toBe(true);
    expect(await verifyPassword('study2027', h)).toBe(false);
  });
});

describe('registration rules', () => {
  const base = { name: 'Asha Verma', email: 'asha@example.com', password: 'study2026' };

  it('requires a guardian email for under-18 students', () => {
    const r = registerBody.safeParse({ ...base, ageGroup: 'under_18' });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.path).toEqual(['guardianEmail']);
  });

  it('rejects using the student’s own email as guardian', () => {
    expect(registerBody.safeParse({ ...base, ageGroup: 'under_18', guardianEmail: 'ASHA@example.com' }).success).toBe(false);
  });

  it('normalises emails', () => {
    const r = registerBody.parse({ ...base, email: '  Asha@Example.COM ', ageGroup: 'adult' });
    expect(r.email).toBe('asha@example.com');
  });
});

describe('permissions', () => {
  it('keeps students out of staff powers', () => {
    expect(hasPermission('student', 'profile:self')).toBe(true);
    expect(hasPermission('student', 'content:publish')).toBe(false);
    expect(hasPermission('student', 'users:manage')).toBe(false);
  });

  it('separates authoring, verification and publishing', () => {
    expect(hasPermission('content_editor', 'content:create')).toBe(true);
    expect(hasPermission('content_editor', 'content:verify')).toBe(false);
    expect(hasPermission('reviewer', 'content:verify')).toBe(true);
    expect(hasPermission('reviewer', 'content:publish')).toBe(false);
    expect(hasPermission('admin', 'content:publish')).toBe(true);
    expect(hasPermission('nonsense', 'profile:self')).toBe(false);
  });

  it('middleware returns 403 for a student on an admin permission', () => {
    const next = vi.fn();
    requirePermission('users:manage')({} as never, { locals: { auth: { userId: 'x', role: 'student', status: 'active' } } } as never, next);
    expect(next.mock.calls[0]?.[0]).toMatchObject({ status: 403 });
    const ok = vi.fn();
    requirePermission('users:manage')({} as never, { locals: { auth: { userId: 'x', role: 'admin', status: 'active' } } } as never, ok);
    expect(ok).toHaveBeenCalledWith();
  });
});

describe('academic sessions', () => {
  it('switches in April', () => {
    expect(sessionLabelFor(new Date(2027, 2, 31))).toBe('2026-27');
    expect(sessionLabelFor(new Date(2027, 3, 1))).toBe('2027-28');
    expect(sessionLabelFor(new Date(2099, 5, 1))).toBe('2099-00');
  });

  it('offers current and next', () => {
    expect(sessionOptions(new Date(2026, 11, 18))).toEqual([
      { label: '2026-27', isCurrent: true },
      { label: '2027-28', isCurrent: false },
    ]);
  });
});

describe('preferences vs board', () => {
  const en = new Types.ObjectId();
  const hi = new Types.ObjectId();
  const mh = new Types.ObjectId();
  const cbse = { category: 'central', jurisdiction: new Types.ObjectId(), classes: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], mediums: [en, hi], streams: ['science', 'commerce', 'humanities'] };
  const now = new Date(2026, 11, 18);
  const ok = { board: 'b', medium: String(en), classLevel: 9, session: '2026-27' };

  it('accepts a valid selection', () => {
    expect(validatePreferencesForBoard(ok, cbse, now)).toEqual([]);
  });

  it('requires a stream for Classes 11–12 and rejects it below', () => {
    expect(validatePreferencesForBoard({ ...ok, classLevel: 11 }, cbse, now).map((i) => i.path)).toEqual(['stream']);
    expect(validatePreferencesForBoard({ ...ok, classLevel: 11, stream: 'science' }, cbse, now)).toEqual([]);
    expect(validatePreferencesForBoard({ ...ok, stream: 'science' }, cbse, now).map((i) => i.path)).toEqual(['stream']);
  });

  it('rejects classes, mediums and sessions the board does not offer', () => {
    const nios = { ...cbse, classes: [10, 12], streams: [] };
    const issues = validatePreferencesForBoard({ ...ok, medium: String(new Types.ObjectId()), session: '2020-21' }, nios, now);
    expect(issues.map((i) => i.path).sort()).toEqual(['classLevel', 'medium', 'session']);
  });

  it('ties State Boards to their own state', () => {
    const stateBoard = { ...cbse, category: 'state', jurisdiction: mh };
    expect(validatePreferencesForBoard({ ...ok, jurisdiction: String(new Types.ObjectId()) }, stateBoard, now).map((i) => i.path)).toEqual(['jurisdiction']);
    expect(validatePreferencesForBoard({ ...ok, jurisdiction: String(mh) }, stateBoard, now)).toEqual([]);
  });
});
