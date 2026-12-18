import { Schema, model } from 'mongoose';
import { sourceSchema, workflowSchema } from '../../shared/contentMeta.js';

export const MATERIAL_KINDS = [
  'detailed_notes',
  'short_notes',
  'revision_notes',
  'definitions',
  'important_questions',
  'qna',
  'worksheet',
  'formula_sheet',
  'diagram',
  'pdf',
] as const;
export const ACCESS_LEVELS = ['free', 'premium'] as const;

export const fileSchema = new Schema(
  { url: { type: String, required: true }, name: String, size: Number, mime: String },
  { _id: false },
);

const studyMaterialSchema = new Schema(
  {
    kind: { type: String, enum: MATERIAL_KINDS, required: true },
    chapter: { type: Schema.Types.ObjectId, ref: 'Chapter', required: true },
    topic: { type: Schema.Types.ObjectId, ref: 'Topic' },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    /** Markdown: headings, lists, tables, images. Rendered and sanitised on the client. */
    body: { type: String, maxlength: 200_000 },
    file: { type: fileSchema },
    access: { type: String, enum: ACCESS_LEVELS, default: 'free' },
    source: { type: sourceSchema, required: true },
    workflow: { type: workflowSchema, default: () => ({}) },
  },
  { timestamps: true },
);
studyMaterialSchema.index({ chapter: 1, kind: 1, 'workflow.status': 1 });
studyMaterialSchema.index({ title: 'text', body: 'text' }, { weights: { title: 5, body: 1 } });
export const StudyMaterial = model('StudyMaterial', studyMaterialSchema);

const videoSchema = new Schema(
  {
    youtubeId: { type: String, required: true, match: /^[\w-]{11}$/ },
    playlistId: { type: String, match: /^[\w-]{10,64}$/ },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, trim: true, maxlength: 4000 },
    thumbnail: { type: String, trim: true, maxlength: 2000 },
    chapter: { type: Schema.Types.ObjectId, ref: 'Chapter' },
    topic: { type: Schema.Types.ObjectId, ref: 'Topic' },
    subject: { type: Schema.Types.ObjectId, ref: 'Subject' },
    medium: { type: Schema.Types.ObjectId, ref: 'Medium' },
    durationMinutes: { type: Number, min: 0 },
    access: { type: String, enum: ACCESS_LEVELS, default: 'free' },
    source: { type: sourceSchema, required: true },
    workflow: { type: workflowSchema, default: () => ({}) },
  },
  { timestamps: true },
);
videoSchema.index({ chapter: 1, 'workflow.status': 1 });
videoSchema.index({ subject: 1, 'workflow.status': 1 });
videoSchema.index({ title: 'text', description: 'text' });
export const Video = model('Video', videoSchema);

export const BOOKMARK_TYPES = ['chapter', 'material', 'video', 'paper', 'question'] as const;
const bookmarkSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    targetType: { type: String, enum: BOOKMARK_TYPES, required: true },
    targetId: { type: Schema.Types.ObjectId, required: true },
    /** Title snapshot so the list renders without joining five collections. */
    title: { type: String, maxlength: 200 },
  },
  { timestamps: true },
);
bookmarkSchema.index({ user: 1, targetType: 1, targetId: 1 }, { unique: true });
bookmarkSchema.index({ user: 1, createdAt: -1 });
export const Bookmark = model('Bookmark', bookmarkSchema);

export const PROGRESS_STATUSES = ['not_started', 'in_progress', 'completed'] as const;
const chapterProgressSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    chapter: { type: Schema.Types.ObjectId, ref: 'Chapter', required: true },
    status: { type: String, enum: PROGRESS_STATUSES, default: 'in_progress' },
    lastViewedAt: { type: Date, default: Date.now },
    completedAt: Date,
  },
  { timestamps: true },
);
chapterProgressSchema.index({ user: 1, chapter: 1 }, { unique: true });
chapterProgressSchema.index({ user: 1, lastViewedAt: -1 });
export const ChapterProgress = model('ChapterProgress', chapterProgressSchema);
