import { z } from 'zod';
import { ApiError } from '../utils/ApiError.js';

/**
 * Validates and replaces request input.
 * body and params are overwritten with the parsed values; Express 5 exposes query as a
 * getter-only property, so the parsed query is exposed as req.validQuery instead.
 */
export function validate(schemas) {
  return (req, res, next) => {
    for (const key of ['body', 'params', 'query']) {
      const schema = schemas[key];
      if (!schema) continue;

      const result = schema.safeParse(req[key]);
      if (!result.success) {
        throw ApiError.badRequest('Validation failed', z.flattenError(result.error).fieldErrors);
      }

      if (key === 'query') req.validQuery = result.data;
      else req[key] = result.data;
    }
    next();
  };
}
