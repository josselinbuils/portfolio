import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

import { DATA_PATH } from '../constants';
import { createQueue } from '../utils/createQueue';
import { readJSON, writeFile } from '../utils/files';
import { SESSIONS_PATH } from './sessions';

type StoredPassword = { cost: number; hash: string; salt: string };

export const MIN_PASSWORD_LENGTH = 12;

const BLOCK_SIZE = 8;
/** Takes a few tenths of a second and 128 MB. */
const COST = 2 ** 17;
const HASH_LENGTH = 32;
const PASSWORD_PATH = path.join(DATA_PATH, 'password.json');

/** One at a time, because of the memory it takes. */
const enqueue = createQueue();

/** Undefined when no password was chosen yet. */
export async function isPasswordRight(
  password: string,
): Promise<boolean | undefined> {
  const stored = await readJSON<StoredPassword>(PASSWORD_PATH);

  if (!stored) {
    return;
  }
  const hash = await computeHash(
    password,
    Buffer.from(stored.salt, 'base64'),
    stored.cost,
  );
  return timingSafeEqual(hash, Buffer.from(stored.hash, 'base64'));
}

/** Also signs out everywhere. */
export async function setPassword(password: string): Promise<void> {
  const salt = randomBytes(16);
  const hash = await computeHash(password, salt, COST);

  await writeFile(
    PASSWORD_PATH,
    JSON.stringify({
      cost: COST,
      hash: hash.toString('base64'),
      salt: salt.toString('base64'),
    } satisfies StoredPassword),
  );
  await fs.rm(SESSIONS_PATH, { force: true });
}

async function computeHash(
  password: string,
  salt: Buffer,
  cost: number,
): Promise<Buffer> {
  return enqueue(
    () =>
      new Promise((resolve, reject) => {
        scrypt(
          // The same characters can be typed in several ways
          password.normalize('NFKC'),
          salt,
          HASH_LENGTH,
          { maxmem: 256 * cost * BLOCK_SIZE, N: cost, p: 1, r: BLOCK_SIZE },
          (error, hash) => (error ? reject(error) : resolve(hash)),
        );
      }),
  );
}
