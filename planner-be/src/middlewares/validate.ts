import type { RequestHandler } from 'express';
import type { ObjectSchema } from 'joi';
import { AppError } from '../utils/errors';

/** Checks and cleans the input. Unknown fields are refused, so nothing unexpected reaches a query. */
export const validate =
  (schemas: { body?: ObjectSchema; query?: ObjectSchema; params?: ObjectSchema }): RequestHandler =>
  (req, _res, next) => {
    for (const part of ['params', 'query', 'body'] as const) {
      const schema = schemas[part];
      if (!schema) continue;
      const { value, error } = schema.validate(req[part] ?? {}, { abortEarly: false, convert: true });
      if (error) {
        return next(
          new AppError('INVALID_INPUT', 400, {
            fields: error.details.map((d) => ({ field: d.path.join('.'), rule: d.type })),
          }),
        );
      }
      (req as unknown as Record<string, unknown>)[part] = value;
    }
    next();
  };
