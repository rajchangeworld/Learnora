import { z } from 'zod';
import { paginationQuery } from '../../lib/pagination.js';
import { BOARD_CATEGORIES } from './board.model.js';
import { JURISDICTION_TYPES } from './jurisdiction.model.js';

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Must be a valid id');
const slug = z.string().regex(/^[a-z0-9-]{1,80}$/, 'Must be a valid slug');

export const listBoardsQuery = paginationQuery.extend({
  category: z.enum(BOARD_CATEGORIES).optional(),
  /** Jurisdiction id or code ("MH", "IN"). */
  jurisdiction: z.string().trim().min(1).max(30).optional(),
  q: z.string().trim().min(1).max(80).optional(),
});
export type ListBoardsQuery = z.infer<typeof listBoardsQuery>;

export const boardParam = z.object({ idOrSlug: z.union([objectId, slug]) });
export const boardIdParam = z.object({ id: objectId });

export const listJurisdictionsQuery = z.object({
  type: z.enum(JURISDICTION_TYPES).optional(),
});
export type ListJurisdictionsQuery = z.infer<typeof listJurisdictionsQuery>;
