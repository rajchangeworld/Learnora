/**
 * End-to-end: admin builds content through the CMS workflow, a student
 * onboards, studies, takes a test and sees results. Needs MongoDB (see README).
 */
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { Board } from '../src/modules/education/board.model.js';
import { Medium } from '../src/modules/education/medium.model.js';
import { sessionOptions } from '../src/modules/users/academicSession.js';
import { User } from '../src/modules/users/user.model.js';
import { seedReferenceData } from '../src/scripts/seedReferenceData.js';

let stop: (() => Promise<void>) | undefined;
let uri = process.env.MONGODB_TEST_URI;
if (!uri) {
  try {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    const server = await MongoMemoryServer.create();
    uri = server.getUri('learnora-platform-test');
    stop = async () => {
      await server.stop();
    };
  } catch (err) {
    console.warn(`[integration] skipped: no MongoDB available (${(err as Error).message.split('\n')[0]})`);
  }
}

describe.skipIf(!uri)('platform flow (MongoDB)', () => {
  const app = createApp();
  const H = (token: string) => ({ Authorization: `Bearer ${token}` });
  const tokens: Record<string, string> = {};
  const ids: Record<string, string> = {};
  const session = sessionOptions()[0]!.label;

  async function account(name: string, role: string) {
    const email = `${name}@example.com`;
    await request(app).post('/api/auth/register').send({ name: `${name} user`, email, password: 'study2026', ageGroup: 'adult' });
    await User.updateOne({ email }, { role });
    const login = await request(app).post('/api/auth/login').send({ email, password: 'study2026' });
    tokens[name] = login.body.data.accessToken;
  }

  const post = (who: string, path: string, body: unknown) => request(app).post(path).set(H(tokens[who]!)).send(body);
  const publish = async (resource: string, id: string) => {
    for (const to of ['under_review', 'verified', 'published']) {
      const r = await post('admin', `/api/admin/${resource}/${id}/transition`, { to });
      expect(r.status, `${resource} → ${to}: ${JSON.stringify(r.body)}`).toBe(200);
    }
  };

  beforeAll(async () => {
    await mongoose.connect(uri!);
    await mongoose.connection.dropDatabase();
    await seedReferenceData();
    await account('admin', 'super_admin');
    await account('editor', 'content_editor');
    await account('student', 'student');
    ids.board = String((await Board.findOne({ slug: 'cbse' }).lean())!._id);
    ids.en = String((await Medium.findOne({ code: 'en' }).lean())!._id);
  });

  afterAll(async () => {
    await mongoose.connection.dropDatabase().catch(() => undefined);
    await mongoose.disconnect();
    await stop?.();
  });

  it('builds the hierarchy through the CMS', async () => {
    const s = await post('admin', '/api/admin/sessions', { board: ids.board, label: session, isCurrent: true });
    expect(s.status).toBe(201);
    const subj = await post('admin', '/api/admin/subjects', { board: ids.board, classLevel: 10, name: 'Science', code: 'SCI' });
    ids.subject = subj.body.data._id;
    const sv = await post('admin', '/api/admin/syllabi', { subject: ids.subject, session: s.body.data._id, medium: ids.en, title: 'Science syllabus' });
    ids.syllabus = sv.body.data._id;
    await publish('syllabi', ids.syllabus!);
    const ch = await post('admin', '/api/admin/chapters', { syllabusVersion: ids.syllabus, title: 'Light — Reflection', order: 1 });
    expect(ch.body.data.slug).toBe('light-reflection');
    ids.chapter = ch.body.data._id;
    await publish('chapters', ids.chapter!);
  });

  it('refuses to publish content without a licence, and editors can’t publish', async () => {
    const m = await post('editor', '/api/admin/materials', {
      kind: 'detailed_notes', chapter: ids.chapter, title: 'Light notes', body: '## Reflection\nAngle of incidence = angle of reflection.',
      source: { kind: 'original', name: 'Learnora Editorial', license: 'unknown' },
    });
    expect(m.status).toBe(201);
    ids.material = m.body.data._id;
    expect((await post('editor', `/api/admin/materials/${ids.material}/transition`, { to: 'under_review' })).status).toBe(200);
    expect((await post('editor', `/api/admin/materials/${ids.material}/transition`, { to: 'verified' })).status).toBe(403);
    expect((await post('admin', `/api/admin/materials/${ids.material}/transition`, { to: 'verified' })).status).toBe(200);
    const blocked = await post('admin', `/api/admin/materials/${ids.material}/transition`, { to: 'published' });
    expect(blocked.status).toBe(400);
    expect(blocked.body.error.message).toMatch(/licence/);
    await request(app).patch(`/api/admin/materials/${ids.material}`).set(H(tokens.admin!)).send({ source: { kind: 'original', name: 'Learnora Editorial', license: 'original' } });
    expect((await post('admin', `/api/admin/materials/${ids.material}/transition`, { to: 'published' })).status).toBe(200);
    const versions = await request(app).get(`/api/admin/materials/${ids.material}/versions`).set(H(tokens.admin!));
    expect(versions.body.data.length).toBeGreaterThanOrEqual(5);
  });

  it('keeps students out of the CMS', async () => {
    expect((await request(app).get('/api/admin/materials').set(H(tokens.student!))).status).toBe(403);
    expect((await post('student', '/api/admin/materials', {})).status).toBe(403);
    expect((await request(app).get('/api/admin/users').set(H(tokens.student!))).status).toBe(403);
  });

  it('creates questions and a test, validating answers', async () => {
    const source = { kind: 'original', name: 'Learnora Editorial', license: 'original' };
    const bad = await post('admin', '/api/admin/questions', { type: 'single', stem: 'Pick', options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }], answer: 'z', source });
    expect(bad.status).toBe(400);
    const q1 = await post('admin', '/api/admin/questions', { type: 'single', stem: 'Mirror type in a car’s rear view?', options: [{ id: 'a', text: 'Concave' }, { id: 'b', text: 'Convex' }], answer: 'b', explanation: 'Wider field of view.', marks: 4, negativeMarks: 1, chapter: ids.chapter, source });
    const q2 = await post('admin', '/api/admin/questions', { type: 'short', stem: 'Define the focal length.', answer: 'Distance between pole and focus', marks: 2, chapter: ids.chapter, source });
    ids.q1 = q1.body.data._id;
    ids.q2 = q2.body.data._id;
    const t = await post('admin', '/api/admin/tests', { title: 'Light test', category: 'chapter', board: ids.board, classLevel: 10, chapter: ids.chapter, durationMinutes: 10, questions: [{ question: ids.q1 }, { question: ids.q2 }] });
    ids.test = t.body.data._id;
    expect((await post('admin', `/api/admin/tests/${ids.test}/transition`, { to: 'under_review' })).status).toBe(200);
    await post('admin', `/api/admin/tests/${ids.test}/transition`, { to: 'verified' });
    expect((await post('admin', `/api/admin/tests/${ids.test}/transition`, { to: 'published' })).status).toBe(400); // questions not published
    await publish('questions', ids.q1!);
    await publish('questions', ids.q2!);
    expect((await post('admin', `/api/admin/tests/${ids.test}/transition`, { to: 'published' })).status).toBe(200);
  });

  it('shows the student only their syllabus, with honest stats', async () => {
    await request(app).put('/api/student/preferences').set(H(tokens.student!)).send({ board: ids.board, medium: ids.en, classLevel: 10, session });
    const subjects = await request(app).get('/api/student/subjects').set(H(tokens.student!));
    expect(subjects.body.data).toEqual([expect.objectContaining({ name: 'Science', hasSyllabus: true, chapters: { total: 1, completed: 0 } })]);
    const chapter = await request(app).get(`/api/chapters/${ids.chapter}`).set(H(tokens.student!));
    expect(chapter.body.data.chapter.contentStats).toMatchObject({ detailed_notes: 1, questions: 2, tests: 1 });
    expect(chapter.body.data.progress).toBe('in_progress');
    const notes = await request(app).get(`/api/notes/${ids.material}`);
    expect(notes.body.data.body).toContain('Reflection');
  });

  it('runs an exam without leaking answers, then grades it', async () => {
    const start = await post('student', `/api/tests/${ids.test}/start`, {});
    expect(start.status).toBe(201);
    expect(JSON.stringify(start.body)).not.toMatch(/"answer"|explanation|Wider field/);
    const attemptId = start.body.data.attempt._id;

    const again = await post('student', `/api/tests/${ids.test}/start`, {});
    expect(again.body.data.attempt._id).toBe(attemptId); // resumes, no second attempt

    expect((await request(app).get(`/api/tests/attempts/${attemptId}/result`).set(H(tokens.student!))).status).toBe(400);
    await request(app).patch(`/api/attempts/${attemptId}/responses`).set(H(tokens.student!)).send({ responses: [{ question: ids.q1, value: 'b', markedForReview: true }] });
    const submit = await post('student', `/api/tests/${ids.test}/submit`, { attemptId, responses: [{ question: ids.q2, value: 'The distance from pole to focus' }] });
    expect(submit.body.data.alreadySubmitted).toBe(false);
    expect((await post('student', `/api/tests/${ids.test}/submit`, { attemptId })).body.data.alreadySubmitted).toBe(true);

    const result = await request(app).get(`/api/tests/attempts/${attemptId}/result`).set(H(tokens.student!));
    expect(result.body.data.result).toMatchObject({ totalMarks: 6, obtainedMarks: 4, correct: 1, pending: 1 });
    expect(result.body.data.questions[0].explanation).toBe('Wider field of view.');
    expect(result.body.data.pendingManualReview).toBe(true);

    // Another student can't read it
    await account('other', 'student');
    expect((await request(app).get(`/api/tests/attempts/${attemptId}/result`).set(H(tokens.other!))).status).toBe(404);

    const evaluated = await post('admin', `/api/admin/attempts/${attemptId}/evaluate`, { evaluations: [{ question: ids.q2, marks: 2, feedback: 'Good' }] });
    expect(evaluated.body.data).toMatchObject({ pendingManualReview: false, result: { obtainedMarks: 6, percentage: 100 } });
    const tooMany = await post('admin', `/api/admin/attempts/${attemptId}/evaluate`, { evaluations: [{ question: ids.q2, marks: 5 }] });
    expect(tooMany.status).toBe(400);
  });

  it('builds dashboard, analytics, notifications and search for the student', async () => {
    const dash = await request(app).get('/api/student/dashboard').set(H(tokens.student!));
    expect(dash.status).toBe(200);
    expect(dash.body.data.syllabus.total).toBe(1);
    expect(dash.body.data.recentResults).toHaveLength(1);
    const analytics = await request(app).get('/api/student/analytics').set(H(tokens.student!));
    expect(analytics.body.data).toMatchObject({ testsTaken: 1, averagePercentage: 100 });
    const notes = await request(app).get('/api/notifications').set(H(tokens.student!));
    expect(notes.body.data.map((n: { type: string }) => n.type)).toEqual(expect.arrayContaining(['new_material', 'new_test']));
    const search = await request(app).get('/api/search?q=light').set(H(tokens.student!));
    expect(search.body.data.chapters).toHaveLength(1);
  });

  it('handles doubts privately between student and staff', async () => {
    const d = await post('student', '/api/doubts', { title: 'Mirror formula', body: 'How do I apply the sign convention?' });
    const doubtId = d.body.data._id;
    expect((await request(app).get(`/api/doubts/${doubtId}`).set(H(tokens.other!))).status).toBe(404);
    const reply = await post('admin', `/api/doubts/${doubtId}/replies`, { body: 'Measure distances from the pole.' });
    expect(reply.body.data.status).toBe('answered');
  });
});
