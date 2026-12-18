import { Types, type QueryFilter } from 'mongoose';
import { ApiError } from '../../lib/ApiError.js';
import { buildPageMeta, toSkip } from '../../lib/pagination.js';
import { Board, type BoardDoc } from './board.model.js';
import { Jurisdiction } from './jurisdiction.model.js';
import { Medium } from './medium.model.js';
import type { ListBoardsQuery, ListJurisdictionsQuery } from './education.schemas.js';

/** Fields students may see. Internal verification actors are never exposed. */
const PUBLIC_BOARD_FIELDS =
  'name abbreviation slug category jurisdiction description officialWebsite classes mediums streams availability verification.status verification.checkedAt updatedAt';

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export type SchoolStage = 'foundation' | 'middle' | 'secondary' | 'senior_secondary';

/** Classes 1–5 foundation, 6–8 middle, 9–10 secondary, 11–12 senior secondary. */
export function stageForClass(level: number): SchoolStage {
  if (level <= 5) return 'foundation';
  if (level <= 8) return 'middle';
  if (level <= 10) return 'secondary';
  return 'senior_secondary';
}

async function resolveJurisdictionId(value: string): Promise<Types.ObjectId | null> {
  if (Types.ObjectId.isValid(value) && value.length === 24) return new Types.ObjectId(value);
  const j = await Jurisdiction.findOne({ code: value.toUpperCase() }).select('_id').lean();
  return j?._id ?? null;
}

export async function listBoards(query: ListBoardsQuery) {
  const filter: QueryFilter<BoardDoc> = { availability: { $ne: 'hidden' } };
  if (query.category) filter.category = query.category;
  if (query.jurisdiction) {
    const id = await resolveJurisdictionId(query.jurisdiction);
    if (!id) return { data: [], meta: buildPageMeta(query, 0) };
    filter.jurisdiction = id;
  }
  if (query.q) {
    const rx = new RegExp(escapeRegex(query.q), 'i');
    filter.$or = [{ name: rx }, { abbreviation: rx }];
  }

  const [data, total] = await Promise.all([
    Board.find(filter)
      .select(PUBLIC_BOARD_FIELDS)
      .populate('jurisdiction', 'name code slug type')
      .populate('mediums', 'name nativeName code')
      .sort({ sortOrder: 1, name: 1 })
      .skip(toSkip(query))
      .limit(query.limit)
      .lean(),
    Board.countDocuments(filter),
  ]);

  return { data, meta: buildPageMeta(query, total) };
}

export async function getBoard(idOrSlug: string) {
  const filter = Types.ObjectId.isValid(idOrSlug) && idOrSlug.length === 24 ? { _id: idOrSlug } : { slug: idOrSlug };
  const board = await Board.findOne({ ...filter, availability: { $ne: 'hidden' } })
    .select(`${PUBLIC_BOARD_FIELDS} examPattern`)
    .populate('jurisdiction', 'name code slug type')
    .populate('mediums', 'name nativeName code')
    .lean();
  if (!board) throw ApiError.notFound('Board');
  return board;
}

export async function getBoardClasses(id: string) {
  const board = await Board.findOne({ _id: id, availability: { $ne: 'hidden' } })
    .select('classes streams availability')
    .lean();
  if (!board) throw ApiError.notFound('Board');
  return [...board.classes]
    .sort((a, b) => a - b)
    .map((level) => ({
      level,
      label: `Class ${level}`,
      stage: stageForClass(level),
      streams: level >= 11 ? board.streams : [],
    }));
}

/** States/UTs with how many listed boards each has (for the state directory). */
export async function listJurisdictions(query: ListJurisdictionsQuery) {
  const filter: Record<string, unknown> = { isActive: true };
  if (query.type) filter.type = query.type;

  const [jurisdictions, counts] = await Promise.all([
    Jurisdiction.find(filter).select('name code slug type').sort({ type: 1, name: 1 }).lean(),
    Board.aggregate<{ _id: Types.ObjectId; count: number }>([
      { $match: { availability: { $ne: 'hidden' } } },
      { $group: { _id: '$jurisdiction', count: { $sum: 1 } } },
    ]),
  ]);

  const byId = new Map(counts.map((c) => [String(c._id), c.count]));
  return jurisdictions.map((j) => ({ ...j, boardCount: byId.get(String(j._id)) ?? 0 }));
}

export async function listMediums() {
  return Medium.find({ isActive: true }).select('name nativeName code script').sort({ name: 1 }).lean();
}
