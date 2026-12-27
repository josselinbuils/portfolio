import { type NextFunction, type Request, type Response } from 'express';

import { HttpError } from '@/platform/api/HttpError';

import { HTTP_FORBIDDEN } from '../constants';

const SAFE_METHODS = ['GET', 'HEAD'];

/** Refuses the changes asked by another site, and keeps the answers out of the caches. */
export function protect(req: Request, res: Response, next: NextFunction): void {
  res.set({
    'Cache-Control': 'no-store',
    // An answer opened as a page cannot run anything
    'Content-Security-Policy': "default-src 'none'; sandbox",
    'X-Content-Type-Options': 'nosniff',
  });

  if (!SAFE_METHODS.includes(req.method) && !isFromSameSite(req)) {
    throw new HttpError(HTTP_FORBIDDEN, 'Not from this site');
  }
  next();
}

function isFromSameSite(req: Request): boolean {
  const site = req.get('sec-fetch-site');

  if (site !== undefined) {
    return site === 'same-origin';
  }
  const origin = req.get('origin');

  return (
    origin !== undefined &&
    URL.canParse(origin) &&
    new URL(origin).host === req.get('host')
  );
}
