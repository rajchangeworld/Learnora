import { Schema, model, type InferSchemaType } from 'mongoose';
import { STREAMS } from '../education/board.model.js';
import { ROLES } from './permissions.js';

/**
 * active                     → normal account
 * pending_guardian_consent   → under-18 account waiting for a parent/guardian to approve
 * disabled                   → blocked by an admin
 * deletion_requested         → user asked for deletion; purged after the grace period
 */
export const USER_STATUSES = ['active', 'pending_guardian_consent', 'disabled', 'deletion_requested'] as const;
export const AGE_GROUPS = ['under_18', 'adult'] as const;

const preferencesSchema = new Schema(
  {
    board: { type: Schema.Types.ObjectId, ref: 'Board' },
    jurisdiction: { type: Schema.Types.ObjectId, ref: 'Jurisdiction' },
    medium: { type: Schema.Types.ObjectId, ref: 'Medium' },
    classLevel: { type: Number, min: 1, max: 12 },
    /** "2026-27". Becomes a ref to AcademicSession in Phase 3. */
    session: { type: String, match: /^\d{4}-\d{2}$/ },
    stream: { type: String, enum: STREAMS },
  },
  { _id: false },
);

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, default: 'student' },
    status: { type: String, enum: USER_STATUSES, default: 'active' },
    /** We ask only whether the student is under 18 — no date of birth (data minimisation). */
    ageGroup: { type: String, enum: AGE_GROUPS, required: true },

    guardian: {
      email: { type: String, lowercase: true, trim: true, maxlength: 254 },
      consentTokenHash: { type: String, select: false },
      consentTokenExpiresAt: { type: Date, select: false },
      consentRequestedAt: Date,
      consentedAt: Date,
    },

    preferences: { type: preferencesSchema, default: () => ({}) },
    onboardingCompletedAt: Date,
    /** Monetisation hook; premium gating only applies when enabled in platform settings. */
    plan: { type: String, enum: ['free', 'premium'], default: 'free' },
    notificationsSeenAt: Date,
    dailyGoalMinutes: { type: Number, min: 0, max: 720, default: 60 },

    // security
    passwordChangedAt: Date,
    resetTokenHash: { type: String, select: false },
    resetTokenExpiresAt: { type: Date, select: false },
    failedLoginCount: { type: Number, default: 0, select: false },
    lockedUntil: { type: Date, select: false },
    lastLoginAt: Date,
    deletionRequestedAt: Date,
  },
  { timestamps: true },
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ 'guardian.consentTokenHash': 1 }, { sparse: true });
userSchema.index({ resetTokenHash: 1 }, { sparse: true });
userSchema.index({ role: 1, status: 1 });

export type UserDoc = InferSchemaType<typeof userSchema>;
export const User = model('User', userSchema);
