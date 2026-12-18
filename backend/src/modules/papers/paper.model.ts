import { Schema, model } from 'mongoose';
import { sourceSchema, workflowSchema } from '../../shared/contentMeta.js';
import { ACCESS_LEVELS, fileSchema } from '../content/content.models.js';

export const EXAM_TYPES = ['board', 'sample', 'compartment', 'practice', 'pre_board'] as const;

const questionPaperSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    board: { type: Schema.Types.ObjectId, ref: 'Board', required: true },
    jurisdiction: { type: Schema.Types.ObjectId, ref: 'Jurisdiction' },
    subject: { type: Schema.Types.ObjectId, ref: 'Subject' },
    classLevel: { type: Number, required: true, min: 1, max: 12 },
    year: { type: Number, required: true, min: 1990, max: 2100 },
    examType: { type: String, enum: EXAM_TYPES, required: true },
    medium: { type: Schema.Types.ObjectId, ref: 'Medium' },
    file: { type: fileSchema },
    /** Link to the paper on the board's own site, when we don't re-host it. */
    externalUrl: { type: String, trim: true, maxlength: 2000 },
    solutionFile: { type: fileSchema },
    markingSchemeFile: { type: fileSchema },
    answerKeyFile: { type: fileSchema },
    /** Only true when the source is the board itself and an admin verified it. */
    isOfficial: { type: Boolean, default: false },
    lastVerifiedAt: Date,
    access: { type: String, enum: ACCESS_LEVELS, default: 'free' },
    source: { type: sourceSchema, required: true },
    workflow: { type: workflowSchema, default: () => ({}) },
  },
  { timestamps: true },
);
questionPaperSchema.index({ board: 1, classLevel: 1, subject: 1, year: -1 });
questionPaperSchema.index({ 'workflow.status': 1, year: -1 });
questionPaperSchema.index({ title: 'text' });
export const QuestionPaper = model('QuestionPaper', questionPaperSchema);
