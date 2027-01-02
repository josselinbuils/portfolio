import { request, RequestError } from '../utils/request';

type Stored<Value> = { value?: Value; version: number };

/**
 * Changes what the site keeps for the owner, who has to be signed in. The change
 * is made again on the new value when another device was faster.
 *
 * @returns The last value. Nothing is sent if the change returns the one it got.
 */
export async function changeStoredValue<Value>(
  key: string,
  change: (value: Value | undefined) => Value,
): Promise<Value> {
  const url = `/api/Storage/${key}`;

  for (;;) {
    const response = await request(url);
    const { value, version } = (await response.json()) as Stored<Value>;
    const newValue = change(value);

    if (newValue === value) {
      return newValue;
    }
    try {
      await request(url, { body: { value: newValue, version }, method: 'PUT' });
      return newValue;
    } catch (error) {
      if (!(error instanceof RequestError) || error.status !== 409) {
        throw error;
      }
    }
  }
}
