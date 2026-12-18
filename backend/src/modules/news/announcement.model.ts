import { Schema, model } from 'mongoose';
import { verificationSchema, workflowSchema } from '../../shared/contentMeta.js';

export const ANNOUNCEMENT_CATEGORIES = [
  'board_announcement',
  'exam_notification',
  'date_sheet',
  'result',
  'admit_card',
  'syllabus_update',
  'sample_paper_release',
  'registration',
  'circular',
  'education_news',
] as const;

const announcementSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 250 },
    /** Our own short summary — never a copied article. */
    summary: { type: String, required: true, trim: true, maxlength: 1500 },
    board: { type: Schema.Types.ObjectId, ref: 'Board' },
    category: { type: String, enum: ANNOUNCEMENT_CATEGORIES, required: true },
    publishedAt: { type: Date, default: Date.now },
    officialUrl: { type: String, required: true, trim: true, maxlength: 2000 },
    attachmentUrl: { type: String, trim: true, maxlength: 2000 },
    verification: { type: verificationSchema, default: () => ({}) },
    workflow: { type: workflowSchema, default: () => ({}) },
  },
  { timestamps: true },
);
announcementSchema.index({ 'workflow.status': 1, publishedAt: -1 });
announcementSchema.index({ board: 1, category: 1, publishedAt: -1 });
announcementSchema.index({ officialUrl: 1 });
announcementSchema.index({ title: 'text', summary: 'text' });
export const Announcement = model('Announcement', announcementSchema);
