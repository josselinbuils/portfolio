import { createHash, randomBytes } from 'node:crypto';
import path from 'node:path';

import { DATA_PATH } from '../constants';
import { createQueue } from '../utils/createQueue';
import { readJSON, writeFile } from '../utils/files';

type StoredSession = {
  expiresAt: number;
  /** The token itself is only known by the browser. */
  hash: string;
};

export const SESSIONS_PATH = path.join(DATA_PATH, 'sessions.json');

const MAX_SESSION_COUNT = 20;

const enqueue = createQueue();

/** Returns the token of the session. */
export async function createSession(durationMs: number): Promise<string> {
  const token = randomBytes(32).toString('base64url');

  await updateSessions((sessions) => [
    ...sessions.slice(1 - MAX_SESSION_COUNT),
    { expiresAt: Date.now() + durationMs, hash: computeHash(token) },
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
  const hash = computeHash(token);
  return (await readSessions()).some((session) => session.hash === hash);
}

function computeHash(token: string): string {
  return createHash('sha256').update(token).digest('base64');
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
