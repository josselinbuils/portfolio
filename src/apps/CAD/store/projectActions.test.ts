import { beforeEach, describe, expect, it, vi } from 'vitest';

import { commit } from '@/apps/shared/utils/history';
import {
  signIn as signInToSite,
  signOut,
  useSessionStore,
} from '@/platform/services/session';

import { type Feature } from '../types/Feature';
import { type Model } from '../types/Model';
import { type Project } from '../types/Project';
import { serialiseDocument } from '../utils/savedDocument';
import { openDocument, undoLast } from './actions';
import {
  changeProject,
  createCurrentProject,
  getCurrentProject,
  isCurrentProjectSaved,
  leaveDocument,
  moveProject,
  openProject,
  refreshProjects,
  saveAnyway,
  saveProject,
  signIn,
} from './projectActions';
import { useCADStore } from './useCADStore';
import { useProjectStore } from './useProjectStore';

const storage = vi.hoisted(() => {
  const items = new Map<string, string>();

  // Read as soon as the modules are loaded
  Object.assign(globalThis, {
    localStorage: {
      getItem: (key: string) => items.get(key) ?? null,
      removeItem: (key: string) => items.delete(key),
      setItem: (key: string, value: string) => items.set(key, value),
    },
    window: new EventTarget(),
  });
  return items;
});

const download = vi.hoisted(() => vi.fn<(name: string) => void>());
const rebuild = vi.hoisted(() =>
  vi.fn<() => Promise<Partial<Model>>>(() => Promise.resolve({ bodies: [] })),
);

vi.mock('@/platform/utils/download', () => ({ download }));
vi.mock('../kernel/kernelClient', () => ({
  kernelClient: { rebuild },
  stopKernel: () => {},
}));

/** Does what the server does, for a single project. */
function startServer() {
  const versions: string[] = [];
  const server = {
    isOffline: false,
    isSignedIn: true,
    /** Makes the page believe that the server is out of reach once it has answered. */
    losesAnswer: false,
    /** Bodies by version. */
    models: {} as Record<string, Blob>,
    versions,
  };
  const getProject = (): Project => ({
    id: 'project',
    latestVersion: versions.length,
    name: 'Box',
    savedAt: '2026-12-27T12:00:00.000Z',
  });
  const answer = (status: number, body: unknown) =>
    new Response(typeof body === 'string' ? body : JSON.stringify(body), {
      status,
    });

  function handle(path: string, { body, method }: RequestInit): Response {
    const modelVersion = /versions\/(\d+)\/model/.exec(path)?.[1];

    if (modelVersion !== undefined) {
      if (method === 'PUT') {
        server.models[modelVersion] = body as Blob;
        return answer(200, {});
      }
      const model = server.models[modelVersion] as Blob | undefined;

      return model
        ? new Response(
            model.stream().pipeThrough(new DecompressionStream('gzip')),
          )
        : answer(404, { error: 'Not found' });
    }
    const content = JSON.parse((body ?? '{}') as string) as {
      baseVersion: number;
      document: string;
    };
    const version = /versions\/(\d+)\/document/.exec(path)?.[1];

    if (path === '/api/Session') {
      server.isSignedIn = method !== 'DELETE';
      return answer(200, { isSignedIn: server.isSignedIn });
    }
    if (!server.isSignedIn) {
      return answer(401, { error: 'Not signed in' });
    }
    if (version !== undefined) {
      return answer(200, versions[Number(version) - 1]);
    }
    if (method === 'POST') {
      if (path !== '/projects' && content.baseVersion !== versions.length) {
        return answer(409, { error: 'This project has changed' });
      }
      versions.push(content.document);
      return answer(200, getProject());
    }
    return answer(200, versions.length > 0 ? [getProject()] : []);
  }

  vi.stubGlobal('fetch', async (url: string, options: RequestInit) => {
    if (server.isOffline) {
      throw new TypeError('Failed to fetch');
    }
    const response = handle(url.replace('/api/CAD', ''), options);

    if (server.losesAnswer && options.method === 'POST') {
      server.losesAnswer = false;
      throw new TypeError('Failed to fetch');
    }
    return Promise.resolve(response);
  });
  return server;
}

function toggle(id: string): void {
  useCADStore.setState({ toggledIds: [id] });
}

