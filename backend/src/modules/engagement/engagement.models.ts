import { Schema, model } from 'mongoose';

const studyTaskSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    /** YYYY-MM-DD */
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    subject: { type: Schema.Types.ObjectId, ref: 'Subject' },
    chapter: { type: Schema.Types.ObjectId, ref: 'Chapter' },
    minutes: { type: Number, min: 0, max: 720 },
    done: { type: Boolean, default: false },
    doneAt: Date,
  },
  { timestamps: true },
);
studyTaskSchema.index({ user: 1, date: 1 });
export const StudyTask = model('StudyTask', studyTaskSchema);

export const DOUBT_STATUSES = ['open', 'answered', 'closed'] as const;
const replySchema = new Schema(
  {
    author: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    authorName: String,
    authorRole: String,
    body: { type: String, required: true, maxlength: 5000 },
  },
  { timestamps: true },
);
/**
 * Replies are embedded: a doubt has a handful of replies and is always read
 * with them, so a separate DoubtReply collection would only add joins.
 */
const doubtSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    body: { type: String, required: true, maxlength: 5000 },
    subject: { type: Schema.Types.ObjectId, ref: 'Subject' },
    chapter: { type: Schema.Types.ObjectId, ref: 'Chapter' },
    status: { type: String, enum: DOUBT_STATUSES, default: 'open' },
    replies: { type: [replySchema], default: [] },
  },
  { timestamps: true },
);
doubtSchema.index({ user: 1, createdAt: -1 });
doubtSchema.index({ status: 1, createdAt: 1 });
export const Doubt = model('Doubt', doubtSchema);

export const NOTIFICATION_TYPES = ['new_material', 'new_video', 'new_test', 'announcement', 'doubt_answered', 'reminder', 'system'] as const;
/**
 * Either personal (user set) or broadcast to an audience (board / class).
 * Read state is a single "seen up to" timestamp on the user, so broadcasting
 * to a million students is one insert, not a million.
 */
const notificationSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User' },
    audience: {
      board: { type: Schema.Types.ObjectId, ref: 'Board' },
      classLevel: Number,
    },
    type: { type: String, enum: NOTIFICATION_TYPES, required: true },
    title: { type: String, required: true, maxlength: 200 },
    body: { type: String, maxlength: 500 },
    link: { type: String, maxlength: 300 },
  },
  { timestamps: true },
);
notificationSchema.index({ user: 1, createdAt: -1 });
notificationSchema.index({ 'audience.board': 1, 'audience.classLevel': 1, createdAt: -1 });
export const Notification = model('Notification', notificationSchema);
