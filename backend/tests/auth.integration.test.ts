/**
 * End-to-end auth flows against a real MongoDB.
 * Same database rules as education.integration.test.ts (MONGODB_TEST_URI,
 * else mongodb-memory-server, else skipped).
 */
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { getMailer, type MemoryMailer } from '../src/lib/mailer.js';
import { Board } from '../src/modules/education/board.model.js';
import { Medium } from '../src/modules/education/medium.model.js';
import { User } from '../src/modules/users/user.model.js';
import { seedReferenceData } from '../src/scripts/seedReferenceData.js';
import { sessionOptions } from '../src/modules/users/academicSession.js';

let stop: (() => Promise<void>) | undefined;
let uri = process.env.MONGODB_TEST_URI;
if (!uri) {
  try {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    const server = await MongoMemoryServer.create();
    uri = server.getUri('learnora-auth-test');
    stop = async () => {
      await server.stop();
    };
  } catch (err) {
    console.warn(`[integration] skipped: no MongoDB available (${(err as Error).message.split('\n')[0]})`);
  }
}

const mailer = () => getMailer() as MemoryMailer;
const tokenFrom = (text: string) => decodeURIComponent(/token=([^\s]+)/.exec(text)![1]!);
const cookieFrom = (res: request.Response) =>
  ([] as string[]).concat(res.headers['set-cookie'] ?? []).find((c) => c.startsWith('lr_rt='))?.split(';')[0];

