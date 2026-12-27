import {
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';

import { HTTP_BAD_REQUEST } from '@/platform/api/constants';
import { HttpError } from '@/platform/api/HttpError';
import { Logger } from '@/platform/api/Logger';

import {
  HTTP_TOO_MANY_REQUESTS,
  HTTP_UNAUTHORIZED,
  HTTP_UNAVAILABLE,
} from '../constants';
import { createLimiter } from './createLimiter';
import { isPasswordRight } from './password';
import {
  createSession,
  deleteAllSessions,
  deleteSession,
  isSessionValid,
} from './sessions';

/** The prefix makes the browsers refuse it when it does not come from a secure page. */
const COOKIE_NAME = '__Secure-cad-session';
const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

const limiter = createLimiter({
  max: 5,
  maxTotal: 50,
  windowMs: 15 * MINUTE_MS,
});

export const getSession: RequestHandler = async (req, res) => {
  res.json({ isSignedIn: await hasSession(req) });
};

/** Lets the next handlers answer to the owner only. */
export async function requireSession(
  req: Request,
  _: Response,
  next: NextFunction,
): Promise<void> {
  if (!(await hasSession(req))) {
    throw new HttpError(HTTP_UNAUTHORIZED, 'Not signed in');
  }
  next();
}

export const signIn: RequestHandler = async (req, res) => {
  const { isRemembered, password } = (req.body ?? {}) as Record<
    string,
    unknown
  >;

  if (typeof password !== 'string') {
    throw new HttpError(HTTP_BAD_REQUEST, 'The password is missing');
  }
  const client = getClient(req);
  const waitMs = limiter.take(client);

  if (waitMs > 0) {
    res.set('Retry-After', String(Math.ceil(waitMs / 1000)));
    throw new HttpError(
      HTTP_TOO_MANY_REQUESTS,
      `Too many tries. Wait ${Math.ceil(waitMs / MINUTE_MS)} min`,
    );
  }
  const isRight = await isPasswordRight(password);

  if (isRight === undefined) {
    throw new HttpError(HTTP_UNAVAILABLE, 'No password was chosen yet');
  }
  if (!isRight) {
    throw new HttpError(HTTP_UNAUTHORIZED, 'Wrong password');
  }
  limiter.forget(client);

  const durationMs = (isRemembered === true ? 30 : 1) * DAY_MS;
  const token = await createSession(durationMs);
  Logger.info('CAD: signed in');

  res
    .cookie(COOKIE_NAME, token, {
      ...getCookieOptions(req),
      // Otherwise until the browser is closed
      ...(isRemembered === true && { maxAge: durationMs }),
    })
    .json({ isSignedIn: true });
};

/** On this computer, or everywhere. */
export const signOut: RequestHandler = async (req, res) => {
  const token = getToken(req);

  if (token !== undefined && (await isSessionValid(token))) {
    await (req.query.everywhere === 'true'
      ? deleteAllSessions()
      : deleteSession(token));
  }
  res.clearCookie(COOKIE_NAME, getCookieOptions(req));
  res.json({ isSignedIn: false });
};

/** Address of the browser. Cloudflare gives it, but it can be made up by who gets around it. */
function getClient(req: Request): string {
  return req.get('cf-connecting-ip') ?? req.socket.remoteAddress ?? '';
}

function getCookieOptions({ baseUrl }: Request) {
  return {
    // Out of reach of the scripts
    httpOnly: true,
    // Not sent to the other servers of the domain
    path: baseUrl,
    sameSite: 'strict',
    secure: true,
  } as const;
}

function getToken(req: Request): string | undefined {
  return req
    .get('cookie')
    ?.split('; ')
    .find((cookie) => cookie.startsWith(`${COOKIE_NAME}=`))
    ?.slice(COOKIE_NAME.length + 1);
}

async function hasSession(req: Request): Promise<boolean> {
  const token = getToken(req);
  return token !== undefined && isSessionValid(token);
}
