import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { request, RequestError, type RequestOptions } from '../utils/request';
import { changeStoredValue } from './ownerStorage';

vi.mock('../utils/request', async (importActual) => ({
  ...(await importActual<object>()),
  request: vi.fn<typeof request>(),
}));

describe('changeStoredValue', () => {
  let stored: { value?: string[]; version: number };

  beforeEach(() => {
    stored = { version: 0 };
    vi.mocked(request).mockImplementation(
      (_, { body, method }: RequestOptions = {}) => {
        const change = body as Required<typeof stored>;

        if (method === 'PUT' && change.version !== stored.version) {
          return Promise.reject(
            new RequestError(409, 'Changed on another device'),
          );
        }
        if (method === 'PUT') {
          stored = { ...change, version: stored.version + 1 };
        }
        return Promise.resolve(Response.json(stored));
      },
    );
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('makes the change again when another device was faster', async () => {
    const change = vi.fn<(list?: string[]) => string[]>((list = []) => {
      if (change.mock.calls.length === 1) {
        stored = { value: ['phone'], version: 1 };
      }
      return [...list, 'computer'];
    });

    expect(await changeStoredValue('key', change)).toEqual([
      'phone',
      'computer',
    ]);
    expect(stored).toEqual({ value: ['phone', 'computer'], version: 2 });
  });

  it('sends nothing when nothing changes', async () => {
    stored = { value: ['a'], version: 1 };
    await changeStoredValue<string[]>('key', (list = []) => list);

    expect(request).toHaveBeenCalledOnce();
  });
});
