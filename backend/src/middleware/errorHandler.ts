import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { ApiError } from '../lib/ApiError.js';
import { logger } from '../lib/logger.js';
import { isProd } from '../config/env.js';

export function notFound(req: Request, _res: Response, next: NextFunction) {
  next(new ApiError(404, 'NOT_FOUND', `Route ${req.method} ${req.originalUrl} not found`));
}

/** Converts every thrown error into the standard `{ error: {...} }` envelope. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  let apiError: ApiError;

  if (err instanceof ApiError) {
    apiError = err;
  } else if (err instanceof mongoose.Error.CastError) {
    apiError = ApiError.badRequest(`Invalid value for "${err.path}"`);
  } else if (err instanceof mongoose.Error.ValidationError) {
    apiError = ApiError.validation(
      Object.values(err.errors).map((e) => ({ location: 'body', path: e.path, message: e.message })),
    );
  } else if (isDuplicateKeyError(err)) {
    apiError = ApiError.conflict('A record with these details already exists');
  } else if (isBodyParseError(err)) {
    apiError = ApiError.badRequest('Malformed JSON body');
  } else if (httpStatus(err) === 413) {
    apiError = new ApiError(413, 'BAD_REQUEST', 'That request is too large.');
  } else if (httpStatus(err) === 404 || httpStatus(err) === 403) {
    apiError = ApiError.notFound('File');
  } else if ((httpStatus(err) ?? 0) >= 400 && (httpStatus(err) ?? 0) < 500) {
    apiError = ApiError.badRequest('Bad request');
  } else {
    apiError = new ApiError(500, 'INTERNAL_ERROR', 'Something went wrong. Please try again.');
  }

  if (apiError.status >= 500) {
    logger.error('Unhandled error', {
      method: req.method,
      url: req.originalUrl,
      error: err instanceof Error ? { name: err.name, message: err.message, stack: err.stack } : String(err),
    });
  }

  res.status(apiError.status).json({
    error: {
      code: apiError.code,
      message: apiError.message,
      ...(apiError.details !== undefined ? { details: apiError.details } : {}),
      // Stack traces never leave the server in production.
      ...(!isProd && apiError.status >= 500 && err instanceof Error ? { debug: err.message } : {}),
    },
  });
}

function isDuplicateKeyError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: number }).code === 11000;
}

/** Status set by Express internals (static files, body limits, multer). */
function httpStatus(err: unknown): number | undefined {
  if (typeof err !== 'object' || err === null) return undefined;
  const e = err as { status?: unknown; statusCode?: unknown; code?: unknown };
  if (e.code === 'LIMIT_FILE_SIZE') return 413;
  const s = e.status ?? e.statusCode;
  return typeof s === 'number' ? s : undefined;
}

function isBodyParseError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { type?: string }).type === 'entity.parse.failed';
}
