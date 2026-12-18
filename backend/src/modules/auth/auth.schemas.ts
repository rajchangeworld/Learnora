import { z } from 'zod';
import { passwordSchema } from '../../lib/password.js';
import { AGE_GROUPS } from '../users/user.model.js';

const email = z.string().trim().toLowerCase().email('Enter a valid email address').max(254);
const token = z.string().trim().min(20).max(200);

export const registerBody = z
  .object({
    name: z.string().trim().min(2, 'Enter your full name').max(80),
    email,
    password: passwordSchema,
    ageGroup: z.enum(AGE_GROUPS, { message: 'Tell us whether you are under 18' }),
    guardianEmail: email.optional(),
  })
  .superRefine((v, ctx) => {
    if (v.ageGroup === 'under_18') {
      if (!v.guardianEmail) {
        ctx.addIssue({ code: 'custom', path: ['guardianEmail'], message: 'A parent or guardian’s email is required' });
      } else if (v.guardianEmail === v.email) {
        ctx.addIssue({ code: 'custom', path: ['guardianEmail'], message: 'Use your parent or guardian’s own email' });
      }
    }
  });
export type RegisterBody = z.infer<typeof registerBody>;

export const loginBody = z.object({
  email,
  password: z.string().min(1, 'Enter your password').max(200),
});
export type LoginBody = z.infer<typeof loginBody>;

export const forgotPasswordBody = z.object({ email });
export const resetPasswordBody = z.object({ token, password: passwordSchema });
export const guardianConsentBody = z.object({ token, approve: z.boolean() });
