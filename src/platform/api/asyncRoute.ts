import { type Request, type Response } from 'express';

import { sendError } from './sendError';

type AsyncRequestHandler = (req: Request) => Promise<unknown>;
type RequestHandler = (req: Request, res: Response) => void;

export function asyncRoute(handler: AsyncRequestHandler): RequestHandler {
  return (req: Request, res: Response) => {
    handler(req)
      .then(res.json.bind(res))
      .catch((error: unknown) => sendError(req, res, error));
  };
}
