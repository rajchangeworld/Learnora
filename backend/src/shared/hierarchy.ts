import { Types } from 'mongoose';
import { where } from '../lib/where.js';
import { Chapter, SyllabusVersion } from '../modules/education/syllabus.model.js';
import { Subject } from '../modules/education/subject.model.js';
import { StudyMaterial, Video } from '../modules/content/content.models.js';
import { Question, Test } from '../modules/exams/exam.models.js';

/** Board + class a chapter belongs to (used for notification audiences). */
export async function audienceForChapter(chapterId: unknown): Promise<{ board?: Types.ObjectId; classLevel?: number }> {
  if (!chapterId) return {};
  const chapter = await Chapter.findById(chapterId).select('syllabusVersion').lean();
  if (!chapter) return {};
  const sv = await SyllabusVersion.findById(chapter.syllabusVersion).select('subject').lean();
  if (!sv) return {};
  const subject = await Subject.findById(sv.subject).select('board classLevel').lean();
  return subject ? { board: subject.board, classLevel: subject.classLevel } : {};
}

/** Recounts published content for a chapter so the UI can show honest availability. */
export async function recomputeChapterStats(chapterId: unknown) {
  if (!chapterId || !Types.ObjectId.isValid(String(chapterId))) return;
  const id = new Types.ObjectId(String(chapterId));
  const published = { 'workflow.status': 'published' };
  const [kinds, videos, questions, tests] = await Promise.all([
    StudyMaterial.aggregate<{ _id: string; n: number }>([
      { $match: { chapter: id, ...published } },
      { $group: { _id: '$kind', n: { $sum: 1 } } },
    ]),
    Video.countDocuments(where({ chapter: id, ...published })),
    Question.countDocuments(where({ chapter: id, ...published })),
    Test.countDocuments(where({ chapter: id, ...published })),
  ]);
  const stats: Record<string, number> = { videos, questions, tests };
  for (const k of kinds) stats[k._id] = k.n;
  await Chapter.updateOne({ _id: id }, { contentStats: stats });
}
