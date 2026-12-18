import { Schema, model } from 'mongoose';
import { sourceSchema, workflowSchema } from '../../shared/contentMeta.js';

/**
 * The anchor of the content hierarchy: one subject, in one session, in one medium.
 * Units, chapters and topics hang off a SyllabusVersion, so chapters can never mix
 * between boards, sessions or languages.
 */
const syllabusVersionSchema = new Schema(
  {
    subject: { type: Schema.Types.ObjectId, ref: 'Subject', required: true },
    session: { type: Schema.Types.ObjectId, ref: 'AcademicSession', required: true },
    medium: { type: Schema.Types.ObjectId, ref: 'Medium', required: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    sourceUrl: { type: String, trim: true, maxlength: 2000 },
    notes: { type: String, trim: true, maxlength: 2000 },
    source: { type: sourceSchema },
    workflow: { type: workflowSchema, default: () => ({}) },
  },
  { timestamps: true },
);
syllabusVersionSchema.index({ subject: 1, session: 1, medium: 1 }, { unique: true });
syllabusVersionSchema.index({ 'workflow.status': 1 });

export const SyllabusVersion = model('SyllabusVersion', syllabusVersionSchema);

const unitSchema = new Schema(
  {
    syllabusVersion: { type: Schema.Types.ObjectId, ref: 'SyllabusVersion', required: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    order: { type: Number, default: 1 },
  },
  { timestamps: true },
);
unitSchema.index({ syllabusVersion: 1, order: 1 });
export const Unit = model('Unit', unitSchema);

const chapterSchema = new Schema(
  {
    syllabusVersion: { type: Schema.Types.ObjectId, ref: 'SyllabusVersion', required: true },
    unit: { type: Schema.Types.ObjectId, ref: 'Unit' },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    slug: { type: String, required: true, lowercase: true, trim: true, maxlength: 120 },
    order: { type: Number, default: 1 },
    summary: { type: String, trim: true, maxlength: 1000 },
    /** Cached published counts per content kind, recomputed on publish/archive. */
    contentStats: { type: Map, of: Number, default: {} },
    workflow: { type: workflowSchema, default: () => ({}) },
  },
  { timestamps: true },
);
chapterSchema.index({ syllabusVersion: 1, order: 1 });
chapterSchema.index({ syllabusVersion: 1, slug: 1 }, { unique: true });
chapterSchema.index({ title: 'text', summary: 'text' });
export const Chapter = model('Chapter', chapterSchema);

const topicSchema = new Schema(
  {
    chapter: { type: Schema.Types.ObjectId, ref: 'Chapter', required: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    order: { type: Number, default: 1 },
  },
  { timestamps: true },
);
topicSchema.index({ chapter: 1, order: 1 });
export const Topic = model('Topic', topicSchema);
