import { z } from 'zod';

export const MAX_PAGE_SIZE = 100;

/** Reusable `?page=&limit=` query schema. Merge into any list schema. */
export const paginationQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(20),
});

export type PaginationInput = z.infer<typeof paginationQuery>;

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export function toSkip({ page, limit }: PaginationInput): number {
  return (page - 1) * limit;
}

export function buildPageMeta({ page, limit }: PaginationInput, total: number): PageMeta {
  return { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) };
}
