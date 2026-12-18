import { Router } from 'express';
import { getValidated, validate } from '../../middleware/validate.js';
import * as education from './education.service.js';
import {
  boardIdParam,
  boardParam,
  listBoardsQuery,
  listJurisdictionsQuery,
  type ListBoardsQuery,
  type ListJurisdictionsQuery,
} from './education.schemas.js';

// Express 5 forwards rejected promises to the error handler automatically,
// so handlers can be plain async functions.
export const educationRouter = Router();

educationRouter.get('/boards', validate({ query: listBoardsQuery }), async (_req, res) => {
  const result = await education.listBoards(getValidated<ListBoardsQuery>(res, 'query'));
  res.set('Cache-Control', 'public, max-age=60');
  res.json(result);
});

educationRouter.get('/boards/:id/classes', validate({ params: boardIdParam }), async (_req, res) => {
  const { id } = getValidated<{ id: string }>(res, 'params');
  res.json({ data: await education.getBoardClasses(id) });
});

educationRouter.get('/boards/:idOrSlug', validate({ params: boardParam }), async (_req, res) => {
  const { idOrSlug } = getValidated<{ idOrSlug: string }>(res, 'params');
  res.json({ data: await education.getBoard(idOrSlug) });
});

educationRouter.get('/jurisdictions', validate({ query: listJurisdictionsQuery }), async (_req, res) => {
  const data = await education.listJurisdictions(getValidated<ListJurisdictionsQuery>(res, 'query'));
  res.set('Cache-Control', 'public, max-age=300');
  res.json({ data });
});

educationRouter.get('/mediums', async (_req, res) => {
  res.set('Cache-Control', 'public, max-age=300');
  res.json({ data: await education.listMediums() });
});
