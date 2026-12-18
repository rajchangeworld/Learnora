import { Schema, model } from 'mongoose';
import { sourceSchema, workflowSchema } from '../../shared/contentMeta.js';
import { ACCESS_LEVELS } from '../content/content.models.js';

export const QUESTION_TYPES = ['single', 'multiple', 'true_false', 'fill_blank', 'match', 'short', 'long', 'numerical'] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];
export const DIFFICULTIES = ['easy', 'medium', 'hard'] as const;

const optionSchema = new Schema({ id: { type: String, required: true }, text: { type: String, required: true, maxlength: 2000 } }, { _id: false });

const questionSchema = new Schema(
  {
    type: { type: String, enum: QUESTION_TYPES, required: true },
    stem: { type: String, required: true, maxlength: 10_000 },
    /** single / multiple choices; for "match", the left column. */
    options: { type: [optionSchema], default: [] },
    /** "match" only: the right column. */
    matchOptions: { type: [optionSchema], default: [] },
    /**
     * Never sent to students before submission (select: false).
     *  single: "b" · multiple: ["a","c"] · true_false: true · fill_blank: ["accepted", "answers"]
     *  match: { leftId: rightId } · numerical: { value, tolerance } · short/long: model answer text
     */
    answer: { type: Schema.Types.Mixed, select: false },
    explanation: { type: String, maxlength: 10_000, select: false },
    marks: { type: Number, default: 1, min: 0 },
    negativeMarks: { type: Number, default: 0, min: 0 },
    difficulty: { type: String, enum: DIFFICULTIES, default: 'medium' },
    subject: { type: Schema.Types.ObjectId, ref: 'Subject' },
    chapter: { type: Schema.Types.ObjectId, ref: 'Chapter' },
    topic: { type: Schema.Types.ObjectId, ref: 'Topic' },
    /** Shown in "Important questions"; never labelled as guaranteed. */
    isImportant: { type: Boolean, default: false },
    tags: { type: [String], default: [] },
    source: { type: sourceSchema, required: true },
    workflow: { type: workflowSchema, default: () => ({}) },
  },
  { timestamps: true },
);
questionSchema.index({ chapter: 1, type: 1, 'workflow.status': 1 });
questionSchema.index({ subject: 1, isImportant: 1 });
questionSchema.index({ stem: 'text', tags: 'text' });
export const Question = model('Question', questionSchema);

export const TEST_CATEGORIES = ['topic', 'chapter', 'subject', 'full', 'daily', 'weekly', 'mock', 'pyq'] as const;

const testQuestionSchema = new Schema(
  {
    question: { type: Schema.Types.ObjectId, ref: 'Question', required: true },
    /** Overrides the question's own marks for this test. */
    marks: { type: Number, min: 0 },
    negativeMarks: { type: Number, min: 0 },
  },
  { _id: false },
);

const testSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, trim: true, maxlength: 2000 },
    instructions: { type: String, trim: true, maxlength: 4000 },
    category: { type: String, enum: TEST_CATEGORIES, required: true },
    board: { type: Schema.Types.ObjectId, ref: 'Board' },
    classLevel: { type: Number, min: 1, max: 12 },
    subject: { type: Schema.Types.ObjectId, ref: 'Subject' },
    chapter: { type: Schema.Types.ObjectId, ref: 'Chapter' },
    topic: { type: Schema.Types.ObjectId, ref: 'Topic' },
    questions: { type: [testQuestionSchema], default: [] },
    durationMinutes: { type: Number, required: true, min: 1, max: 600 },
    shuffleQuestions: { type: Boolean, default: false },
    /** 0 = unlimited */
    maxAttempts: { type: Number, default: 0, min: 0 },
    availableFrom: Date,
    availableUntil: Date,
    /** Daily quizzes: the day they belong to (YYYY-MM-DD, IST). */
    scheduledDate: { type: String, match: /^\d{4}-\d{2}-\d{2}$/ },
    access: { type: String, enum: ACCESS_LEVELS, default: 'free' },
    workflow: { type: workflowSchema, default: () => ({}) },
  },
  { timestamps: true },
);
testSchema.index({ 'workflow.status': 1, category: 1, board: 1, classLevel: 1 });
testSchema.index({ chapter: 1 });
testSchema.index({ category: 1, scheduledDate: 1 });
testSchema.index({ title: 'text' });
export const Test = model('Test', testSchema);

export const ATTEMPT_STATUSES = ['in_progress', 'submitted', 'auto_submitted'] as const;

const responseSchema = new Schema(
  {
    question: { type: Schema.Types.ObjectId, ref: 'Question', required: true },
    value: { type: Schema.Types.Mixed },
    markedForReview: { type: Boolean, default: false },
    savedAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const questionResultSchema = new Schema(
  {
    question: { type: Schema.Types.ObjectId, ref: 'Question', required: true },
    status: { type: String, enum: ['correct', 'incorrect', 'partial', 'unattempted', 'pending'], required: true },
    marksAwarded: { type: Number, default: 0 },
    maxMarks: { type: Number, default: 0 },
    feedback: String,
    evaluatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { _id: false },
);

const groupSchema = new Schema(
  { key: String, label: String, total: Number, obtained: Number, correct: Number, attempted: Number, count: Number },
  { _id: false },
);

const testAttemptSchema = new Schema(
  {
    test: { type: Schema.Types.ObjectId, ref: 'Test', required: true },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    status: { type: String, enum: ATTEMPT_STATUSES, default: 'in_progress' },
    startedAt: { type: Date, required: true },
    deadlineAt: { type: Date, required: true },
    submittedAt: Date,
    questionOrder: [{ type: Schema.Types.ObjectId, ref: 'Question' }],
    responses: { type: [responseSchema], default: [] },
    questionResults: { type: [questionResultSchema], default: [] },
    result: {
      totalMarks: Number,
      obtainedMarks: Number,
      percentage: Number,
      correct: Number,
      incorrect: Number,
      partial: Number,
      unattempted: Number,
      pending: Number,
      timeTakenSec: Number,
      byTopic: [groupSchema],
      byChapter: [groupSchema],
      bySubject: [groupSchema],
    },
    pendingManualReview: { type: Boolean, default: false },
    /** Daily quiz day, copied from the test for fast streak queries. */
    quizDate: String,
  },
  { timestamps: true },
);
testAttemptSchema.index({ user: 1, test: 1, status: 1 });
testAttemptSchema.index({ user: 1, createdAt: -1 });
testAttemptSchema.index({ pendingManualReview: 1, submittedAt: 1 });
testAttemptSchema.index({ user: 1, quizDate: 1 });
export const TestAttempt = model('TestAttempt', testAttemptSchema);
