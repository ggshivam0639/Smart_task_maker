import { ApiError } from '../utils/ApiError.js';
import { isProd } from '../config/env.js';

// Express 5 forwards rejected promises from handlers here, so no asyncHandler wrapper is needed.
export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  let { status = 500, code = 'INTERNAL_ERROR', message, details } = err;

  if (!(err instanceof ApiError)) {
    if (err.name === 'ValidationError') {
      status = 400;
      code = 'VALIDATION_ERROR';
      message = 'Validation failed';
      details = Object.fromEntries(
        Object.entries(err.errors ?? {}).map(([key, e]) => [key, e.message]),
      );
    } else if (err.name === 'CastError') {
      status = 404;
      code = 'NOT_FOUND';
      message = 'Not found';
    } else if (typeof err.code === 'number' && err.code === 11000) {
      status = 409;
      code = 'CONFLICT';
      message = 'A record with that value already exists';
    } else if (err.type === 'entity.parse.failed') {
      status = 400;
      code = 'VALIDATION_ERROR';
      message = 'Malformed JSON body';
    } else if (err.type === 'entity.too.large') {
      status = 413;
      code = 'PAYLOAD_TOO_LARGE';
      message = 'Request body is too large';
    } else {
      message = isProd ? 'Something went wrong' : err.message;
    }
  }

  if (status >= 500) console.error(err);

  res.status(status).json({ error: { code, message, ...(details ? { details } : {}) } });
}