describe('projectActions', () => {
  beforeEach(() => {
    storage.clear();
    useSessionStore.setState({ isSignedIn: false });
    openDocument([]);
    useProjectStore.setState({
      dialog: undefined,
      isSignedIn: false,
      openedVersions: {},
      projects: [],
      saving: undefined,
    });
  });

  async function startProject() {
    const server = startServer();
    await signIn('password', true);
    await createCurrentProject('Box', false);
    return server;
  }

  it('downloads the project of the visitors, without asking the server', async () => {
    const fetch = vi.fn<() => void>();
    vi.stubGlobal('fetch', fetch);
    await saveProject();

    expect(download).toHaveBeenCalledWith('Project.cad', expect.any(Blob));
    expect(fetch).not.toHaveBeenCalled();
  });

  it('asks for a name the first time, then adds a version for each change', async () => {
    const { versions } = startServer();
    await signIn('password', true);
    await saveProject();

    expect(useProjectStore.getState().dialog).toEqual({ kind: 'create' });

    await createCurrentProject('Box', false);

    expect(useProjectStore.getState().dialog).toBeUndefined();
    expect(getCurrentProject()?.name).toBe('Box');
    expect(isCurrentProjectSaved('project')).toBe(true);

    await saveProject();
    expect(versions).toHaveLength(1);

    toggle('a');
    expect(isCurrentProjectSaved('project')).toBe(false);

    await saveProject();
    expect(versions).toHaveLength(2);
    expect(isCurrentProjectSaved('project')).toBe(true);
  });

  it('keeps the project of a document until another one is opened', async () => {
    await startProject();
    useCADStore.setState({ history: { future: [], past: [[]], present: [] } });
    undoLast();
    expect(getCurrentProject()?.id).toBe('project');

    openDocument([]);
    expect(getCurrentProject()).toBeUndefined();
  });

  it('asks for the password again when the session is over, then saves', async () => {
    const server = await startProject();
    server.isSignedIn = false;
    toggle('a');
    await saveProject();

    expect(server.versions).toHaveLength(1);
    expect(useProjectStore.getState()).toMatchObject({
      dialog: { kind: 'signIn' },
      isSignedIn: false,
    });

    await signIn('password', true);

    expect(server.versions).toHaveLength(2);
    expect(isCurrentProjectSaved('project')).toBe(true);
  });

  it('sends the last version once the connection is back', async () => {
    const server = await startProject();
    server.isOffline = true;
    toggle('a');
    await saveProject();
    expect(useProjectStore.getState().saving).toBe('offline');

    toggle('b');
    await saveProject();
    server.isOffline = false;
    window.dispatchEvent(new Event('online'));
    await vi.waitUntil(() => useProjectStore.getState().saving === undefined);

    expect(server.versions).toEqual([
      serialiseDocument({ features: [], toggledIds: [] }),
      serialiseDocument({ features: [], toggledIds: ['b'] }),
    ]);
  });

  it('does not take its own version for the one of another computer', async () => {
    const server = await startProject();
    server.losesAnswer = true;
    toggle('a');
    await saveProject();
    await saveProject();
    await vi.waitUntil(() => isCurrentProjectSaved('project'));

    expect(server.versions).toHaveLength(2);
    expect(useProjectStore.getState().dialog).toBeUndefined();
  });

  it('never replaces the version of another computer without asking', async () => {
    const server = await startProject();
    const otherDocument = serialiseDocument({
      features: [],
      toggledIds: ['other'],
    });
    server.versions.push(otherDocument);
    toggle('a');
    await saveProject();
    await vi.waitUntil(() => useProjectStore.getState().dialog);

    const { dialog, projects } = useProjectStore.getState();

    if (dialog?.kind !== 'conflict') {
      throw new Error('The other version was not seen');
    }
    expect(server.versions).toHaveLength(2);

    await saveAnyway(projects[0], dialog.version);
    expect(server.versions).toHaveLength(3);

    // An older version becomes the last one when it is saved, even without any change
    await openProject(getCurrentProject()!, 2);
    expect(useCADStore.getState().toggledIds).toEqual(['other']);

    await saveProject();
    expect(server.versions).toHaveLength(4);
    expect(server.versions[3]).toBe(otherDocument);
  });

  describe('bodies', () => {
    const feature: Feature = {
      data: '',
      format: 'step',
      id: 'file',
      name: 'File',
      type: 'import',
    };
    const model: Model = {
      bodies: [
        {
          edges: [],
          faces: [],
          id: 'file',
          lines: new Float32Array(),
          normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]),
          triangles: new Uint32Array([0, 1, 2]),
          vertices: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
        },
      ],
      errors: {},
      importedLabels: {},
      movedSketches: {},
      sketchPlanes: {},
    };
    const getBodyIds = () =>
      useCADStore.getState().model?.bodies.map(({ id }) => id);

    it('are sent once they are built, and shown before that the next time', async () => {
      const server = await startProject();
      const builds: PromiseWithResolvers<Model>[] = [];
      rebuild.mockImplementation(async () => {
        builds.push(Promise.withResolvers<Model>());
        return builds.at(-1)!.promise;
      });
      useCADStore.setState(({ history }) => ({
        history: commit(history, [feature]),
      }));
      await saveProject();
      expect(server.models).toEqual({});

      builds[0].resolve(model);
      await vi.waitUntil(() => '2' in server.models);

      openDocument([]);
      await openProject(useProjectStore.getState().projects[0]);
      await vi.waitUntil(() => getBodyIds()?.length);
      expect(getBodyIds()).toEqual(['file']);
      expect(useCADStore.getState().isBusy).toBe(true);

      // What was being built for the previous document is not shown in this one
      openDocument([]);
      builds.at(-1)!.resolve(model);
      await vi.waitUntil(() => builds.length === 3);
      expect(getBodyIds()).toEqual([]);

      rebuild.mockReset();
      rebuild.mockResolvedValue({ bodies: [] });
      builds.at(-1)!.resolve({ ...model, bodies: [] });
      await vi.waitUntil(() => !useCADStore.getState().isBusy);
      expect(Object.keys(server.models)).toEqual(['2']);
    });

    it('are sent for the versions that are still without them, and shown when the app starts with them', async () => {
      const server = await startProject();
      server.versions.push(
        serialiseDocument({ features: [feature], toggledIds: [] }),
      );
      await refreshProjects();
      rebuild.mockResolvedValue(model);
      await openProject(useProjectStore.getState().projects[0]);
      await vi.waitUntil(() => '2' in server.models);

      expect(Object.keys(server.models)).toEqual(['2']);

      // The page is loaded again
      vi.resetModules();
      rebuild.mockReturnValue(new Promise(() => {}));
      const actions = await import('./actions');
      await import('./projectActions');
      const store = (await import('./useCADStore')).useCADStore;
      void actions.rebuild();
      await vi.waitUntil(() => store.getState().model);

      expect(store.getState().isBusy).toBe(true);
      expect(store.getState().model!.bodies.map(({ id }) => id)).toEqual([
        'file',
      ]);
      rebuild.mockResolvedValue({ bodies: [] });
    });
  });

  describe('leaving a document', () => {
    const sketch: Feature = {
      id: 'sketch',
      name: 'Sketch 1',
      offset: 0,
      plane: 'XY',
      shapes: [],
      type: 'sketch',
    };
    const change = () =>
      useCADStore.setState(({ history }) => ({
        history: commit(history, [...history.present, sketch]),
      }));
    const getKind = () => useProjectStore.getState().dialog?.kind;

    it('only asks when something would be lost', () => {
      const next = vi.fn<() => void>();
      leaveDocument(next);
      expect(next).toHaveBeenCalledTimes(1);

      change();
      leaveDocument(next);
      expect(next).toHaveBeenCalledTimes(1);
      expect(useProjectStore.getState().dialog).toEqual({
        kind: 'leave',
        next,
      });
      expect(storage.get('cad-editor-project')).toBe('{"isSaved":false}');

      undoLast();
      leaveDocument(next);
      expect(next).toHaveBeenCalledTimes(2);
    });

    it('goes on once the visitors have the file', async () => {
      const next = vi.fn<() => void>();
      change();
      await saveProject(next);
      expect(next).toHaveBeenCalledTimes(1);

      leaveDocument(next);
      expect(next).toHaveBeenCalledTimes(2);
    });

    it('goes on once the project has a name, or is saved again', async () => {
      startServer();
      await signIn('password', true);
      const next = vi.fn<() => void>();
      change();
      await saveProject(next);
      expect(getKind()).toBe('create');
      expect(next).not.toHaveBeenCalled();

      await createCurrentProject('Box', false);
      expect(next).toHaveBeenCalledTimes(1);

      toggle('a');
      leaveDocument(next);
      expect(getKind()).toBe('leave');
      expect(next).toHaveBeenCalledTimes(1);

      await saveProject(next);
      expect(next).toHaveBeenCalledTimes(2);
    });

    it('stays when another computer has changed the project', async () => {
      const { versions } = await startProject();
      versions.push(serialiseDocument({ features: [], toggledIds: ['b'] }));
      toggle('a');
      const next = vi.fn<() => void>();
      await saveProject(next);
      await vi.waitUntil(() => getKind() === 'conflict');

      expect(next).not.toHaveBeenCalled();
    });
  });

  it('shows the new order at once, and the previous one when the server refuses it', async () => {
    const projects = ['a', 'b', 'c'].map((id): Project => ({
      id,
      latestVersion: 1,
      name: id,
      savedAt: '2026-12-27T12:00:00.000Z',
    }));
    const getIds = () =>
      useProjectStore.getState().projects.map(({ id }) => id);
    const sentIds: string[][] = [];

    useProjectStore.setState({ projects });
    vi.stubGlobal('fetch', async (_: string, { body }: RequestInit) => {
      const { ids } = JSON.parse(body as string) as { ids: string[] };
      sentIds.push(ids);

      if (sentIds.length === 3) {
        throw new TypeError('Failed to fetch');
      }
      return Promise.resolve(
        Response.json(
          ids.map((id) => projects.find((other) => other.id === id)),
        ),
      );
    });

    const move = moveProject('c', 'a');
    expect(getIds()).toEqual(['c', 'a', 'b']);
    await move;
    expect(getIds()).toEqual(['c', 'a', 'b']);

    await moveProject('a', undefined);
    expect(getIds()).toEqual(['c', 'b', 'a']);

    const failedMove = moveProject('c', 'a');
    expect(getIds()).toEqual(['b', 'c', 'a']);
    await expect(failedMove).rejects.toThrow('Failed to fetch');
    expect(getIds()).toEqual(['c', 'b', 'a']);
    expect(sentIds).toEqual([
      ['c', 'a', 'b'],
      ['c', 'b', 'a'],
      ['b', 'c', 'a'],
    ]);
  });

  it('puts a new sample after the others, and keeps the place of an updated one', async () => {
    const [a, b, c] = ['a', 'b', 'c'].map((id): Project => ({
      id,
      latestVersion: 2,
      name: id,
      sampleVersion: id === 'a' ? undefined : 1,
      savedAt: '2026-12-27T12:00:00.000Z',
    }));
    const getVersions = () =>
      useProjectStore
        .getState()
        .projects.map(({ id, sampleVersion }) => [id, sampleVersion]);

    useProjectStore.setState({ projects: [a, b, c] });
    vi.stubGlobal('fetch', async (url: string, { body }: RequestInit) =>
      Promise.resolve(
        Response.json({
          ...(url.endsWith('/a') ? a : b),
          ...(JSON.parse(body as string) as Partial<Project>),
        }),
      ),
    );

    await changeProject('a', { sampleVersion: 2 });
    await changeProject('b', { sampleVersion: 2 });
    expect(getVersions()).toEqual([
      ['b', 2],
      ['c', 1],
      ['a', 2],
    ]);
  });

  it('forgets the projects when signing out, but not the document', async () => {
    await startProject();
    toggle('a');
    await signOut();

    expect(useProjectStore.getState()).toMatchObject({
      isSignedIn: false,
      projects: [],
    });
    expect(useCADStore.getState().toggledIds).toEqual(['a']);
    expect(storage.has('cad-editor-signed-in')).toBe(false);
  });

  it('finds the projects when the owner signs in from elsewhere', async () => {
    const { versions } = startServer();
    versions.push('');
    await signInToSite('password', true);
    await vi.waitUntil(() => useProjectStore.getState().isSignedIn);

    expect(useProjectStore.getState().projects).toHaveLength(1);
  });
});
