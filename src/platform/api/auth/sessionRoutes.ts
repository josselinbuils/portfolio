import {
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';

import {
  HTTP_BAD_REQUEST,
  HTTP_TOO_MANY_REQUESTS,
  HTTP_UNAUTHORIZED,
  HTTP_UNAVAILABLE,
} from '../constants';
import { HttpError } from '../HttpError';
import { Logger } from '../Logger';
import { createLimiter } from './createLimiter';
import { isPasswordRight } from './password';
import {
  createSession,
  deleteAllSessions,
  deleteSession,
  isSessionValid,
  REMEMBERED_MS,
  renewSession,
} from './sessions';

/** The prefix makes the browsers refuse it when it does not come from a secure page of this domain. */
const COOKIE_NAME = '__Host-session';
const COOKIE_OPTIONS = {
  // Out of reach of the scripts
  httpOnly: true,
  // The build manager gets it too, and asks here whether it is valid
  path: '/',
  sameSite: 'strict',
  secure: true,
} as const;
const MINUTE_MS = 60 * 1000;

const limiter = createLimiter({
  max: 5,
  maxTotal: 50,
  windowMs: 15 * MINUTE_MS,
});

/** Asked each time the site is loaded, which makes the session last longer. */
export const getSession: RequestHandler = async (req, res) => {
  const token = getToken(req);
  const isSignedIn = token !== undefined && (await isSessionValid(token));
  const maxAge = isSignedIn ? await renewSession(token) : undefined;

  if (isSignedIn && maxAge !== undefined) {
    // Each time, as the browser may have missed the last answer
    sendCookie(res, token, maxAge);
  }
  res.json({ isSignedIn });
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

  const token = await createSession(isRemembered === true);
  Logger.info('Signed in');

  sendCookie(res, token, isRemembered === true ? REMEMBERED_MS : undefined);
  res.json({ isSignedIn: true });
};

/** On this computer, or everywhere. */
export const signOut: RequestHandler = async (req, res) => {
  const token = getToken(req);

  if (token !== undefined && (await isSessionValid(token))) {
    await (req.query.everywhere === 'true'
      ? deleteAllSessions()
      : deleteSession(token));
  }
  res.clearCookie(COOKIE_NAME, COOKIE_OPTIONS);
  res.json({ isSignedIn: false });
};

/** Address of the browser. Cloudflare gives it, but it can be made up by who gets around it. */
function getClient(req: Request): string {
  return req.get('cf-connecting-ip') ?? req.socket.remoteAddress ?? '';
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

/** Without a time, the browser keeps it until it is closed. */
function sendCookie(res: Response, token: string, maxAge?: number): void {
  res.cookie(COOKIE_NAME, token, { ...COOKIE_OPTIONS, maxAge });
}
