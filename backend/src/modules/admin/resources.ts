/**
 * Every CMS-managed resource, declared once. See lib/crud.ts for the behaviour.
 */
import { Router } from 'express';
import { z } from 'zod';
import { ApiError } from '../../lib/ApiError.js';
import { defineResource, type ResourceConfig } from '../../lib/crud.js';
import { fileRef, httpUrl, isoDay, objectId, optionalId, sourceInput } from '../../lib/zod.js';
import { audienceForChapter, recomputeChapterStats } from '../../shared/hierarchy.js';
import { VERIFICATION_STATUSES } from '../../shared/contentMeta.js';
import { ACCESS_LEVELS, MATERIAL_KINDS, StudyMaterial, Video } from '../content/content.models.js';
import { AcademicSession } from '../education/academicSession.model.js';
import { Board, BOARD_AVAILABILITY, BOARD_CATEGORIES, STREAMS } from '../education/board.model.js';
import { Jurisdiction, JURISDICTION_TYPES } from '../education/jurisdiction.model.js';
import { Medium } from '../education/medium.model.js';
import { Subject } from '../education/subject.model.js';
import { Chapter, SyllabusVersion, Topic, Unit } from '../education/syllabus.model.js';
import { Notification } from '../engagement/engagement.models.js';
import { DIFFICULTIES, Question, QUESTION_TYPES, Test, TEST_CATEGORIES } from '../exams/exam.models.js';
import { parseYouTubeId, slugify, validateQuestionShape, type QuestionShape } from '../exams/questionRules.js';
import { Announcement, ANNOUNCEMENT_CATEGORIES } from '../news/announcement.model.js';
import { EXAM_TYPES, QuestionPaper } from '../papers/paper.model.js';

const classLevel = z.coerce.number().int().min(1).max(12);
const text = (max: number) => z.string().trim().max(max);
const optText = (max: number) => text(max).optional().or(z.literal('').transform(() => undefined));
const optUrl = httpUrl.optional().or(z.literal('').transform(() => undefined));
const optDate = z.coerce.date().optional().or(z.literal('').transform(() => undefined));
const verificationInput = z.object({ status: z.enum(VERIFICATION_STATUSES), note: optText(500) }).optional();

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const stampVerification = (data: Record<string, any>, actorId: string) => {
  if (data.verification) data.verification = { ...data.verification, checkedAt: new Date(), checkedBy: actorId };
  return data;
};

const requireLicence = (doc: { source?: { license?: string } }) => {
  if (!doc.source || doc.source.license === 'unknown') {
    throw ApiError.badRequest('Set the source licence before publishing — we only publish content we have the right to share.');
  }
};

async function notifyChapterAudience(chapter: unknown, type: 'new_material' | 'new_video' | 'new_test', title: string, link: string) {
  const audience = await audienceForChapter(chapter);
  if (!audience.board) return;
  await Notification.create({ audience, type, title, link });
}

const onChapterContent =
  (type: 'new_material' | 'new_video' | 'new_test', linkBase: string, label: string) =>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async (doc: Record<string, any>, from: string, to: string) => {
    await recomputeChapterStats(doc.chapter);
    if (to === 'published' && from !== 'published' && doc.chapter) {
      await notifyChapterAudience(doc.chapter, type, `${label}: ${doc.title}`, `${linkBase}/${doc._id}`);
    }
  };

