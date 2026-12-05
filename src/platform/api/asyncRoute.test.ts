import { type Request, type Response } from 'express';
import { describe, expect, it, vi } from 'vitest';

import { asyncRoute } from './asyncRoute';
import { HttpError } from './HttpError';
import { Logger } from './Logger';

const req = { originalUrl: '/api/test' } as unknown as Request;

async function respond(handler: () => Promise<unknown>) {
  const { promise, resolve } = Promise.withResolvers<undefined>();
  const end = vi.fn<() => void>(() => resolve(undefined));
  const json = vi.fn<(body: unknown) => void>(() => resolve(undefined));
  const status = vi.fn<(code: number) => unknown>(() => res);
  const res = { end, json, status } as unknown as Response;

  asyncRoute(handler)(req, res);
  await promise;

  return { end, json, status };
}

describe('asyncRoute', () => {
  it('sends the handler result as JSON', async () => {
    const { json } = await respond(() => Promise.resolve({ ok: true }));

    expect(json).toHaveBeenCalledWith({ ok: true });
  });

  it('answers an HttpError with its status and message', async () => {
    vi.spyOn(Logger, 'info').mockImplementation(() => {});

    const { json, status } = await respond(() =>
      Promise.reject(new HttpError(400, 'Invalid tag')),
    );

    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith({ error: 'Invalid tag' });
  });

  it('answers any other error with a 500', async () => {
    const error = vi.spyOn(Logger, 'error').mockImplementation(() => {});

    const { end, status } = await respond(() =>
      Promise.reject(new Error('boom')),
    );

    expect(status).toHaveBeenCalledWith(500);
    expect(end).toHaveBeenCalled();
    expect(error).toHaveBeenCalled();
  });
});
