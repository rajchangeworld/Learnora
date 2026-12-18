import { Schema, model, type InferSchemaType } from 'mongoose';

export const JURISDICTION_TYPES = ['national', 'state', 'union_territory'] as const;

const jurisdictionSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    /** Short code, e.g. "MH", "DL"; "IN" for national boards. */
    code: { type: String, required: true, uppercase: true, trim: true, maxlength: 4 },
    slug: { type: String, required: true, lowercase: true, trim: true },
    type: { type: String, enum: JURISDICTION_TYPES, required: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

jurisdictionSchema.index({ code: 1 }, { unique: true });
jurisdictionSchema.index({ slug: 1 }, { unique: true });
jurisdictionSchema.index({ type: 1, name: 1 });

export type JurisdictionDoc = InferSchemaType<typeof jurisdictionSchema>;
export const Jurisdiction = model('Jurisdiction', jurisdictionSchema);
