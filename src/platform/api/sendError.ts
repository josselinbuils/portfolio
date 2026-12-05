import { type Request, type Response } from 'express';

import { HTTP_INTERNAL_ERROR } from './constants';
import { HttpError } from './HttpError';
import { Logger } from './Logger';

export function sendError(req: Request, res: Response, error: unknown): void {
  if (error instanceof HttpError) {
    Logger.info(`${error.status} ${req.originalUrl}: ${error.message}`);
    res.status(error.status).json({ error: error.message });
    return;
  }
  Logger.error(String((error as Error).stack));
  res.status(HTTP_INTERNAL_ERROR).end();
}
