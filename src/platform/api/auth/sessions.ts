import { createHash, randomBytes } from 'node:crypto';
import path from 'node:path';

import { createQueue } from '../utils/createQueue';
import { readJSON, writeFile } from '../utils/files';
import { AUTH_PATH } from './constants';

type StoredSession = {
  /** Only when it is remembered: the latest time that it can be renewed to. */
  endsAt?: number;
  expiresAt: number;
  /** The token itself is only known by the browser. */
  hash: string;
};

const DAY_MS = 24 * 60 * 60 * 1000;

export const REMEMBERED_MS = 30 * DAY_MS;
export const SESSIONS_PATH = path.join(AUTH_PATH, 'sessions.json');

/** Since the login, however often it is renewed. */
const LONGEST_MS = 180 * DAY_MS;
const MAX_SESSION_COUNT = 20;

const enqueue = createQueue();

/** Returns the token of the session. */
export async function createSession(isRemembered: boolean): Promise<string> {
  const now = Date.now();
  const token = randomBytes(32).toString('base64url');

  await updateSessions((sessions) => [
    ...sessions.slice(1 - MAX_SESSION_COUNT),
    {
      ...(isRemembered && { endsAt: now + LONGEST_MS }),
      expiresAt: now + (isRemembered ? REMEMBERED_MS : DAY_MS),
      hash: computeHash(token),
    },
  ]);
  return token;
}

export async function deleteAllSessions(): Promise<void> {
  await updateSessions(() => []);
}

export async function deleteSession(token: string): Promise<void> {
  const hash = computeHash(token);
  await updateSessions((sessions) =>
    sessions.filter((session) => session.hash !== hash),
  );
}

export async function isSessionValid(token: string): Promise<boolean> {
  return findSession(await readSessions(), token) !== undefined;
}

/**
 * Makes a remembered session longer once half of its time is used. Keeps the token, as other tabs may be using it.
 *
 * @returns How long the browser can still remember it, nothing when it does not.
 */
export async function renewSession(token: string): Promise<number | undefined> {
  const now = Date.now();
  const { endsAt, expiresAt, hash } =
    findSession(await readSessions(), token) ?? {};

  if (endsAt === undefined || expiresAt === undefined) {
    return;
  }
  if (expiresAt === endsAt || expiresAt - now > REMEMBERED_MS / 2) {
    return expiresAt - now;
  }
  const newExpiresAt = Math.min(now + REMEMBERED_MS, endsAt);

  await updateSessions((sessions) =>
    sessions.map((session) =>
      session.hash === hash ? { ...session, expiresAt: newExpiresAt } : session,
    ),
  );
  return newExpiresAt - now;
}

function computeHash(token: string): string {
  return createHash('sha256').update(token).digest('base64');
}

function findSession(
  sessions: StoredSession[],
  token: string,
): StoredSession | undefined {
  const hash = computeHash(token);
  return sessions.find((session) => session.hash === hash);
}

/** From the file each time, as changing the password removes it. */
async function readSessions(): Promise<StoredSession[]> {
  const sessions = (await readJSON<StoredSession[]>(SESSIONS_PATH)) ?? [];
  return sessions.filter(({ expiresAt }) => expiresAt > Date.now());
}

async function updateSessions(
  update: (sessions: StoredSession[]) => StoredSession[],
): Promise<void> {
  await enqueue(async () =>
    writeFile(SESSIONS_PATH, JSON.stringify(update(await readSessions()))),
  );
}
