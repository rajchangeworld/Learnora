import { Schema, model } from 'mongoose';
import { STREAMS } from './board.model.js';

/** A subject as one board offers it for one class (CBSE Class 10 Science ≠ ICSE Class 10 Physics). */
const subjectSchema = new Schema(
  {
    board: { type: Schema.Types.ObjectId, ref: 'Board', required: true },
    classLevel: { type: Number, required: true, min: 1, max: 12 },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    code: { type: String, required: true, trim: true, uppercase: true, maxlength: 20 },
    /** Only for Classes 11–12; empty means available to every stream. */
    streams: { type: [String], enum: STREAMS, default: [] },
    isElective: { type: Boolean, default: false },
    description: { type: String, trim: true, maxlength: 600 },
    sortOrder: { type: Number, default: 100 },
  },
  { timestamps: true },
);
subjectSchema.index({ board: 1, classLevel: 1, code: 1 }, { unique: true });
subjectSchema.index({ name: 'text' });

export const Subject = model('Subject', subjectSchema);
