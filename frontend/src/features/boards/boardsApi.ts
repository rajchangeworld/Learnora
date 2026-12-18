import { api } from '../../lib/api';
import type { Board, BoardCategory, BoardClass, Jurisdiction, JurisdictionType } from '../../lib/types';
import { useApi } from '../../lib/useApi';

export interface BoardFilters {
  category?: BoardCategory;
  jurisdiction?: string;
  q?: string;
  page?: number;
  limit?: number;
}

export function useBoards(filters: BoardFilters = {}) {
  const { category, jurisdiction, q, page, limit } = filters;
  return useApi<Board[]>(
    (signal) => api.get<Board[]>('/boards', { category, jurisdiction, q, page, limit }, signal),
    [category, jurisdiction, q, page, limit],
  );
}

export function useBoard(idOrSlug: string | undefined) {
  return useApi<Board>((signal) => api.get<Board>(`/boards/${idOrSlug}`, undefined, signal), [idOrSlug]);
}

export function useBoardClasses(boardId: string | undefined) {
  return useApi<BoardClass[]>(
    (signal) =>
      boardId ? api.get<BoardClass[]>(`/boards/${boardId}/classes`, undefined, signal) : new Promise(() => undefined),
    [boardId],
  );
}

export function useJurisdictions(type?: JurisdictionType) {
  return useApi<Jurisdiction[]>((signal) => api.get<Jurisdiction[]>('/jurisdictions', { type }, signal), [type]);
}
