import type { ErrorRequestHandler } from 'express';
import { AppError } from '../utils/errors';

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (res.headersSent) return;
  if (err instanceof AppError) return void res.status(err.status).json({ code: err.code, params: err.params });
  if (err?.name === 'CastError' || err?.name === 'ValidationError')
    return void res.status(400).json({ code: 'INVALID_INPUT', params: {} });
  if (err?.code === 11000) return void res.status(409).json({ code: 'ALREADY_EXISTS', params: {} });
  if (err?.type === 'entity.parse.failed' || err?.type === 'entity.too.large')
    return void res.status(400).json({ code: 'INVALID_INPUT', params: {} });
  // The details stay here, in the server's log.
  console.error(new Date().toISOString(), req.method, req.route?.path ?? '', err);
  res.status(500).json({ code: 'SERVER_ERROR', params: {} });
};
