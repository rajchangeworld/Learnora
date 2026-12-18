/**
 * Integration tests against a real MongoDB.
 *
 * Uses MONGODB_TEST_URI if set, otherwise starts mongodb-memory-server
 * (which downloads a mongod binary on first run). If neither is available
 * the suite is skipped rather than failing.
 */
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { Board } from '../src/modules/education/board.model.js';
import { seedReferenceData } from '../src/scripts/seedReferenceData.js';

let stop: (() => Promise<void>) | undefined;
let uri = process.env.MONGODB_TEST_URI;

if (!uri) {
  try {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    const server = await MongoMemoryServer.create();
    uri = server.getUri('learnora-test');
    stop = async () => {
      await server.stop();
    };
  } catch (err) {
    console.warn(`[integration] skipped: no MongoDB available (${(err as Error).message.split('\n')[0]})`);
  }
}

describe.skipIf(!uri)('education API (MongoDB)', () => {
  const app = createApp();

  beforeAll(async () => {
    await mongoose.connect(uri!);
    await mongoose.connection.dropDatabase();
    await seedReferenceData();
  });

  afterAll(async () => {
    await mongoose.connection.dropDatabase().catch(() => undefined);
    await mongoose.disconnect();
    await stop?.();
  });

  it('seeds all 28 states, 8 UTs and the national jurisdiction', async () => {
    const res = await request(app).get('/api/jurisdictions');
    expect(res.status).toBe(200);
    const types = res.body.data.map((j: { type: string }) => j.type);
    expect(types.filter((t: string) => t === 'state')).toHaveLength(28);
    expect(types.filter((t: string) => t === 'union_territory')).toHaveLength(8);
    expect(types.filter((t: string) => t === 'national')).toHaveLength(1);
  });

  it('seed is idempotent', async () => {
    const again = await seedReferenceData();
    expect(again).toEqual({ jurisdictions: 37, mediums: 13, boards: 3 });
  });

  it('lists boards with populated jurisdiction and mediums, never exposing internal fields', async () => {
    const res = await request(app).get('/api/boards');
    expect(res.status).toBe(200);
    expect(res.body.meta).toMatchObject({ page: 1, total: 3 });
    const cbse = res.body.data.find((b: { slug: string }) => b.slug === 'cbse');
    expect(cbse.jurisdiction.code).toBe('IN');
    expect(cbse.mediums.map((m: { code: string }) => m.code).sort()).toEqual(['en', 'hi']);
    expect(cbse.availability).toBe('coming_soon');
    expect(cbse.verification).toEqual({ status: 'pending' });
    expect(cbse.sortOrder).toBeUndefined();
  });

  it('filters by category, jurisdiction code and search text', async () => {
    expect((await request(app).get('/api/boards?category=other')).body.data).toHaveLength(1);
    expect((await request(app).get('/api/boards?jurisdiction=IN')).body.data).toHaveLength(3);
    expect((await request(app).get('/api/boards?jurisdiction=MH')).body.data).toHaveLength(0);
    const q = await request(app).get('/api/boards?q=cisc');
    expect(q.body.data.map((b: { slug: string }) => b.slug)).toEqual(['cisce']);
  });

  it('escapes regex characters in search', async () => {
    const res = await request(app).get('/api/boards?q=' + encodeURIComponent('.*'));
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(0);
  });

  it('paginates', async () => {
    const res = await request(app).get('/api/boards?limit=2&page=2');
    expect(res.body.data).toHaveLength(1);
    expect(res.body.meta).toMatchObject({ page: 2, limit: 2, total: 3, totalPages: 2 });
  });

  it('gets a board by slug and its classes grouped by stage', async () => {
    const board = await request(app).get('/api/boards/nios');
    expect(board.status).toBe(200);
    const classes = await request(app).get(`/api/boards/${board.body.data._id}/classes`);
    expect(classes.body.data).toEqual([
      { level: 10, label: 'Class 10', stage: 'secondary', streams: [] },
      { level: 12, label: 'Class 12', stage: 'senior_secondary', streams: [] },
    ]);
  });

  it('hides boards marked hidden', async () => {
    await Board.updateOne({ slug: 'nios' }, { availability: 'hidden' });
    expect((await request(app).get('/api/boards/nios')).status).toBe(404);
    expect((await request(app).get('/api/boards')).body.meta.total).toBe(2);
    await Board.updateOne({ slug: 'nios' }, { availability: 'coming_soon' });
  });

  it('counts boards per jurisdiction', async () => {
    const res = await request(app).get('/api/jurisdictions?type=national');
    expect(res.body.data).toEqual([expect.objectContaining({ code: 'IN', boardCount: 3 })]);
  });

  it('rejects invalid board classes on save', async () => {
    const b = new Board({ name: 'X', abbreviation: 'X', slug: 'x', category: 'other', jurisdiction: new mongoose.Types.ObjectId(), classes: [13] });
    await expect(b.validate()).rejects.toThrow(/between 1 and 12/);
  });
});
