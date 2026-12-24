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
  let plugin: SharedFileWsPlugin;

  beforeEach(() => {
    const state: Record<string, unknown> = {};

    client = {
      dispatch,
      getState: (name: string) => state[name],
      id: 0,
      setState: (name: string, value: unknown) => {
        state[name] = value;
      },
    } as unknown as WSClient;

    plugin = new SharedFileWsPlugin({
      clients: [client],
      savePersistentState,
    } as unknown as WSServer);
    plugin.onWSClientOpen(client);
    plugin.reduce(client, serverActions.subscribe.create({ f: filename }));
    dispatch.mockClear();
    savePersistentState.mockClear();
  });

  function insert(text: string, f = filename) {
    plugin.reduce(
      client,
      serverActions.updateCode.create({
        cs: [0, 0],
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
