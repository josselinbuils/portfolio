import { MAX_SHARED_CODE_LENGTH } from '@/apps/CodeEditor/constants';
import { type ClientCursor } from '@/apps/CodeEditor/interfaces/ClientCursor';
import { type ClientState } from '@/apps/CodeEditor/interfaces/ClientState';
import { type EditableState } from '@/apps/CodeEditor/interfaces/EditableState';
import { type Selection } from '@/apps/CodeEditor/interfaces/Selection';
import { createSelection } from '@/apps/CodeEditor/utils/createSelection';
import {
  applyDiff,
  type Diff,
  getDiffs,
  moveSelection,
  rebaseDiffs,
} from '@/apps/CodeEditor/utils/diffs';
import { createActionManager } from '@/platform/state/utils/createActionManager';

export const applyState = createActionManager<
  ClientState,
  {
    s: Partial<ClientState> & { code: string }; // state
  }
>('SHARED_FILE:APPLY_STATE', (state, action) => {
  const { code, ...newState } = action[1].s;
  // The connection may have been lost before the answer to the last update
  const serverCode = code === state.sentCode ? code : state.serverCode;

  return {
    ...applyServerDiffs({ ...state, serverCode }, getDiffs(serverCode, code)),
    ...newState,
    isConnected: true,
    sentCode: undefined,
  };
});

export const applyCodeChange = createActionManager<
  ClientState,
  {
    d: Diff[]; // diffs
    ns?: Selection; // newSelection, when the change comes from this client
  }
>('SHARED_FILE:APPLY_CODE_CHANGE', (state, action) => {
  const { d: diffs, ns: newSelection } = action[1];

  if (newSelection === undefined) {
    return applyServerDiffs(state, diffs);
  }
  const serverCode = diffs.reduce(applyDiff, state.serverCode);

  if (serverCode === state.sentCode) {
    return { ...state, sentCode: undefined, serverCode };
  }
  // Undone or redone by this client
  const newState = applyServerDiffs(state, diffs);

  return {
    ...newState,
    selection: moveSelection(newSelection, getOwnDiffs(newState)),
  };
});

export const applyEdit = createActionManager<ClientState, EditableState>(
  'SHARED_FILE:APPLY_EDIT',
  (state, action) => {
    const { code, selection } = action[1];
    const diffs = getDiffs(state.code, code, selection[0]);

    return {
      ...state,
      code,
      cursors: moveCursors(state.cursors, diffs),
      selection,
    };
  },
);

export const applyForeignCursors = createActionManager<
  ClientState,
  {
    c: ClientCursor[]; // cursors
  }
>('SHARED_FILE:APPLY_FOREIGN_CURSORS', (state, action) => ({
  ...state,
  cursors: moveCursors(action[1].c, getOwnDiffs(state)),
}));

export const applyForeignSelection = createActionManager<
  ClientState,
  {
    cid: number; // clientID
    s: number | Selection; // selection
  }
>('SHARED_FILE:APPLY_FOREIGN_SELECTION', (state, action) => {
  const { cid: clientID, s } = action[1];
  const selection = moveSelection(createSelection(s), getOwnDiffs(state));

  return {
    ...state,
    cursors: state.cursors.map((cursor) =>
      cursor.clientID === clientID ? { ...cursor, selection } : cursor,
    ),
  };
});

export const applySelection = createActionManager<
  ClientState,
  {
    s: Selection; // selection
  }
>('SHARED_FILE:APPLY_SELECTION', (state, action) => ({
  ...state,
  selection: action[1].s,
}));

export const disconnect = createActionManager<ClientState>(
  'SHARED_FILE:DISCONNECT',
  (state) => ({ ...state, cursors: [], isConnected: false }),
);

export const markAsSent = createActionManager<ClientState>(
  'SHARED_FILE:MARK_AS_SENT',
  (state) => ({ ...state, sentCode: state.code }),
);

/** The changes that the server has not accepted yet are kept over its ones. */
function applyServerDiffs(state: ClientState, diffs: Diff[]): ClientState {
  const serverCode = diffs.reduce(applyDiff, state.serverCode);
  const ownDiffs = rebaseDiffs(getOwnDiffs(state), diffs);
  const mergedCode = ownDiffs.reduce(applyDiff, serverCode);
  const code =
    mergedCode.length > MAX_SHARED_CODE_LENGTH ? serverCode : mergedCode;
  const displayedDiffs =
    state.code === state.serverCode ? diffs : getDiffs(state.code, code);

  return {
    ...state,
    code,
    cursors: moveCursors(state.cursors, displayedDiffs),
    selection: moveSelection(state.selection, displayedDiffs),
    serverCode,
  };
}

function getOwnDiffs({ code, selection, serverCode }: ClientState): Diff[] {
  return getDiffs(serverCode, code, selection[0]);
}

function moveCursors(cursors: ClientCursor[], diffs: Diff[]): ClientCursor[] {
  return cursors.map((cursor) => ({
    ...cursor,
    selection: moveSelection(cursor.selection, diffs),
  }));
}
