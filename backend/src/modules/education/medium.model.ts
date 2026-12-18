import { Schema, model, type InferSchemaType } from 'mongoose';

/** A language of instruction ("medium") — English, Hindi, Marathi… */
const mediumSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    nativeName: { type: String, trim: true, maxlength: 60 },
    /** ISO 639-1 code, e.g. "en", "hi", "mr". */
    code: { type: String, required: true, lowercase: true, trim: true, maxlength: 8 },
    script: { type: String, trim: true, maxlength: 40 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

mediumSchema.index({ code: 1 }, { unique: true });

export type MediumDoc = InferSchemaType<typeof mediumSchema>;
export const Medium = model('Medium', mediumSchema);
