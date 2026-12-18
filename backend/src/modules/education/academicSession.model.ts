import { Schema, model } from 'mongoose';

const academicSessionSchema = new Schema(
  {
    board: { type: Schema.Types.ObjectId, ref: 'Board', required: true },
    /** "2026-27" */
    label: { type: String, required: true, match: /^\d{4}-\d{2}$/ },
    startDate: Date,
    endDate: Date,
    isCurrent: { type: Boolean, default: false },
  },
  { timestamps: true },
);
academicSessionSchema.index({ board: 1, label: 1 }, { unique: true });

export const AcademicSession = model('AcademicSession', academicSessionSchema);
