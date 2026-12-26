const LIFETIME_MS = 5 * 60_000;
const SIZE_MAX = 50;

const answers = new Map<string, unknown>();

/** Gives the last answer again for a few minutes. The failures are not kept. */
export async function remember<T>(
  key: string,
  ask: () => Promise<T>,
): Promise<T> {
  if (answers.has(key)) {
    return answers.get(key) as T;
  }
  const answer = await ask();

  answers.set(key, answer);
  setTimeout(() => answers.delete(key), LIFETIME_MS);

  if (answers.size > SIZE_MAX) {
    const [oldestKey] = answers.keys();
    answers.delete(oldestKey);
  }
  return answer;
}
