import { Schema, model, type InferSchemaType } from 'mongoose';
import { verificationSchema } from '../../shared/contentMeta.js';

export const BOARD_CATEGORIES = ['central', 'state', 'other'] as const;
/**
 * live        → content is published and browsable
 * coming_soon → listed in the directory, clearly marked, no content claims
 * hidden      → admin-only (being set up)
 */
export const BOARD_AVAILABILITY = ['live', 'coming_soon', 'hidden'] as const;
export const STREAMS = ['science', 'commerce', 'humanities'] as const;
export const CLASS_LEVELS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

const boardSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 200 },
    abbreviation: { type: String, required: true, trim: true, maxlength: 20 },
    slug: { type: String, required: true, lowercase: true, trim: true, maxlength: 80 },
    category: { type: String, enum: BOARD_CATEGORIES, required: true },
    jurisdiction: { type: Schema.Types.ObjectId, ref: 'Jurisdiction', required: true },
    description: { type: String, trim: true, maxlength: 1000 },
    officialWebsite: { type: String, trim: true, maxlength: 500 },
    classes: {
      type: [Number],
      validate: {
        validator: (v: number[]) => v.every((n) => Number.isInteger(n) && n >= 1 && n <= 12),
        message: 'Classes must be integers between 1 and 12',
      },
      default: [],
    },
    mediums: [{ type: Schema.Types.ObjectId, ref: 'Medium' }],
    streams: { type: [String], enum: STREAMS, default: [] },
    /** Free-form exam pattern notes until Phase 6 models them properly. */
    examPattern: { type: String, trim: true, maxlength: 2000 },
    availability: { type: String, enum: BOARD_AVAILABILITY, default: 'coming_soon' },
    /** Has an admin confirmed name/website against the official source? */
    verification: { type: verificationSchema, default: () => ({}) },
    sortOrder: { type: Number, default: 100 },
  },
  { timestamps: true },
);

boardSchema.index({ slug: 1 }, { unique: true });
boardSchema.index({ category: 1, availability: 1, sortOrder: 1 });
boardSchema.index({ jurisdiction: 1 });
boardSchema.index({ name: 'text', abbreviation: 'text' });

export type BoardDoc = InferSchemaType<typeof boardSchema>;
export const Board = model('Board', boardSchema);
