import { type Request, type Response } from 'express';

import { sendError } from './sendError';

type RequestHandler = (req: Request, res: Response) => void;
type SyncRequestHandler = (req: Request) => unknown;

export function syncRoute(handler: SyncRequestHandler): RequestHandler {
  return (req: Request, res: Response) => {
    try {
      res.json(handler(req));
    } catch (error) {
      sendError(req, res, error);
    }
  };
}