describe.skipIf(!uri)('auth API (MongoDB)', () => {
  const app = createApp();
  const adult = { name: 'Ravi Kumar', email: 'ravi@example.com', password: 'study2026', ageGroup: 'adult' };

  beforeAll(async () => {
    await mongoose.connect(uri!);
    await mongoose.connection.dropDatabase();
    await seedReferenceData();
    await User.init();
  });

  afterAll(async () => {
    await mongoose.connection.dropDatabase().catch(() => undefined);
    await mongoose.disconnect();
    await stop?.();
  });

  it('registers an adult, sets a refresh cookie and never returns secrets', async () => {
    const res = await request(app).post('/api/auth/register').send(adult);
    expect(res.status).toBe(201);
    expect(res.body.data.accessToken).toBeTypeOf('string');
    expect(res.body.data.user).toMatchObject({ email: 'ravi@example.com', role: 'student', status: 'active', onboardingCompleted: false });
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|study2026|\$2[aby]\$/);
    const cookie = ([] as string[]).concat(res.headers['set-cookie'] ?? []).join(';');
    expect(cookie).toMatch(/lr_rt=.+HttpOnly/i);
  });

  it('rejects duplicate emails', async () => {
    const res = await request(app).post('/api/auth/register').send({ ...adult, email: 'RAVI@example.com' });
    expect(res.status).toBe(409);
  });

  it('holds under-18 accounts until a guardian approves', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Meera Joshi', email: 'meera@example.com', password: 'study2026', ageGroup: 'under_18', guardianEmail: 'parent@example.com',
    });
    expect(res.body.data.user.status).toBe('pending_guardian_consent');
    expect(res.body.data.user.guardian.email).toBe('pa••••@example.com');

    const mail = mailer().last('guardian_consent')!;
    expect(mail.to).toBe('parent@example.com');
    const approve = await request(app).post('/api/auth/guardian-consent').send({ token: tokenFrom(mail.text), approve: true });
    expect(approve.body.data).toEqual({ studentFirstName: 'Meera', approved: true });

    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${res.body.data.accessToken}`);
    expect(me.body.data.status).toBe('active');

    const reuse = await request(app).post('/api/auth/guardian-consent').send({ token: tokenFrom(mail.text), approve: true });
    expect(reuse.status).toBe(400);
  });

  it('uses one message for unknown email and wrong password, then locks after 5 failures', async () => {
    const unknown = await request(app).post('/api/auth/login').send({ email: 'nobody@example.com', password: 'x' });
    const wrong = await request(app).post('/api/auth/login').send({ email: adult.email, password: 'wrong' });
    expect(unknown.status).toBe(401);
    expect(wrong.body.error.message).toBe(unknown.body.error.message);

    for (let i = 0; i < 4; i++) await request(app).post('/api/auth/login').send({ email: adult.email, password: 'wrong' });
    const locked = await request(app).post('/api/auth/login').send(adult);
    expect(locked.status).toBe(429);
    await User.updateOne({ email: adult.email }, { $unset: { lockedUntil: 1 } });
  });

  it('rotates refresh tokens and revokes the family on reuse', async () => {
    const login = await request(app).post('/api/auth/login').send(adult);
    const first = cookieFrom(login)!;

    const r1 = await request(app).post('/api/auth/refresh').set('Cookie', first);
    expect(r1.status).toBe(200);
    const second = cookieFrom(r1)!;
    expect(second).not.toBe(first);

    const replay = await request(app).post('/api/auth/refresh').set('Cookie', first);
    expect(replay.status).toBe(401);
    const afterTheft = await request(app).post('/api/auth/refresh').set('Cookie', second);
    expect(afterTheft.status).toBe(401);
  });

  it('logs out', async () => {
    const login = await request(app).post('/api/auth/login').send(adult);
    const cookie = cookieFrom(login)!;
    expect((await request(app).post('/api/auth/logout').set('Cookie', cookie)).status).toBe(204);
    expect((await request(app).post('/api/auth/refresh').set('Cookie', cookie)).status).toBe(401);
  });

  it('resets a password with a one-time link and signs out old sessions', async () => {
    const login = await request(app).post('/api/auth/login').send(adult);
    const oldAccess = login.body.data.accessToken;

    const forgot = await request(app).post('/api/auth/forgot-password').send({ email: adult.email });
    expect(forgot.status).toBe(200);
    const silent = await request(app).post('/api/auth/forgot-password').send({ email: 'nobody@example.com' });
    expect(silent.body).toEqual(forgot.body);

    const token = tokenFrom(mailer().last('password_reset')!.text);
    await new Promise((r) => setTimeout(r, 1100)); // iat has 1s resolution
    expect((await request(app).post('/api/auth/reset-password').send({ token, password: 'newpass2026' })).status).toBe(200);
    expect((await request(app).post('/api/auth/reset-password').send({ token, password: 'again2026' })).status).toBe(400);

    expect((await request(app).get('/api/auth/me').set('Authorization', `Bearer ${oldAccess}`)).status).toBe(401);
    expect((await request(app).post('/api/auth/refresh').set('Cookie', cookieFrom(login)!)).status).toBe(401);
    expect((await request(app).post('/api/auth/login').send({ ...adult, password: 'newpass2026' })).status).toBe(200);
    adult.password = 'newpass2026';
  });

  it('saves onboarding preferences only when they match the board', async () => {
    const login = await request(app).post('/api/auth/login').send(adult);
    const auth = { Authorization: `Bearer ${login.body.data.accessToken}` };
    const cbse = await Board.findOne({ slug: 'cbse' }).lean();
    const en = await Medium.findOne({ code: 'en' }).lean();
    const ta = await Medium.findOne({ code: 'ta' }).lean();
    const session = sessionOptions()[0]!.label;

    const bad = await request(app).put('/api/student/preferences').set(auth)
      .send({ board: String(cbse!._id), medium: String(ta!._id), classLevel: 11, session });
    expect(bad.status).toBe(400);
    expect(bad.body.error.details.map((d: { path: string }) => d.path).sort()).toEqual(['medium', 'stream']);

    const good = await request(app).put('/api/student/preferences').set(auth)
      .send({ board: String(cbse!._id), medium: String(en!._id), classLevel: 11, stream: 'science', session });
    expect(good.status).toBe(200);
    expect(good.body.data).toMatchObject({
      onboardingCompleted: true,
      stage: 'senior_secondary',
      preferences: { classLevel: 11, stream: 'science', session, board: { abbreviation: 'CBSE' }, medium: { code: 'en' } },
    });
  });

  it('closes an account on deletion request', async () => {
    const login = await request(app).post('/api/auth/login').send(adult);
    const auth = { Authorization: `Bearer ${login.body.data.accessToken}` };
    expect((await request(app).post('/api/users/me/deletion-request').set(auth).send({ password: 'wrong' })).status).toBe(400);
    expect((await request(app).post('/api/users/me/deletion-request').set(auth).send({ password: adult.password })).status).toBe(200);
    expect((await request(app).get('/api/auth/me').set(auth)).status).toBe(403);
    expect((await request(app).post('/api/auth/login').send(adult)).status).toBe(403);
  });
});