const resources: ResourceConfig[] = [
  // ── Education reference data ──────────────────────────────
  {
    name: 'boards',
    entityType: 'Board',
    model: Board,
    read: 'content:create',
    write: 'boards:manage',
    searchFields: ['name', 'abbreviation'],
    filters: ['category', 'availability', 'jurisdiction'],
    populate: [{ path: 'jurisdiction', select: 'name code' }],
    sort: { sortOrder: 1, name: 1 },
    schema: z.object({
      name: text(200).min(2),
      abbreviation: text(20).min(1),
      slug: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{1,80}$/, 'Lowercase letters, numbers and dashes'),
      category: z.enum(BOARD_CATEGORIES),
      jurisdiction: objectId,
      description: optText(1000),
      officialWebsite: optUrl,
      classes: z.array(classLevel).default([]),
      mediums: z.array(objectId).default([]),
      streams: z.array(z.enum(STREAMS)).default([]),
      examPattern: optText(2000),
      availability: z.enum(BOARD_AVAILABILITY).default('coming_soon'),
      verification: verificationInput,
      sortOrder: z.coerce.number().int().default(100),
    }),
    prepare: (d, { actorId }) => stampVerification(d, actorId),
  },
  {
    name: 'jurisdictions',
    entityType: 'Jurisdiction',
    model: Jurisdiction,
    read: 'content:create',
    write: 'boards:manage',
    searchFields: ['name', 'code'],
    filters: ['type'],
    sort: { type: 1, name: 1 },
    schema: z.object({
      name: text(120).min(2),
      code: z.string().trim().toUpperCase().regex(/^[A-Z]{2,4}$/),
      slug: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{1,80}$/),
      type: z.enum(JURISDICTION_TYPES),
      isActive: z.boolean().default(true),
    }),
  },
  {
    name: 'mediums',
    entityType: 'Medium',
    model: Medium,
    read: 'content:create',
    write: 'boards:manage',
    searchFields: ['name', 'code'],
    sort: { name: 1 },
    schema: z.object({
      name: text(60).min(2),
      nativeName: optText(60),
      code: z.string().trim().toLowerCase().regex(/^[a-z]{2,8}$/),
      script: optText(40),
      isActive: z.boolean().default(true),
    }),
  },
  {
    name: 'sessions',
    entityType: 'AcademicSession',
    model: AcademicSession,
    read: 'content:create',
    write: 'boards:manage',
    filters: ['board'],
    populate: [{ path: 'board', select: 'abbreviation' }],
    sort: { label: -1 },
    schema: z.object({
      board: objectId,
      label: z.string().regex(/^\d{4}-\d{2}$/, 'Use the form 2026-27'),
      startDate: optDate,
      endDate: optDate,
      isCurrent: z.boolean().default(false),
    }),
  },
  {
    name: 'subjects',
    entityType: 'Subject',
    model: Subject,
    read: 'content:create',
    write: 'boards:manage',
    searchFields: ['name', 'code'],
    filters: ['board', 'classLevel'],
    populate: [{ path: 'board', select: 'abbreviation' }],
    sort: { classLevel: 1, sortOrder: 1, name: 1 },
    schema: z.object({
      board: objectId,
      classLevel,
      name: text(120).min(2),
      code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{1,20}$/, 'Letters, numbers and dashes'),
      streams: z.array(z.enum(STREAMS)).default([]),
      isElective: z.boolean().default(false),
      description: optText(600),
      sortOrder: z.coerce.number().int().default(100),
    }),
  },
  {
    name: 'syllabi',
    entityType: 'SyllabusVersion',
    model: SyllabusVersion,
    read: 'content:create',
    write: 'content:create',
    workflow: true,
    searchFields: ['title'],
    filters: ['subject', 'session', 'medium'],
    populate: [
      { path: 'subject', select: 'name classLevel board', populate: { path: 'board', select: 'abbreviation' } },
      { path: 'session', select: 'label' },
      { path: 'medium', select: 'name' },
    ],
    schema: z.object({
      subject: objectId,
      session: objectId,
      medium: objectId,
      title: text(200).min(2),
      sourceUrl: optUrl,
      notes: optText(2000),
      source: sourceInput.optional(),
    }),
  },
  {
    name: 'units',
    entityType: 'Unit',
    model: Unit,
    read: 'content:create',
    write: 'content:create',
    filters: ['syllabusVersion'],
    sort: { order: 1 },
    schema: z.object({ syllabusVersion: objectId, title: text(200).min(1), order: z.coerce.number().int().min(0).default(1) }),
  },
  {
    name: 'chapters',
    entityType: 'Chapter',
    model: Chapter,
    read: 'content:create',
    write: 'content:create',
    workflow: true,
    searchFields: ['title'],
    filters: ['syllabusVersion', 'unit'],
    populate: [{ path: 'syllabusVersion', select: 'title' }],
    sort: { order: 1 },
    schema: z.object({
      syllabusVersion: objectId,
      unit: optionalId,
      title: text(200).min(1),
      slug: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{1,120}$/).optional().or(z.literal('').transform(() => undefined)),
      order: z.coerce.number().int().min(0).default(1),
      summary: optText(1000),
    }),
    prepare: (d, { existing }) => {
      if (!d.slug && (d.title || !existing)) d.slug = slugify(d.title ?? existing?.title ?? 'chapter');
      return d;
    },
  },
  {
    name: 'topics',
    entityType: 'Topic',
    model: Topic,
    read: 'content:create',
    write: 'content:create',
    filters: ['chapter'],
    sort: { order: 1 },
    schema: z.object({ chapter: objectId, title: text(200).min(1), order: z.coerce.number().int().min(0).default(1) }),
  },

  // ── Learning content ─────────────────────────────────────
  {
    name: 'materials',
    entityType: 'StudyMaterial',
    model: StudyMaterial,
    read: 'content:create',
    write: 'content:create',
    workflow: true,
    searchFields: ['title'],
    filters: ['chapter', 'kind', 'topic'],
    populate: [{ path: 'chapter', select: 'title' }],
    schema: z.object({
      kind: z.enum(MATERIAL_KINDS),
      chapter: objectId,
      topic: optionalId,
      title: text(200).min(2),
      body: z.string().max(200_000).optional(),
      file: fileRef.optional(),
      access: z.enum(ACCESS_LEVELS).default('free'),
      source: sourceInput,
    }),
    beforeTransition: (doc, to) => {
      if (to !== 'published') return;
      requireLicence(doc);
      if (!doc.body?.trim() && !doc.file?.url) throw ApiError.badRequest('Add text or a PDF before publishing.');
    },
    afterTransition: onChapterContent('new_material', '/materials', 'New notes'),
    afterWrite: (doc) => recomputeChapterStats(doc.chapter),
  },
  {
    name: 'videos',
    entityType: 'Video',
    model: Video,
    read: 'content:create',
    write: 'content:create',
    workflow: true,
    searchFields: ['title'],
    filters: ['chapter', 'subject'],
    populate: [{ path: 'chapter', select: 'title' }],
    schema: z.object({
      youtubeId: z.string().trim().min(5).max(300),
      playlistId: optText(64),
      title: text(200).min(2),
      description: optText(4000),
      thumbnail: optUrl,
      chapter: optionalId,
      topic: optionalId,
      subject: optionalId,
      medium: optionalId,
      durationMinutes: z.coerce.number().min(0).optional(),
      access: z.enum(ACCESS_LEVELS).default('free'),
      source: sourceInput,
    }),
    prepare: (d) => {
      if (d.youtubeId) {
        const id = parseYouTubeId(d.youtubeId);
        if (!id) throw ApiError.validation([{ location: 'body', path: 'youtubeId', message: 'Paste a YouTube link or video id' }]);
        d.youtubeId = id;
      }
      return d;
    },
    beforeTransition: (doc, to) => {
      if (to === 'published') requireLicence(doc);
    },
    afterTransition: onChapterContent('new_video', '/videos', 'New video'),
    afterWrite: (doc) => recomputeChapterStats(doc.chapter),
  },
  {
    name: 'papers',
    entityType: 'QuestionPaper',
    model: QuestionPaper,
    read: 'content:create',
    write: 'content:create',
    workflow: true,
    searchFields: ['title'],
    filters: ['board', 'classLevel', 'subject', 'year', 'examType'],
    populate: [
      { path: 'board', select: 'abbreviation' },
      { path: 'subject', select: 'name' },
    ],
    sort: { year: -1, updatedAt: -1 },
    schema: z.object({
      title: text(200).min(2),
      board: objectId,
      jurisdiction: optionalId,
      subject: optionalId,
      classLevel,
      year: z.coerce.number().int().min(1990).max(2100),
      examType: z.enum(EXAM_TYPES),
      medium: optionalId,
      file: fileRef.optional(),
      externalUrl: optUrl,
      solutionFile: fileRef.optional(),
      markingSchemeFile: fileRef.optional(),
      answerKeyFile: fileRef.optional(),
      isOfficial: z.boolean().default(false),
      lastVerifiedAt: optDate,
      access: z.enum(ACCESS_LEVELS).default('free'),
      source: sourceInput,
    }),
    prepare: (d) => {
      if (d.isOfficial && d.source && d.source.kind !== 'official') {
        throw ApiError.validation([{ location: 'body', path: 'isOfficial', message: 'Only papers whose source is the board itself can be marked official' }]);
      }
      return d;
    },
    beforeTransition: (doc, to) => {
      if (to !== 'published') return;
      requireLicence(doc);
      if (!doc.file?.url && !doc.externalUrl) throw ApiError.badRequest('Upload the paper or link to it on the official site.');
      if (doc.isOfficial && !doc.lastVerifiedAt) throw ApiError.badRequest('Set the “last verified” date for official papers.');
    },
  },

  // ── Exams ────────────────────────────────────────────────
  {
    name: 'questions',
    entityType: 'Question',
    model: Question,
    read: 'content:create',
    write: 'content:create',
    workflow: true,
    select: '+answer +explanation',
    searchFields: ['stem', 'tags'],
    filters: ['chapter', 'subject', 'topic', 'type', 'difficulty', 'isImportant'],
    populate: [{ path: 'chapter', select: 'title' }],
    schema: z.object({
      type: z.enum(QUESTION_TYPES),
      stem: z.string().trim().min(2).max(10_000),
      options: z.array(z.object({ id: z.string().trim().min(1).max(10), text: z.string().trim().min(1).max(2000) })).default([]),
      matchOptions: z.array(z.object({ id: z.string().trim().min(1).max(10), text: z.string().trim().min(1).max(2000) })).default([]),
      answer: z.unknown(),
      explanation: optText(10_000),
      marks: z.coerce.number().min(0).max(100).default(1),
      negativeMarks: z.coerce.number().min(0).max(100).default(0),
      difficulty: z.enum(DIFFICULTIES).default('medium'),
      subject: optionalId,
      chapter: optionalId,
      topic: optionalId,
      isImportant: z.boolean().default(false),
      tags: z.array(z.string().trim().max(40)).max(20).default([]),
      source: sourceInput,
    }),
    prepare: (d, { existing }) => {
      const merged = { ...existing, ...d } as QuestionShape;
      const issues = validateQuestionShape(merged);
      if (issues.length) throw ApiError.validation(issues.map((i) => ({ location: 'body', ...i })));
      return d;
    },
    beforeTransition: (doc, to) => {
      if (to === 'published') requireLicence(doc);
    },
    afterTransition: (doc) => recomputeChapterStats(doc.chapter),
  },
  {
    name: 'tests',
    entityType: 'Test',
    model: Test,
    read: 'content:create',
    write: 'content:create',
    workflow: true,
    searchFields: ['title'],
    filters: ['category', 'board', 'classLevel', 'subject', 'chapter'],
    populate: [{ path: 'board', select: 'abbreviation' }, { path: 'subject', select: 'name' }],
    schema: z.object({
      title: text(200).min(2),
      description: optText(2000),
      instructions: optText(4000),
      category: z.enum(TEST_CATEGORIES),
      board: optionalId,
      classLevel: classLevel.optional(),
      subject: optionalId,
      chapter: optionalId,
      topic: optionalId,
      questions: z
        .array(z.object({ question: objectId, marks: z.coerce.number().min(0).optional(), negativeMarks: z.coerce.number().min(0).optional() }))
        .max(300)
        .default([]),
      durationMinutes: z.coerce.number().int().min(1).max(600),
      shuffleQuestions: z.boolean().default(false),
      maxAttempts: z.coerce.number().int().min(0).max(100).default(0),
      availableFrom: optDate,
      availableUntil: optDate,
      scheduledDate: isoDay.optional().or(z.literal('').transform(() => undefined)),
      access: z.enum(ACCESS_LEVELS).default('free'),
    }),
    prepare: async (d) => {
      if (d.category === 'daily' && !d.scheduledDate) {
        throw ApiError.validation([{ location: 'body', path: 'scheduledDate', message: 'Daily quizzes need a date' }]);
      }
      if (d.questions) {
        const ids = d.questions.map((q: { question: string }) => q.question);
        if (new Set(ids).size !== ids.length) throw ApiError.validation([{ location: 'body', path: 'questions', message: 'A question is listed twice' }]);
        const found = await Question.countDocuments({ _id: { $in: ids } });
        if (found !== ids.length) throw ApiError.validation([{ location: 'body', path: 'questions', message: 'Some questions don’t exist' }]);
      }
      return d;
    },
    beforeTransition: async (doc, to) => {
      if (to !== 'published') return;
      if (!doc.questions?.length) throw ApiError.badRequest('Add questions before publishing the test.');
      const ids = doc.questions.map((q: { question: unknown }) => q.question);
      const unpublished = await Question.countDocuments({ _id: { $in: ids }, 'workflow.status': { $ne: 'published' } });
      if (unpublished) throw ApiError.badRequest(`${unpublished} question(s) in this test aren’t published yet.`);
    },
    afterTransition: async (doc, from, to) => {
      if (doc.chapter) await recomputeChapterStats(doc.chapter);
      if (to === 'published' && from !== 'published' && doc.board) {
        await Notification.create({
          audience: { board: doc.board, classLevel: doc.classLevel },
          type: 'new_test',
          title: `New test: ${doc.title}`,
          link: `/tests/${doc._id}`,
        });
      }
    },
  },

  // ── News ─────────────────────────────────────────────────
  {
    name: 'announcements',
    entityType: 'Announcement',
    model: Announcement,
    read: 'content:create',
    write: 'content:create',
    workflow: true,
    searchFields: ['title'],
    filters: ['board', 'category'],
    populate: [{ path: 'board', select: 'abbreviation' }],
    sort: { publishedAt: -1 },
    schema: z.object({
      title: text(250).min(5),
      summary: text(1500).min(20, 'Write a short summary in your own words'),
      board: optionalId,
      category: z.enum(ANNOUNCEMENT_CATEGORIES),
      publishedAt: z.coerce.date().optional(),
      officialUrl: httpUrl,
      attachmentUrl: optUrl,
      verification: verificationInput,
    }),
    prepare: async (d, { existing, actorId }) => {
      if (d.officialUrl && d.officialUrl !== existing?.officialUrl) {
        const dup = await Announcement.findOne({ officialUrl: d.officialUrl }).select('title').lean();
        if (dup) throw ApiError.conflict(`Already added: “${dup.title}”`);
      }
      return stampVerification(d, actorId);
    },
    beforeTransition: (doc, to) => {
      if (to === 'published' && doc.verification?.status !== 'verified') {
        throw ApiError.badRequest('Check the notice on the official website and mark it verified before publishing.');
      }
    },
    afterTransition: async (doc, from, to) => {
      if (to === 'published' && from !== 'published') {
        await Notification.create({
          audience: doc.board ? { board: doc.board } : {},
          type: 'announcement',
          title: doc.title,
          link: `/news/${doc._id}`,
        });
      }
    },
  },
];

export const RESOURCE_MAP = new Map(resources.map((r) => [r.name, r]));

export const resourcesRouter = Router();
for (const r of resources) resourcesRouter.use(`/${r.name}`, defineResource(r));
