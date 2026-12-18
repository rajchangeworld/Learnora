import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { env } from '../config/env.js';

/** 8–72 chars (bcrypt ignores bytes past 72), at least one letter and one number. */
export const passwordSchema = z
  .string()
  .min(8, 'Use at least 8 characters')
  .max(72, 'Use at most 72 characters')
  .regex(/[A-Za-z]/, 'Include at least one letter')
  .regex(/\d/, 'Include at least one number');

export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, env.BCRYPT_ROUNDS);
}

export function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

/** Compared against when the email doesn't exist, so response time doesn't reveal which emails are registered. */
export const DUMMY_HASH = bcrypt.hashSync('learnora-timing-dummy', 10);
