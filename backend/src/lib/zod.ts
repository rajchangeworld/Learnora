import { z } from 'zod';

export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Must be a valid id');
export const optionalId = objectId.optional().or(z.literal('').transform(() => undefined));
export const httpUrl = z.string().trim().url('Must be a valid URL').max(2000).refine((u) => /^https?:\/\//i.test(u), 'Must start with http(s)://');
export const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');

export const sourceInput = z.object({
  kind: z.enum(['official', 'licensed', 'original', 'public_resource', 'sample']),
  name: z.string().trim().min(1).max(200),
  url: httpUrl.optional().or(z.literal('').transform(() => undefined)),
  license: z.enum(['official_public', 'cc_by', 'cc_by_sa', 'licensed', 'original', 'unknown']).default('unknown'),
  isSample: z.boolean().default(false),
});

export const fileRef = z.object({
  url: z.string().trim().min(1).max(2000),
  name: z.string().trim().max(300).optional(),
  size: z.number().int().nonnegative().optional(),
  mime: z.string().max(100).optional(),
});
