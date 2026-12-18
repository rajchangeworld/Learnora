import { z } from 'zod';
import { passwordSchema } from '../../lib/password.js';
import { CLASS_LEVELS, STREAMS } from '../education/board.model.js';

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Must be a valid id');

export const preferencesBody = z.object({
  board: objectId,
  jurisdiction: objectId.optional(),
  medium: objectId,
  classLevel: z.coerce
    .number()
    .int()
    .refine((n) => (CLASS_LEVELS as readonly number[]).includes(n), 'Choose a class from 1 to 12'),
  session: z.string().regex(/^\d{4}-\d{2}$/, 'Choose an academic session'),
  stream: z.enum(STREAMS).optional(),
});
export type PreferencesBody = z.infer<typeof preferencesBody>;

export const updateProfileBody = z.object({
  name: z.string().trim().min(2, 'Enter your full name').max(80),
});

export const changePasswordBody = z.object({
  currentPassword: z.string().min(1, 'Enter your current password').max(200),
  newPassword: passwordSchema,
});

export const deletionRequestBody = z.object({
  password: z.string().min(1, 'Enter your password to confirm').max(200),
});
