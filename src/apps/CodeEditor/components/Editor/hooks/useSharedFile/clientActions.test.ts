import { describe, expect, it } from 'vitest';

import { MAX_SHARED_CODE_LENGTH } from '@/apps/CodeEditor/constants';
import { type ClientState } from '@/apps/CodeEditor/interfaces/ClientState';
import { DiffType } from '@/apps/CodeEditor/utils/diffs';
import { type Action } from '@/platform/state/interfaces/Action';
import { createReducer } from '@/platform/state/utils/createReducer';

import * as actions from './clientActions';

describe('clientActions', () => {
  const reducer = createReducer(Object.values(actions));
  // A letter typed at the end is not accepted by the server yet
  const state = [
    actions.applyState.create({ s: { code: 'code' } }),
    actions.applyForeignCursors.create({
      c: [{ clientID: 1, color: 'red', selection: [4, 4] }],
    }),
    actions.applySelection.create({ s: [4, 4] }),
    actions.applyEdit.create({ code: 'codeA', selection: [5, 5] }),
    actions.markAsSent.create(),
  ].reduce<ClientState>(reducer, {
    code: '',
    cursorColor: '',
    cursors: [],
    id: 0,
    isConnected: false,
    selection: [0, 0],
    sentCode: undefined,
    serverCode: '',
  });

  function reduce(...newActions: Action<any>[]): ClientState {
    return newActions.reduce<ClientState>(reducer, state);
  }

  it('keeps what is typed after the update sent', () => {
    expect(
      reduce(
        actions.applyEdit.create({ code: 'codeAB', selection: [6, 6] }),
        actions.applyCodeChange.create({
          d: [[DiffType.Addition, 4, 'A']],
          ns: [5, 5],
        }),
      ),
    ).toMatchObject({
      code: 'codeAB',
      selection: [6, 6],
      sentCode: undefined,
      serverCode: 'codeA',
    });
  });

  it('keeps what is typed while others change the code', () => {
    expect(
      reduce(
        actions.applyCodeChange.create({ d: [[DiffType.Addition, 0, '12']] }),
        actions.applyForeignSelection.create({ cid: 1, s: 2 }),
        // The update has been refused, as made on another code
        actions.applyState.create({ s: { code: '12code' } }),
      ),
    ).toMatchObject({
      code: '12codeA',
      cursors: [{ selection: [2, 2] }],
      selection: [7, 7],
      sentCode: undefined,
      serverCode: '12code',
    });
  });

  it.each(['code', 'codeA'])(
    'keeps what is typed when the connection is lost, the server having %s',
    (code) => {
      expect(
        reduce(
          actions.disconnect.create(),
          actions.applyState.create({ s: { code } }),
        ),
      ).toMatchObject({
        code: 'codeA',
        cursors: [],
        isConnected: true,
        selection: [5, 5],
        serverCode: code,
      });
    },
  );

  it('applies its undo', () => {
    expect(
      reduce(
        actions.applyCodeChange.create({
          d: [[DiffType.Addition, 4, 'A']],
          ns: [5, 5],
        }),
        actions.applyCodeChange.create({
          d: [[DiffType.Deletion, 4, 'A']],
          ns: [4, 4],
        }),
      ),
    ).toMatchObject({ code: 'code', selection: [4, 4] });
  });

  it('gives up what makes the file too large', () => {
    const code = 'a'.repeat(MAX_SHARED_CODE_LENGTH);

    expect(reduce(actions.applyState.create({ s: { code } }))).toMatchObject({
      code,
      serverCode: code,
    });
  });
});
