import { type NextFunction, type Request, type Response } from 'express';

import { HTTP_INTERNAL_ERROR } from './constants';
import { HttpError } from './HttpError';
import { sendError } from './sendError';

/** Last handler of the routes that receive private content. */
export function handleError(
  error: Error & { status?: number },
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (res.headersSent) {
    next(error);
    return;
  }
  const { status = HTTP_INTERNAL_ERROR } = error;

  sendError(
    req,
    res,
    error instanceof HttpError || status >= HTTP_INTERNAL_ERROR
      ? error
      : // The message of a body that cannot be read would show a part of it in the logs
        new HttpError(status, 'Invalid request'),
  );
}
