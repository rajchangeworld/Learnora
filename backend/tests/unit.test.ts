import { describe, expect, it } from 'vitest';
import { buildPageMeta, paginationQuery, toSkip } from '../src/lib/pagination.js';
import { canTransition } from '../src/shared/contentMeta.js';
import { stageForClass } from '../src/modules/education/education.service.js';
import { listBoardsQuery } from '../src/modules/education/education.schemas.js';

describe('pagination', () => {
  it('applies defaults and coerces strings', () => {
    expect(paginationQuery.parse({})).toEqual({ page: 1, limit: 20 });
    expect(paginationQuery.parse({ page: '3', limit: '10' })).toEqual({ page: 3, limit: 10 });
  });

  it('rejects oversized pages', () => {
    expect(paginationQuery.safeParse({ limit: '500' }).success).toBe(false);
    expect(paginationQuery.safeParse({ page: '0' }).success).toBe(false);
  });

  it('computes skip and meta', () => {
    expect(toSkip({ page: 3, limit: 10 })).toBe(20);
    expect(buildPageMeta({ page: 1, limit: 20 }, 45)).toEqual({ page: 1, limit: 20, total: 45, totalPages: 3 });
    expect(buildPageMeta({ page: 1, limit: 20 }, 0).totalPages).toBe(1);
  });
});

describe('school stages', () => {
  it.each([
    [1, 'foundation'],
    [5, 'foundation'],
    [6, 'middle'],
    [8, 'middle'],
    [9, 'secondary'],
    [10, 'secondary'],
    [11, 'senior_secondary'],
    [12, 'senior_secondary'],
  ] as const)('class %i → %s', (level, stage) => {
    expect(stageForClass(level)).toBe(stage);
  });
});

describe('content workflow', () => {
  it('requires verification before publishing', () => {
    expect(canTransition('draft', 'published')).toBe(false);
    expect(canTransition('under_review', 'published')).toBe(false);
    expect(canTransition('verified', 'published')).toBe(true);
  });

  it('allows archiving from any active state', () => {
    for (const s of ['draft', 'under_review', 'verified', 'published'] as const) {
      expect(canTransition(s, 'archived')).toBe(true);
    }
  });
});

describe('board list query', () => {
  it('rejects unknown categories', () => {
    expect(listBoardsQuery.safeParse({ category: 'foo' }).success).toBe(false);
    expect(listBoardsQuery.safeParse({ category: 'state' }).success).toBe(true);
  });
});
