import { randomUUID } from 'node:crypto';
import type { Types } from 'mongoose';
import { env } from '../../config/env.js';
import { ApiError } from '../../lib/ApiError.js';
import { getMailer } from '../../lib/mailer.js';
import { DUMMY_HASH, hashPassword, verifyPassword } from '../../lib/password.js';
import { days, generateOpaqueToken, hashToken, minutes, signAccessToken } from '../../lib/tokens.js';
import { getSettings } from '../admin/admin.models.js';
import { User } from '../users/user.model.js';
import { toPublicUser } from '../users/users.service.js';
import { RefreshToken } from './refreshToken.model.js';
import type { LoginBody, RegisterBody } from './auth.schemas.js';

const MAX_FAILED_LOGINS = 5;
const LOCK_MINUTES = 15;
const RESET_TTL_MIN = 30;
const CONSENT_TTL_DAYS = 7;

export interface IssuedSession {
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
}

async function issueSession(
  user: { _id: Types.ObjectId; role: string },
  userAgent?: string,
  family: string = randomUUID(),
): Promise<IssuedSession> {
  const refreshToken = generateOpaqueToken(48);
  const refreshExpiresAt = new Date(Date.now() + days(env.REFRESH_TTL_DAYS));
  await RefreshToken.create({
    user: user._id,
    tokenHash: hashToken(refreshToken),
    family,
    expiresAt: refreshExpiresAt,
    userAgent: userAgent?.slice(0, 300),
  });
  return {
    accessToken: signAccessToken({ sub: String(user._id), role: user.role }),
    refreshToken,
    refreshExpiresAt,
  };
}

async function sendGuardianConsentEmail(user: { _id: Types.ObjectId; name: string }, guardianEmail: string) {
  const token = generateOpaqueToken();
  await User.updateOne(
    { _id: user._id },
    {
      'guardian.consentTokenHash': hashToken(token),
      'guardian.consentTokenExpiresAt': new Date(Date.now() + days(CONSENT_TTL_DAYS)),
      'guardian.consentRequestedAt': new Date(),
    },
  );
  const link = `${env.APP_URL}/guardian-consent?token=${encodeURIComponent(token)}`;
  await getMailer().send({
    to: guardianEmail,
    template: 'guardian_consent',
    subject: `${user.name} would like to use Learnora`,
    text:
      `Hello,\n\n${user.name} has created a Learnora account and listed you as their parent or guardian.\n\n` +
      `Learnora is a study platform for school students. To let ${user.name} use it, please review and approve here ` +
      `(the link works for ${CONSENT_TTL_DAYS} days):\n${link}\n\n` +
      `We store only their name, email, age group and study preferences. We never sell student data or show targeted ads.\n\n` +
      `If you don't recognise this, you can ignore this email or decline using the same link.`,
  });
}

export async function register(input: RegisterBody, userAgent?: string) {
  if (!(await getSettings()).allowRegistrations) throw ApiError.forbidden('New sign-ups are paused right now. Please try again later.');
  const exists = await User.exists({ email: input.email });
  if (exists) throw ApiError.conflict('An account with this email already exists. Try signing in instead.');

  const isMinor = input.ageGroup === 'under_18';
  const user = await User.create({
    name: input.name,
    email: input.email,
    passwordHash: await hashPassword(input.password),
    ageGroup: input.ageGroup,
    status: isMinor ? 'pending_guardian_consent' : 'active',
    guardian: isMinor ? { email: input.guardianEmail } : undefined,
    lastLoginAt: new Date(),
  });

  if (isMinor && input.guardianEmail) await sendGuardianConsentEmail(user, input.guardianEmail);

  const session = await issueSession(user, userAgent);
  return { user: await toPublicUser(user._id), session };
}

export async function login(input: LoginBody, userAgent?: string) {
  const user = await User.findOne({ email: input.email }).select('+passwordHash +failedLoginCount +lockedUntil');

  if (!user) {
    await verifyPassword(input.password, DUMMY_HASH); // keep timing similar
    throw new ApiError(401, 'UNAUTHORIZED', 'Email or password is incorrect.');
  }
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    throw new ApiError(429, 'RATE_LIMITED', 'Too many failed attempts. Please wait 15 minutes or reset your password.');
  }

  const ok = await verifyPassword(input.password, user.passwordHash);
  if (!ok) {
    const failed = (user.failedLoginCount ?? 0) + 1;
    await User.updateOne(
      { _id: user._id },
      failed >= MAX_FAILED_LOGINS
        ? { failedLoginCount: 0, lockedUntil: new Date(Date.now() + minutes(LOCK_MINUTES)) }
        : { failedLoginCount: failed },
    );
    throw new ApiError(401, 'UNAUTHORIZED', 'Email or password is incorrect.');
  }
  if (user.status === 'disabled') throw ApiError.forbidden('This account has been disabled. Contact support for help.');
  if (user.status === 'deletion_requested') throw ApiError.forbidden('This account is closed and scheduled for deletion.');

  await User.updateOne({ _id: user._id }, { failedLoginCount: 0, $unset: { lockedUntil: 1 }, lastLoginAt: new Date() });
  const session = await issueSession(user, userAgent);
  return { user: await toPublicUser(user._id), session };
}

