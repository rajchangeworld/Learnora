import { Types } from 'mongoose';
import { ApiError } from '../../lib/ApiError.js';
import { where } from '../../lib/where.js';
import { getSettings } from '../admin/admin.models.js';
import { AcademicSession } from '../education/academicSession.model.js';
import { Subject } from '../education/subject.model.js';
import { Chapter, SyllabusVersion } from '../education/syllabus.model.js';
import { User } from '../users/user.model.js';

export interface StudentScope {
  userId: string;
  board: Types.ObjectId;
  classLevel: number;
  stream?: string;
  medium: Types.ObjectId;
  session?: Types.ObjectId;
  sessionLabel: string;
  plan: string;
  subjectIds: Types.ObjectId[];
  syllabusIds: Types.ObjectId[];
}

/**
 * Everything a student may see is derived from their saved board, class,
 * stream, medium and session — never from what the client asks for.
 */
export async function getStudentScope(userId: string): Promise<StudentScope> {
  const user = await User.findById(userId).select('preferences plan').lean();
  const p = user?.preferences;
  if (!p?.board || !p.classLevel || !p.medium || !p.session) throw ApiError.badRequest('Finish setting up your board and class first.');

  const [subjects, session] = await Promise.all([
    Subject.find(
      where({
        board: p.board,
        classLevel: p.classLevel,
        ...(p.stream ? { $or: [{ streams: { $size: 0 } }, { streams: p.stream }] } : {}),
      }),
    )
      .select('_id')
      .lean(),
    AcademicSession.findOne({ board: p.board, label: p.session }).select('_id').lean(),
  ]);
  const subjectIds = subjects.map((s) => s._id);
  const syllabi = session
    ? await SyllabusVersion.find(where({ subject: { $in: subjectIds }, session: session._id, medium: p.medium, 'workflow.status': 'published' }))
        .select('_id')
        .lean()
    : [];

  return {
    userId,
    board: p.board,
    classLevel: p.classLevel,
    stream: p.stream ?? undefined,
    medium: p.medium,
    session: session?._id,
    sessionLabel: p.session,
    plan: user?.plan ?? 'free',
    subjectIds,
    syllabusIds: syllabi.map((s) => s._id),
  };
}

export async function publishedChapterIds(syllabusIds: Types.ObjectId[]) {
  if (!syllabusIds.length) return [];
  const rows = await Chapter.find(where({ syllabusVersion: { $in: syllabusIds }, 'workflow.status': 'published' })).select('_id').lean();
  return rows.map((r) => r._id);
}

/** True when this item must be hidden from this user (premium on, item premium, user free). */
export async function isLocked(access: string | undefined, plan: string | undefined) {
  if (access !== 'premium' || plan === 'premium') return false;
  const settings = await getSettings();
  return Boolean(settings.premiumEnabled);
}
