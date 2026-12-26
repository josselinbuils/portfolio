import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type WSClient } from '@/apps/CodeEditor/api/WSClient';
import { type WSServer } from '@/apps/CodeEditor/api/WSServer';
import { MAX_SHARED_CODE_LENGTH } from '@/apps/CodeEditor/constants';
import { DiffType } from '@/apps/CodeEditor/utils/diffs';
import { fileSaver } from '@/apps/CodeEditor/utils/fileSaver';
import { type Action } from '@/platform/state/interfaces/Action';
import { computeHash } from '@/platform/utils/computeHash';

import * as clientActions from './clientActions';
import * as serverActions from './serverActions';
import SharedFileWsPlugin from './SharedFile.wsPlugin';

describe('SharedFileWsPlugin', () => {
  const { content, name: filename } = fileSaver.defaultFiles.find(
    ({ shared }) => shared,
  )!;
  const dispatch = vi.fn<(action: Action<any>) => void>();
  const savePersistentState = vi.fn<() => void>();
  let client: WSClient;
  let clients: WSClient[];
  let plugin: SharedFileWsPlugin;

  beforeEach(() => {
    client = createClient(0);
    clients = [client];
    plugin = new SharedFileWsPlugin({
      clients,
      savePersistentState,
    } as unknown as WSServer);
    plugin.onWSClientOpen(client);
    plugin.reduce(client, serverActions.subscribe.create({ f: filename }));
    dispatch.mockClear();
    savePersistentState.mockClear();
  });

  function createClient(id: number): WSClient {
    const state: Record<string, unknown> = {};

    return {
      dispatch,
      getState: (name: string) => state[name],
      id,
      setState: (name: string, value: unknown) => {
        state[name] = value;
      },
    } as unknown as WSClient;
  }

  function insert(text: string, f = filename) {
    plugin.reduce(
      client,
      serverActions.updateCode.create({
        d: [[DiffType.Addition, 0, text]],
        f,
        ns: [text.length, text.length],
        sh: computeHash(content),
      }),
    );
  }

  it('applies an update', () => {
    insert('a');

    expect(dispatch).toHaveBeenCalledWith(
      clientActions.applyCodeChange.create({
        d: [[DiffType.Addition, 0, 'a']],
        ns: [1, 1],
      }),
    );
    expect(savePersistentState).toHaveBeenCalled();
  });

  it('keeps the cursors of the others on their text', () => {
    const other = createClient(1);

    clients.push(other);
    plugin.onWSClientOpen(other);
    plugin.reduce(other, serverActions.subscribe.create({ f: filename }));
    plugin.reduce(
      other,
      serverActions.updateClientSelection.create({ f: filename, s: 10 }),
    );
    insert('ab');
    dispatch.mockClear();
    plugin.reduce(other, serverActions.subscribe.create({ f: filename }));

    expect(dispatch).toHaveBeenCalledWith(
      clientActions.applyForeignCursors.create({
        c: [{ clientID: 1, color: 'fuchsia', selection: [12, 12] }],
      }),
    );
  });

  it('refuses an update making the file too large', () => {
    insert('a'.repeat(MAX_SHARED_CODE_LENGTH));

    expect(dispatch).toHaveBeenCalledExactlyOnceWith(
      clientActions.applyState.create({ s: { code: content } }),
    );
    expect(savePersistentState).not.toHaveBeenCalled();
  });

  it.each(['unknown.ts', '__proto__', 'constructor'])(
    'ignores an update of %s',
    (name) => {
      insert('a', name);

      expect(dispatch).not.toHaveBeenCalled();
      expect(savePersistentState).not.toHaveBeenCalled();
    },
  );
});