/** Rotates a refresh token. Reusing an old token revokes the whole login family. */
export async function refresh(presented: string | undefined, userAgent?: string) {
  if (!presented) throw ApiError.unauthorized('Please sign in.');
  const record = await RefreshToken.findOne({ tokenHash: hashToken(presented) });
  if (!record || record.expiresAt < new Date()) throw ApiError.unauthorized('Your session has ended. Please sign in again.');

  if (record.revokedAt) {
    await RefreshToken.updateMany({ family: record.family, revokedAt: null }, { revokedAt: new Date() });
    throw ApiError.unauthorized('Your session has ended. Please sign in again.');
  }

  const user = await User.findById(record.user).select('role status').lean();
  if (!user || user.status === 'disabled' || user.status === 'deletion_requested') {
    await RefreshToken.updateOne({ _id: record._id }, { revokedAt: new Date() });
    throw ApiError.unauthorized('Please sign in.');
  }

  const session = await issueSession(user, userAgent, record.family);
  // Guarded update: if two refreshes race, only one wins; the loser looks like reuse next time.
  const rotated = await RefreshToken.updateOne(
    { _id: record._id, revokedAt: null },
    { revokedAt: new Date(), replacedByHash: hashToken(session.refreshToken) },
  );
  if (rotated.modifiedCount === 0) {
    await RefreshToken.updateMany({ family: record.family }, { revokedAt: new Date() });
    throw ApiError.unauthorized('Your session has ended. Please sign in again.');
  }
  return { user: await toPublicUser(user._id), session };
}

export async function logout(presented: string | undefined) {
  if (!presented) return;
  const record = await RefreshToken.findOne({ tokenHash: hashToken(presented) }).select('family').lean();
  if (record) await RefreshToken.updateMany({ family: record.family, revokedAt: null }, { revokedAt: new Date() });
}

export async function revokeAllSessions(userId: Types.ObjectId | string) {
  await RefreshToken.updateMany({ user: userId, revokedAt: null }, { revokedAt: new Date() });
}

/** Always succeeds from the caller's point of view, so it can't be used to discover accounts. */
export async function forgotPassword(email: string) {
  const user = await User.findOne({ email, status: { $ne: 'disabled' } }).select('name email').lean();
  if (!user) return;
  const token = generateOpaqueToken();
  await User.updateOne(
    { _id: user._id },
    { resetTokenHash: hashToken(token), resetTokenExpiresAt: new Date(Date.now() + minutes(RESET_TTL_MIN)) },
  );
  await getMailer().send({
    to: user.email,
    template: 'password_reset',
    subject: 'Reset your Learnora password',
    text:
      `Hi ${user.name},\n\nUse this link to choose a new password. It works for ${RESET_TTL_MIN} minutes and can be used once:\n` +
      `${env.APP_URL}/reset-password?token=${encodeURIComponent(token)}\n\n` +
      `If you didn't ask for this, you can ignore this email — your password won't change.`,
  });
}

export async function resetPassword(token: string, password: string) {
  const user = await User.findOne({ resetTokenHash: hashToken(token), resetTokenExpiresAt: { $gt: new Date() } }).select('_id');
  if (!user) throw ApiError.badRequest('This reset link is invalid or has expired. Please request a new one.');
  await User.updateOne(
    { _id: user._id },
    {
      passwordHash: await hashPassword(password),
      passwordChangedAt: new Date(),
      failedLoginCount: 0,
      $unset: { resetTokenHash: 1, resetTokenExpiresAt: 1, lockedUntil: 1 },
    },
  );
  await revokeAllSessions(user._id);
}

export async function respondToGuardianConsent(token: string, approve: boolean) {
  const user = await User.findOne({
    'guardian.consentTokenHash': hashToken(token),
    'guardian.consentTokenExpiresAt': { $gt: new Date() },
  }).select('name status');
  if (!user) throw ApiError.badRequest('This approval link is invalid or has expired. Ask the student to send a new one from their account.');

  const firstName = user.name.split(' ')[0];
  const clearToken = { $unset: { 'guardian.consentTokenHash': 1, 'guardian.consentTokenExpiresAt': 1 } };
  if (approve) {
    await User.updateOne({ _id: user._id }, { status: 'active', 'guardian.consentedAt': new Date(), ...clearToken });
  } else {
    // Declined: the account is closed and its data scheduled for deletion.
    await User.updateOne({ _id: user._id }, { status: 'deletion_requested', deletionRequestedAt: new Date(), ...clearToken });
    await revokeAllSessions(user._id);
  }
  return { studentFirstName: firstName, approved: approve };
}

export async function resendGuardianConsent(userId: string) {
  const user = await User.findById(userId).select('name status guardian').lean();
  if (!user) throw ApiError.notFound('User');
  if (user.status !== 'pending_guardian_consent' || !user.guardian?.email) {
    throw ApiError.badRequest('No approval is pending for this account.');
  }
  if (user.guardian.consentRequestedAt && Date.now() - user.guardian.consentRequestedAt.getTime() < minutes(2)) {
    throw new ApiError(429, 'RATE_LIMITED', 'We just sent an email. Please wait a couple of minutes before trying again.');
  }
  await sendGuardianConsentEmail(user, user.guardian.email);
}
