import { Types } from 'mongoose';
import { ApiError } from '../../lib/ApiError.js';
import { hashPassword, verifyPassword } from '../../lib/password.js';
import { Board } from '../education/board.model.js';
import { Jurisdiction } from '../education/jurisdiction.model.js';
import { stageForClass } from '../education/education.service.js';
import { RefreshToken } from '../auth/refreshToken.model.js';
import { sessionOptions } from './academicSession.js';
import { ROLE_PERMISSIONS, type Role } from './permissions.js';
import { User } from './user.model.js';
import type { PreferencesBody } from './users.schemas.js';

function maskEmail(email?: string | null) {
  if (!email) return undefined;
  const [local = '', domain = ''] = email.split('@');
  return `${local.slice(0, 2)}${'•'.repeat(Math.max(1, local.length - 2))}@${domain}`;
}

/** The only shape of a user that ever leaves the API. */
export async function toPublicUser(id: unknown) {
  const u = await User.findById(id)
    .populate('preferences.board', 'name abbreviation slug category')
    .populate('preferences.jurisdiction', 'name code')
    .populate('preferences.medium', 'name nativeName code')
    .lean();
  if (!u) throw ApiError.notFound('User');
  const level = u.preferences?.classLevel;
  return {
    id: String(u._id),
    name: u.name,
    email: u.email,
    role: u.role,
    permissions: [...(ROLE_PERMISSIONS[u.role as Role] ?? [])],
    status: u.status,
    ageGroup: u.ageGroup,
    guardian:
      u.ageGroup === 'under_18'
        ? { email: maskEmail(u.guardian?.email), consentedAt: u.guardian?.consentedAt, requestedAt: u.guardian?.consentRequestedAt }
        : undefined,
    preferences: u.preferences ?? {},
    stage: level ? stageForClass(level) : undefined,
    onboardingCompleted: Boolean(u.onboardingCompletedAt),
    plan: u.plan ?? 'free',
    dailyGoalMinutes: u.dailyGoalMinutes ?? 60,
    createdAt: u.createdAt,
  };
}
export type PublicUser = Awaited<ReturnType<typeof toPublicUser>>;

interface BoardShape {
  category: string;
  jurisdiction: Types.ObjectId;
  classes: number[];
  mediums: Types.ObjectId[];
  streams: string[];
}

/**
 * Checks a student's selections against what the chosen board actually offers.
 * Pure function (no DB) so it's easy to unit-test.
 */
export function validatePreferencesForBoard(input: PreferencesBody, board: BoardShape, now = new Date()) {
  const issues: { path: string; message: string }[] = [];

  if (!board.classes.includes(input.classLevel)) {
    issues.push({ path: 'classLevel', message: `This board doesn’t offer Class ${input.classLevel}` });
  }
  if (board.mediums.length && !board.mediums.some((m) => String(m) === input.medium)) {
    issues.push({ path: 'medium', message: 'This board doesn’t offer that medium' });
  }
  if (board.category === 'state' && input.jurisdiction && String(board.jurisdiction) !== input.jurisdiction) {
    issues.push({ path: 'jurisdiction', message: 'This State Board belongs to a different state' });
  }
  const needsStream = input.classLevel >= 11 && board.streams.length > 0;
  if (needsStream && !input.stream) issues.push({ path: 'stream', message: 'Choose your stream' });
  if (input.stream && (!needsStream || !board.streams.includes(input.stream))) {
    issues.push({ path: 'stream', message: 'That stream isn’t available for this class and board' });
  }
  if (!sessionOptions(now).some((s) => s.label === input.session)) {
    issues.push({ path: 'session', message: 'Choose the current or next academic session' });
  }
  return issues;
}

export async function updatePreferences(userId: string, input: PreferencesBody) {
  const board = await Board.findOne({ _id: input.board, availability: { $ne: 'hidden' } })
    .select('category jurisdiction classes mediums streams')
    .lean();
  if (!board) throw ApiError.validation([{ location: 'body', path: 'board', message: 'Choose a board from the list' }]);

  const issues = validatePreferencesForBoard(input, board);
  if (input.jurisdiction && !(await Jurisdiction.exists({ _id: input.jurisdiction }))) {
    issues.push({ path: 'jurisdiction', message: 'Choose a state from the list' });
  }
  if (issues.length) throw ApiError.validation(issues.map((i) => ({ location: 'body', ...i })));

  // State boards imply their state; for national boards the state is optional.
  const jurisdiction = board.category === 'state' ? board.jurisdiction : input.jurisdiction;
  await User.updateOne(
    { _id: userId },
    {
      preferences: {
        board: input.board,
        jurisdiction,
        medium: input.medium,
        classLevel: input.classLevel,
        session: input.session,
        stream: input.classLevel >= 11 ? input.stream : undefined,
      },
      onboardingCompletedAt: new Date(),
    },
  );
  return toPublicUser(userId);
}

export async function updateProfile(userId: string, name: string) {
  await User.updateOne({ _id: userId }, { name });
  return toPublicUser(userId);
}

export async function changePassword(userId: string, currentPassword: string, newPassword: string) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) throw ApiError.notFound('User');
  if (!(await verifyPassword(currentPassword, user.passwordHash))) {
    throw ApiError.validation([{ location: 'body', path: 'currentPassword', message: 'Current password is incorrect' }]);
  }
  await User.updateOne({ _id: userId }, { passwordHash: await hashPassword(newPassword), passwordChangedAt: new Date() });
  await RefreshToken.updateMany({ user: userId, revokedAt: null }, { revokedAt: new Date() });
}

export async function requestDeletion(userId: string, password: string) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) throw ApiError.notFound('User');
  if (!(await verifyPassword(password, user.passwordHash))) {
    throw ApiError.validation([{ location: 'body', path: 'password', message: 'Password is incorrect' }]);
  }
  await User.updateOne({ _id: userId }, { status: 'deletion_requested', deletionRequestedAt: new Date() });
  await RefreshToken.updateMany({ user: userId, revokedAt: null }, { revokedAt: new Date() });
}
