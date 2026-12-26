import { type Request, type Response } from 'express';
import { isIP } from 'node:net';

import { HttpError } from '@/platform/api/HttpError';
import { sendError } from '@/platform/api/sendError';

import { fetchLinkedFile } from './helpers/fetchLinkedFile';

const DOWNLOAD_TIMEOUT_MS = 30_000;
const HTTP_TOO_MANY_REQUESTS = 429;
const MAX_MINUTE_REQUESTS = 10;
const MAX_SIMULTANEOUS_REQUESTS = 3;
const MINUTE_MS = 60_000;
/** For the visitor to receive the file, which stays in memory until then. */
const SEND_TIMEOUT_MS = 120_000;

/** Number of requests of each visitor in the current minute. */
const requestCounts = new Map<string, number>();

let minuteStart = 0;
let simultaneousCount = 0;

/** Sends the file of a public OneDrive or SharePoint link, given as the body of the request. */
export async function sendLinkedFile(
  req: Request,
  res: Response,
): Promise<void> {
  try {
    countRequest(getVisitor(req));

    const closing = new AbortController();
    const timeout = setTimeout(() => res.destroy(), SEND_TIMEOUT_MS);

    simultaneousCount++;
    res.once('close', () => {
      simultaneousCount--;
      clearTimeout(timeout);
      closing.abort();
    });

    const { data, name } = await fetchLinkedFile(
      String(req.body),
      AbortSignal.any([
        closing.signal,
        AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
      ]),
    );

    res
      .attachment(name)
      .set({
        'Cache-Control': 'no-store',
        'Content-Type': 'application/octet-stream',
        'X-Content-Type-Options': 'nosniff',
      })
      .send(Buffer.from(data.buffer));
  } catch (error) {
    sendError(req, res, error);
  }
}

/** Refuses the request if there are too many ones. */
function countRequest(visitor: string): void {
  const now = Date.now();

  if (now - minuteStart > MINUTE_MS) {
    minuteStart = now;
    requestCounts.clear();
  }
  const count = (requestCounts.get(visitor) ?? 0) + 1;

  requestCounts.set(visitor, count);

  if (
    count > MAX_MINUTE_REQUESTS ||
    simultaneousCount >= MAX_SIMULTANEOUS_REQUESTS
  ) {
    throw new HttpError(
      HTTP_TOO_MANY_REQUESTS,
      'Too many files are opened at the moment. Try again in a minute.',
    );
  }
}

/** The address that Cloudflare gives, as the one of the connection is its own. */
function getVisitor(req: Request): string {
  const address = req.get('cf-connecting-ip') ?? '';

  return isIP(address) ? address : String(req.socket.remoteAddress);
}
