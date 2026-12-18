import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';

// These tests don't need a database: they cover the HTTP pipeline itself.
const app = createApp();

describe('HTTP pipeline', () => {
  it('reports degraded health when the database is not connected', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(503);
    expect(res.body.data).toMatchObject({ status: 'degraded', database: 'down' });
  });

  it('returns a JSON 404 envelope for unknown routes', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('validates query parameters before touching the database', async () => {
    const res = await request(app).get('/api/boards?limit=500&category=nope');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    const paths = res.body.error.details.map((d: { path: string }) => d.path);
    expect(paths).toEqual(expect.arrayContaining(['limit', 'category']));
  });

  it('rejects invalid board ids', async () => {
    const res = await request(app).get('/api/boards/not-an-id/classes');
    expect(res.status).toBe(400);
  });

  it('rejects malformed JSON bodies cleanly', async () => {
    const res = await request(app).post('/api/boards').set('Content-Type', 'application/json').send('{bad');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BAD_REQUEST');
  });

  it('sets security headers', async () => {
    const res = await request(app).get('/api/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});

describe('auth HTTP pipeline (no database needed)', () => {
  it('rejects protected routes without a token', async () => {
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    expect((await request(app).put('/api/student/preferences').send({})).status).toBe(401);
    expect((await request(app).patch('/api/users/me').send({ name: 'X' })).status).toBe(401);
  });

  it('rejects forged tokens', async () => {
    const res = await request(app).get('/api/auth/me').set('Authorization', 'Bearer not.a.jwt');
    expect(res.status).toBe(401);
    expect(res.body.error.message).toMatch(/expired|sign in/i);
  });

  it('validates registration and reports every field problem', async () => {
    const res = await request(app).post('/api/auth/register').send({ name: 'A', email: 'nope', password: 'short', ageGroup: 'under_18' });
    expect(res.status).toBe(400);
    const paths = res.body.error.details.map((d: { path: string }) => d.path);
    expect(paths).toEqual(expect.arrayContaining(['name', 'email', 'password']));
  });

  it('returns 401 on refresh without a cookie', async () => {
    expect((await request(app).post('/api/auth/refresh')).status).toBe(401);
  });

  it('serves academic session options', async () => {
    const res = await request(app).get('/api/academic-sessions/options');
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.data[0].isCurrent).toBe(true);
  });
});

describe('phase 3–10 HTTP pipeline (no database needed)', () => {
  it('protects admin, exam and student APIs', async () => {
    for (const [method, path] of [
      ['get', '/api/admin/materials'],
      ['post', '/api/admin/materials/transition'],
      ['get', '/api/admin/users'],
      ['post', '/api/admin/uploads'],
      ['post', '/api/tests/0123456789abcdef01234567/start'],
      ['patch', '/api/attempts/0123456789abcdef01234567/responses'],
      ['get', '/api/student/dashboard'],
      ['get', '/api/doubts'],
      ['get', '/api/notifications'],
    ] as const) {
      const res = await request(app)[method](path);
      expect(res.status, `${method} ${path}`).toBe(401);
    }
  });

  it('validates public queries before touching the database', async () => {
    expect((await request(app).get('/api/search?q=a')).status).toBe(400);
    expect((await request(app).get('/api/papers?year=1800')).status).toBe(400);
    expect((await request(app).get('/api/chapters/not-an-id')).status).toBe(400);
    expect((await request(app).get('/api/subjects?board=x&classLevel=13')).status).toBe(400);
  });

  it('blocks path traversal in uploads', async () => {
    const res = await request(app).get('/uploads/..%2f..%2fpackage.json');
    expect([400, 403, 404]).toContain(res.status);
    expect(res.text).not.toContain('learnora-backend');
  });
});
