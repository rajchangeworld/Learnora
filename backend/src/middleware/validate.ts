import type { NextFunction, Request, Response } from 'express';
import type { ZodType } from 'zod';
import { ApiError } from '../lib/ApiError.js';

interface Schemas {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}

export interface Validated {
  body?: unknown;
  query?: unknown;
  params?: unknown;
}

/**
 * Validates and coerces request parts with Zod.
 * Parsed values are stored on `res.locals.validated` (Express 5 makes
 * `req.query` read-only), read them back with `getValidated()`.
 */
export function validate(schemas: Schemas) {
  return (req: Request, res: Response, next: NextFunction) => {
    const validated: Validated = {};
    const issues: { location: string; path: string; message: string }[] = [];

    for (const location of ['params', 'query', 'body'] as const) {
      const schema = schemas[location];
      if (!schema) continue;
      const result = schema.safeParse(req[location] ?? {});
      if (result.success) {
        validated[location] = result.data;
      } else {
        for (const issue of result.error.issues) {
          issues.push({ location, path: issue.path.join('.'), message: issue.message });
        }
      }
    }

    if (issues.length) return next(ApiError.validation(issues));
    res.locals.validated = validated;
    next();
  };
}

export function getValidated<T>(res: Response, location: keyof Validated): T {
  return (res.locals.validated as Validated | undefined)?.[location] as T;
}
