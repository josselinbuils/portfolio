import { type Request, type Response } from 'express';

import { HTTP_INTERNAL_ERROR } from './constants';
import { Logger } from './Logger';

type AsyncRequestHandler = (req: Request) => Promise<unknown>;
type RequestHandler = (req: Request, res: Response) => void;

export function asyncRoute(handler: AsyncRequestHandler): RequestHandler {
  return (req: Request, res: Response) => {
    handler(req)
      .then(res.json.bind(res))
      .catch((error: unknown) => {
        Logger.error(String((error as Error).stack));
        res.status(HTTP_INTERNAL_ERROR).end();
      });
  };
}
