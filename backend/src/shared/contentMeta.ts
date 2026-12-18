import { Schema } from 'mongoose';

/**
 * Shared sub-schemas embedded by every content model (notes, videos, papers,
 * questions, announcements…). See docs/ARCHITECTURE.md §4.3.
 */

export const WORKFLOW_STATUSES = ['draft', 'under_review', 'verified', 'published', 'archived'] as const;
export type WorkflowStatus = (typeof WORKFLOW_STATUSES)[number];

/** Allowed transitions. Publishing requires prior verification. */
export const WORKFLOW_TRANSITIONS: Record<WorkflowStatus, WorkflowStatus[]> = {
  draft: ['under_review', 'archived'],
  under_review: ['draft', 'verified', 'archived'],
  verified: ['under_review', 'published', 'archived'],
  published: ['archived', 'under_review'],
  archived: ['draft'],
};

export function canTransition(from: WorkflowStatus, to: WorkflowStatus): boolean {
  return WORKFLOW_TRANSITIONS[from].includes(to);
}

export const workflowSchema = new Schema(
  {
    status: { type: String, enum: WORKFLOW_STATUSES, default: 'draft', index: true },
    version: { type: Number, default: 1, min: 1 },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    verifiedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    publishedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    verifiedAt: Date,
    publishedAt: Date,
  },
  { _id: false },
);

export const SOURCE_KINDS = ['official', 'licensed', 'original', 'public_resource', 'sample'] as const;
export const LICENSES = ['official_public', 'cc_by', 'cc_by_sa', 'licensed', 'original', 'unknown'] as const;

export const sourceSchema = new Schema(
  {
    kind: { type: String, enum: SOURCE_KINDS, required: true },
    name: { type: String, required: true, trim: true, maxlength: 200 },
    url: { type: String, trim: true, maxlength: 2000 },
    license: { type: String, enum: LICENSES, default: 'unknown' },
    /** Sample/demo content is always labelled as such in the UI. */
    isSample: { type: Boolean, default: false },
  },
  { _id: false },
);

/** Verification of factual reference data such as a board's official website. */
export const VERIFICATION_STATUSES = ['pending', 'verified', 'needs_update'] as const;

export const verificationSchema = new Schema(
  {
    status: { type: String, enum: VERIFICATION_STATUSES, default: 'pending' },
    checkedAt: Date,
    checkedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    note: { type: String, maxlength: 500 },
  },
  { _id: false },
);
