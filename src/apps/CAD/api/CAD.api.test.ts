import express from 'express';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import { type Server } from 'node:http';
import { type AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { Logger } from '@/platform/api/Logger';

import {
  type Project,
  type ProjectVersion,
  type Sample,
} from '../types/Project';
import { serialiseDocument } from '../utils/savedDocument';

const PASSWORD = 'correct horse battery';
const PICTURE = Buffer.from('RIFF\0\0\0\0WEBPVP8 ').toString('base64');

describe('CAD.api', () => {
  /** The password takes a while to be checked, so most of the tests share a session. */
  let cookie: string;
  let origin: string;
  let root: string;
  let server: Server;
  let setPassword: (password: string) => Promise<void>;

  beforeAll(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'cad-editor-'));
    vi.spyOn(process, 'cwd').mockReturnValue(root);

    const { default: registerAPI } = await import('./CAD.api');
    const router = express.Router();

    const { default: registerSessionAPI } =
      await import('@/platform/api/Session.api');
    const sessionRouter = express.Router();

    ({ setPassword } = await import('@/platform/api/auth/password'));
    await registerAPI(router);
    registerSessionAPI(sessionRouter);
    server = express()
      .use('/api/CAD', router)
      .use('/api/Session', sessionRouter)
      .listen(0);
    await once(server, 'listening');
    origin = `http://localhost:${(server.address() as AddressInfo).port}`;
  });

  beforeEach(() => {
    vi.spyOn(Logger, 'info').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  afterAll(async () => {
    server.closeAllConnections();
    server.close();
    await fs.rm(root, { recursive: true });
  });

  async function request(
    url: string,
    {
      api = 'CAD',
      body,
      cookie: sentCookie = '',
      headers = {},
      method = body === undefined ? 'GET' : 'POST',
    }: {
      api?: string;
      body?: unknown;
      cookie?: string;
      headers?: Record<string, string>;
      method?: string;
    } = {},
  ): Promise<Response> {
    return fetch(`${origin}/api/${api}${url}`, {
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: {
        'content-type': 'application/json',
        cookie: sentCookie,
        origin,
        ...headers,
      },
      method,
    });
  }

  async function read<Content>(
    url: string,
    options?: Parameters<typeof request>[1],
  ): Promise<Content> {
    const response = await request(url, options);
    expect(response.status).toBe(200);
    return (await response.json()) as Content;
  }

  /** Each test has its own address, as the tries of each one are counted. */
  async function trySignIn(
    password: string,
    client: string,
    isRemembered = true,
  ): Promise<Response> {
    return request('', {
      api: 'Session',
      body: { isRemembered, password },
      headers: { 'cf-connecting-ip': client },
    });
  }

  async function signIn(client: string): Promise<string> {
    const response = await trySignIn(PASSWORD, client);
    expect(response.status).toBe(200);
    return response.headers.get('set-cookie')!.split(';')[0];
  }

  function createContent(name = 'a') {
    return {
      document: serialiseDocument({ features: [], toggledIds: [name] }),
      picture: PICTURE,
    };
  }

  async function createProject(
    content: Record<string, unknown> = {},
  ): Promise<Project> {
    return read('/projects', {
      body: { ...createContent(), name: 'Box', ...content },
      cookie,
    });
  }

  describe('session', () => {
    beforeAll(async () => setPassword(PASSWORD));

    it('keeps the token out of reach', async () => {
      const response = await trySignIn(PASSWORD, 'cookie');
      const setCookie = response.headers.get('set-cookie')!;

      expect(setCookie).toContain('HttpOnly');
      expect(setCookie).toContain('Max-Age=2592000');
      expect(setCookie).toContain('Path=/;');
      expect(setCookie).toContain('SameSite=Strict');
      expect(setCookie).toContain('Secure');

      const token = setCookie.split(/[=;]/)[1];
      const files = await fs.readdir(path.join(root, 'data/CAD'));
      const contents = await Promise.all(
        files
          .filter((file) => file.endsWith('.json'))
          .map(async (file) =>
            fs.readFile(path.join(root, 'data/CAD', file), 'utf8'),
          ),
      );
      expect(contents).toHaveLength(2);
      expect(contents.join('')).not.toContain(token);
      expect(contents.join('')).not.toContain(PASSWORD);
    });

    it('only lasts as long as the browser unless told otherwise', async () => {
      const response = await trySignIn(PASSWORD, 'short', false);

      expect(response.headers.get('set-cookie')).not.toContain('Max-Age');
    });

    it('ends when signing out', async () => {
      const ownCookie = await signIn('out');
      const otherCookie = await signIn('out');

      expect(await read('', { api: 'Session', cookie: ownCookie })).toEqual({
        isSignedIn: true,
      });
      await read('', { api: 'Session', cookie: ownCookie, method: 'DELETE' });

      expect(await read('', { api: 'Session', cookie: ownCookie })).toEqual({
        isSignedIn: false,
      });
      expect((await request('/projects', { cookie: ownCookie })).status).toBe(
        401,
      );
      expect((await request('/projects', { cookie: otherCookie })).status).toBe(
        200,
      );
    });

    it('ends everywhere when asked, or with a new password', async () => {
      const cookies = [await signIn('all'), await signIn('all')];
      const getStatuses = async () =>
        Promise.all(
          cookies.map(
            async (sessionCookie) =>
              (await request('/projects', { cookie: sessionCookie })).status,
          ),
        );

      expect(await getStatuses()).toEqual([200, 200]);
      await read('?everywhere=true', {
        api: 'Session',
        cookie: cookies[0],
        method: 'DELETE',
      });
      expect(await getStatuses()).toEqual([401, 401]);

      cookies[0] = await signIn('all');
      cookies[1] = await signIn('all');
      await setPassword(PASSWORD);
      expect(await getStatuses()).toEqual([401, 401]);
    });

    it('does not let anyone else sign out the owner', async () => {
      const ownCookie = await signIn('owner');

      await request('?everywhere=true', { api: 'Session', method: 'DELETE' });

      expect(await read('', { api: 'Session', cookie: ownCookie })).toEqual({
        isSignedIn: true,
      });
    });

    it('ends after its time', async () => {
      const ownCookie = await signIn('time');
      vi.useFakeTimers({ now: Date.now(), toFake: ['Date'] });

      vi.advanceTimersByTime(29 * 24 * 60 * 60 * 1000);
      expect((await request('/projects', { cookie: ownCookie })).status).toBe(
        200,
      );

      vi.advanceTimersByTime(2 * 24 * 60 * 60 * 1000);
      expect((await request('/projects', { cookie: ownCookie })).status).toBe(
        401,
      );
    });

    describe('renewal', () => {
      const DAY_MS = 24 * 60 * 60 * 1000;
      const SESSIONS_FILE = 'data/CAD/sessions.json';

      /** What the site does each time it is loaded. */
      async function loadSite(ownCookie: string) {
        const response = await request('', {
          api: 'Session',
          cookie: ownCookie,
        });
        const [sentCookie, ...options] =
          response.headers.get('set-cookie')?.split('; ') ?? [];
        const maxAge = options.find((option) => option.startsWith('Max-Age='));

        return {
          ...((await response.json()) as { isSignedIn: boolean }),
          days: maxAge && Number(maxAge.slice(8)) / 24 / 60 / 60,
          sentCookie,
        };
      }

      async function isOpen(ownCookie: string): Promise<boolean> {
        return (await request('/projects', { cookie: ownCookie })).ok;
      }

      /** Stops the clock. */
      async function signInNow(isRemembered = true): Promise<string> {
        vi.useFakeTimers({ now: Date.now(), toFake: ['Date'] });
        const response = await trySignIn(PASSWORD, 'renewal', isRemembered);
        return response.headers.get('set-cookie')!.split(';')[0];
      }

      it('starts 30 days again once half of them are over, with the same token', async () => {
        const ownCookie = await signInNow();

        vi.advanceTimersByTime(14 * DAY_MS);
        expect((await loadSite(ownCookie)).days).toBe(16);

        vi.advanceTimersByTime(2 * DAY_MS);
        // Two tabs
        expect(
          await Promise.all([loadSite(ownCookie), loadSite(ownCookie)]),
        ).toEqual(
          Array(2).fill({ days: 30, isSignedIn: true, sentCookie: ownCookie }),
        );

        vi.advanceTimersByTime(29 * DAY_MS);
        expect(await isOpen(ownCookie)).toBe(true);
        vi.advanceTimersByTime(2 * DAY_MS);
        expect(await isOpen(ownCookie)).toBe(false);
      });

      it('only comes from loading the site', async () => {
        const ownCookie = await signInNow();

        vi.advanceTimersByTime(29 * DAY_MS);
        const response = await request('/projects', { cookie: ownCookie });
        expect(response.ok).toBe(true);
        expect(response.headers.has('set-cookie')).toBe(false);

        vi.advanceTimersByTime(2 * DAY_MS);
        expect(await loadSite(ownCookie)).toEqual({ isSignedIn: false });
      });

      it('stops 180 days after the login', async () => {
        const ownCookie = await signInNow();

        for (let day = 20; day < 180; day += 20) {
          vi.advanceTimersByTime(20 * DAY_MS);
          expect((await loadSite(ownCookie)).days).toBe(
            Math.min(30, 180 - day),
          );
        }
        vi.advanceTimersByTime(19 * DAY_MS);
        expect((await loadSite(ownCookie)).days).toBe(1);
        vi.advanceTimersByTime(2 * DAY_MS);
        expect(await isOpen(ownCookie)).toBe(false);
      });

      it('leaves one day to the sessions that are not remembered', async () => {
        const ownCookie = await signInNow(false);

        vi.advanceTimersByTime(0.9 * DAY_MS);
        expect(await loadSite(ownCookie)).toEqual({ isSignedIn: true });
        vi.advanceTimersByTime(0.2 * DAY_MS);
        expect(await isOpen(ownCookie)).toBe(false);
      });

      it('leaves their time to the sessions stored without any limit', async () => {
        const ownCookie = await signInNow();
        const sessionsPath = path.join(root, SESSIONS_FILE);
        const sessions = JSON.parse(
          await fs.readFile(sessionsPath, 'utf8'),
        ) as { expiresAt: number; hash: string }[];

        await fs.writeFile(
          sessionsPath,
          JSON.stringify(
            sessions.map(({ expiresAt, hash }) => ({ expiresAt, hash })),
          ),
        );
        vi.advanceTimersByTime(29 * DAY_MS);
        expect(await loadSite(ownCookie)).toEqual({ isSignedIn: true });
        vi.advanceTimersByTime(2 * DAY_MS);
        expect(await isOpen(ownCookie)).toBe(false);
      });

      it('does not bring back a session that was closed', async () => {
        const ownCookie = await signInNow();

        vi.advanceTimersByTime(20 * DAY_MS);
        await loadSite(ownCookie);
        await read('?everywhere=true', {
          api: 'Session',
          cookie: ownCookie,
          method: 'DELETE',
        });
        expect(await loadSite(ownCookie)).toEqual({ isSignedIn: false });
      });
    });

    it('slows down who looks for the password', async () => {
      const statuses: number[] = [];

      for (let i = 0; i < 6; i++) {
        statuses.push((await trySignIn('wrong password', 'guesser')).status);
      }
      expect(statuses).toEqual([401, 401, 401, 401, 401, 429]);

      const response = await trySignIn(PASSWORD, 'guesser');
      expect(response.status).toBe(429);
      expect(Number(response.headers.get('retry-after'))).toBeGreaterThan(800);
      // The others still can
      expect((await trySignIn(PASSWORD, 'someone else')).status).toBe(200);
    });

    it('cannot be opened before a password is chosen', async () => {
      const passwordPath = path.join(root, 'data/CAD/password.json');
      await fs.rename(passwordPath, `${passwordPath}.old`);

      expect((await trySignIn('', 'first')).status).toBe(503);
      await fs.rename(`${passwordPath}.old`, passwordPath);
    });

    it('refuses a body that is not a password, without logging it', async () => {
      const logInfo = vi.spyOn(Logger, 'info').mockImplementation(() => {});
      const response = await fetch(`${origin}/api/Session`, {
        body: '{"password": secret',
        headers: { 'content-type': 'application/json', origin },
        method: 'POST',
      });

      expect(response.status).toBe(400);
      expect(JSON.stringify(logInfo.mock.calls)).not.toContain('secret');
      expect((await request('', { api: 'Session', body: {} })).status).toBe(
        400,
      );
    });
  });

  describe('protection', () => {
    beforeAll(async () => {
      await setPassword(PASSWORD);
      cookie = await signIn('protection');
    });

    it('only lists the samples to the visitors', async () => {
      const project = await createProject();
      const url = `/projects/${project.id}`;
      const statuses = await Promise.all([
        request('/projects'),
        request('/projects', { cookie: '__Host-session=invented' }),
        request('/projects', { body: createContent() }),
        request(url, { body: { name: 'Mine' }, method: 'PATCH' }),
        request('/projects/order', { body: { ids: [] }, method: 'PUT' }),
        request(`${url}/versions`),
        request(`${url}/versions`, { body: createContent() }),
        request(`${url}/versions/1/document`),
        request(`${url}/versions/1/picture`),
      ]).then((responses) => responses.map(({ status }) => status));

      expect(statuses).toEqual(Array(9).fill(401));
      expect((await request(`/samples/${project.id}/document`)).status).toBe(
        404,
      );
      expect((await request(`/samples/${project.id}/picture`)).status).toBe(
        404,
      );
      expect(
        (await read<Sample[]>('/samples')).some(({ id }) => id === project.id),
      ).toBe(false);
    });

    it('refuses the changes asked by another site', async () => {
      const send = async (headers: Record<string, string>) =>
        (
          await request('/projects', {
            body: { ...createContent(), name: 'Box' },
            cookie,
            headers,
          })
        ).status;

      expect(await send({ origin: 'https://example.com' })).toBe(403);
      expect(await send({ origin: 'null' })).toBe(403);
      expect(await send({ 'sec-fetch-site': 'cross-site' })).toBe(403);
      expect(await send({ 'sec-fetch-site': 'same-site' })).toBe(403);
      expect(await send({ 'sec-fetch-site': 'same-origin' })).toBe(200);
    });

    it('does not follow the paths of the ids', async () => {
      for (const id of ['..%2F..', '..', 'a', '%00']) {
        const { status } = await request(`/projects/${id}/versions`, {
          cookie,
        });
        expect([400, 404]).toContain(status);
      }
      const { id } = await createProject();
      expect(
        (
          await request(`/projects/${id}/versions/..%2Fproject.json/document`, {
            cookie,
          })
        ).status,
      ).toBe(400);
    });

    it('keeps the private answers out of the caches', async () => {
      const { headers } = await request('/projects', { cookie });

      expect(headers.get('cache-control')).toBe('no-store');
      expect(headers.get('content-security-policy')).toContain('sandbox');
      expect(headers.get('x-content-type-options')).toBe('nosniff');
    });

    it.each([
      ['no name', { name: ' ' }],
      ['a name that is too long', { name: 'a'.repeat(81) }],
      ['an unknown content', { document: '{"features":[{"type":"loft"}]}' }],
      ['a content that is not JSON', { document: 'STEP' }],
      ['no document', { document: undefined }],
      [
        'a picture of another kind',
        { picture: Buffer.from('<svg onload="alert(1)"/>').toString('base64') },
      ],
    ])('refuses a project with %s', async (_, content) => {
      const response = await request('/projects', {
        body: { ...createContent(), name: 'Box', ...content },
        cookie: cookie,
      });

      expect(response.status).toBe(400);
    });
  });

  describe('projects', () => {
    beforeAll(async () => {
      await setPassword(PASSWORD);
      cookie = await signIn('projects');
    });

    it('starts with the samples', async () => {
      const samples = await read<Sample[]>('/samples');
      const names = samples.map(({ name }) => name);

      expect(names).toContain('Flange');
      expect(names).toContain('Screen case');

      const picture = await request(`/samples/${samples[0].id}/picture`);
      expect(picture.headers.get('content-type')).toBe('image/webp');
      expect(await read(`/samples/${samples[0].id}/document`)).toHaveProperty(
        'features',
      );
    });

    it('keeps each version', async () => {
      const { id, latestVersion } = await createProject();
      expect(latestVersion).toBe(1);

      const project = await read<Project>(`/projects/${id}/versions`, {
        body: { ...createContent('b'), baseVersion: 1 },
        cookie,
      });
      expect(project.latestVersion).toBe(2);

      const versions = await read<ProjectVersion[]>(
        `/projects/${id}/versions`,
        { cookie },
      );
      expect(versions.map(({ number }) => number)).toEqual([2, 1]);

      for (const [version, name] of [
        [1, 'a'],
        [2, 'b'],
      ]) {
        expect(
          await read(`/projects/${id}/versions/${version}/document`, {
            cookie,
          }),
        ).toMatchObject({ toggledIds: [name] });
      }
      const picture = await request(`/projects/${id}/versions/2/picture`, {
        cookie,
      });
      expect(Buffer.from(await picture.arrayBuffer())).toEqual(
        Buffer.from(PICTURE, 'base64'),
      );
    });

    it('does not replace what was saved from another computer', async () => {
      const { id } = await createProject();
      const save = async (name: string) =>
        request(`/projects/${id}/versions`, {
          body: { ...createContent(name), baseVersion: 1 },
          cookie,
        });
      const statuses = (await Promise.all([save('b'), save('c')])).map(
        ({ status }) => status,
      );

      expect(statuses).toContain(200);
      expect(statuses).toContain(409);
    });

    it('shows the visitors the version chosen by the owner', async () => {
      const { id } = await createProject({ isSample: true });
      const getVisitorsVersion = async () =>
        (await read<Sample[]>('/samples')).find((sample) => sample.id === id)
          ?.version;
      const change = async (body: unknown) =>
        request(`/projects/${id}`, { body, cookie, method: 'PATCH' });

      await read(`/projects/${id}/versions`, {
        body: { ...createContent('b'), baseVersion: 1 },
        cookie,
      });
      expect(await getVisitorsVersion()).toBe(1);
      expect(await read(`/samples/${id}/document`)).toMatchObject({
        toggledIds: ['a'],
      });

      expect((await change({ sampleVersion: 3 })).status).toBe(404);
      expect((await change({ sampleVersion: 2 })).status).toBe(200);
      expect(await getVisitorsVersion()).toBe(2);

      expect((await change({ sampleVersion: null })).status).toBe(200);
      expect(await getVisitorsVersion()).toBeUndefined();
      expect((await request(`/samples/${id}/document`)).status).toBe(404);
    });

    it('keeps the order chosen by the owner, for the samples too', async () => {
      const [a, b, c] = [
        await createProject({ isSample: true }),
        await createProject({ isSample: true }),
        await createProject({ isSample: true }),
      ].map(({ id }) => id);
      const order = async (ids: unknown) =>
        request('/projects/order', { body: { ids }, cookie, method: 'PUT' });
      const getIds = async (url: string) =>
        (await read<{ id: string }[]>(url, { cookie })).map(({ id }) => id);

      expect((await getIds('/projects')).slice(-3)).toEqual([a, b, c]);

      const response = await order([c, a, c, 'unknown', b]);
      const projects = (await response.json()) as Project[];
      expect(projects.slice(0, 3).map(({ id }) => id)).toEqual([c, a, b]);
      expect((await getIds('/projects')).slice(0, 3)).toEqual([c, a, b]);
      expect((await getIds('/samples')).slice(0, 3)).toEqual([c, a, b]);

      // A new sample does not take the place of the first one
      const { id: newId } = await createProject({ isSample: true });
      expect((await getIds('/samples')).at(-1)).toBe(newId);

      // Neither does a project that becomes one
      const change = async (sampleVersion: null | number) =>
        request(`/projects/${c}`, {
          body: { sampleVersion },
          cookie,
          method: 'PATCH',
        });
      await change(null);
      expect((await getIds('/samples'))[0]).toBe(a);
      expect((await getIds('/projects'))[0]).toBe(c);
      await change(1);
      expect((await getIds('/samples'))[0]).toBe(a);
      expect((await getIds('/projects')).at(-1)).toBe(c);
      // An update of the sample does not move it
      await change(1);
      await order([c, a, b]);
      await change(1);

      expect((await order('a')).status).toBe(400);
      expect((await order([1])).status).toBe(400);
      expect((await getIds('/samples'))[0]).toBe(c);
    });

    it('takes a project out of the trash, or deletes it after a while', async () => {
      const { id } = await createProject({ isSample: true });
      const change = async (isTrashed: boolean) =>
        read<Project>(`/projects/${id}`, {
          body: { isTrashed },
          cookie,
          method: 'PATCH',
        });
      const isListed = async () =>
        (await read<Project[]>('/projects', { cookie })).some(
          (project) => project.id === id,
        );

      expect((await change(true)).trashedAt).toBeDefined();
      expect((await request(`/samples/${id}/document`)).status).toBe(404);
      expect(
        (
          await request(`/projects/${id}/versions`, {
            body: { ...createContent(), baseVersion: 1 },
            cookie,
          })
        ).status,
      ).toBe(404);

      expect((await change(false)).trashedAt).toBeUndefined();
      expect((await request(`/samples/${id}/document`)).status).toBe(200);

      const { trashedAt } = await change(true);
      const projectPath = path.join(
        root,
        'data/CAD/projects',
        id,
        'project.json',
      );
      const json = await fs.readFile(projectPath, 'utf8');
      const waitInTrash = async (days: number) =>
        fs.writeFile(
          projectPath,
          json.replace(
            trashedAt!,
            new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString(),
          ),
        );

      await waitInTrash(29);
      expect(await isListed()).toBe(true);

      await waitInTrash(31);
      expect(await isListed()).toBe(false);
      await expect(fs.access(projectPath)).rejects.toThrow('ENOENT');
    });

    it('keeps the bodies of the last version, and of the one of the visitors', async () => {
      const { id } = await createProject({ isSample: true });
      const model = new Uint8Array(gzipSync('bodies'));
      const getPath = (version: number) =>
        `/projects/${id}/versions/${version}/model`;
      const send = async (version: number, body = model, sentCookie = cookie) =>
        fetch(`${origin}/api/CAD${getPath(version)}`, {
          body,
          headers: {
            'content-type': 'application/octet-stream',
            cookie: sentCookie,
            origin,
          },
          method: 'PUT',
        });
      const getStatuses = async () =>
        Promise.all(
          [1, 2, 3].map(
            async (version) =>
              (await request(getPath(version), { cookie })).status,
          ),
        );

      expect((await request(`/samples/${id}/model`)).status).toBe(404);
      expect((await send(1, model, '')).status).toBe(401);
      expect((await send(1, new Uint8Array([1, 2]))).status).toBe(400);
      expect((await send(2)).status).toBe(404);
      expect((await send(1)).status).toBe(200);
      expect(await (await request(`/samples/${id}/model`)).text()).toBe(
        'bodies',
      );

      for (const baseVersion of [1, 2]) {
        await read(`/projects/${id}/versions`, {
          body: { ...createContent(), baseVersion },
          cookie,
        });
        expect((await send(baseVersion + 1)).status).toBe(200);
      }
      expect(await getStatuses()).toEqual([200, 404, 200]);
      expect((await request(getPath(3))).status).toBe(401);
    });

    it('only keeps the last versions, and the one of the visitors', async () => {
      const { id } = await createProject({ isSample: true });

      for (let baseVersion = 1; baseVersion < 53; baseVersion++) {
        await read(`/projects/${id}/versions`, {
          body: { ...createContent(), baseVersion },
          cookie,
        });
      }
      const versions = await read<ProjectVersion[]>(
        `/projects/${id}/versions`,
        { cookie },
      );
      const numbers = versions.map(({ number }) => number);

      expect(numbers).toHaveLength(51);
      expect(numbers.at(-1)).toBe(1);
      expect(numbers.at(-2)).toBe(4);

      const files = await fs.readdir(path.join(root, 'data/CAD/projects', id));
      expect(files).toHaveLength(2 * 51 + 1);
    });
  });
});
