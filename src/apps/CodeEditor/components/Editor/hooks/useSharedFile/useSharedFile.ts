import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useReducer,
} from 'preact/hooks';

import { SHARED_FILENAME } from '@/apps/CodeEditor/constants';
import { type ClientState } from '@/apps/CodeEditor/interfaces/ClientState';
import { type EditableState } from '@/apps/CodeEditor/interfaces/EditableState';
import { type Selection } from '@/apps/CodeEditor/interfaces/Selection';
import { createSelection } from '@/apps/CodeEditor/utils/createSelection';
import { getDiffs } from '@/apps/CodeEditor/utils/diffs';
import { minifySelection } from '@/apps/CodeEditor/utils/minifySelection';
import { useDynamicRef } from '@/platform/hooks/useDynamicRef';
import { useKeyMap } from '@/platform/hooks/useKeyMap';
import { createReducer } from '@/platform/state/utils/createReducer';
import { computeHash } from '@/platform/utils/computeHash';

import { dispatchToServer, registerClient } from '../../utils/shareState';
import * as actions from './clientActions';
import * as serverActions from './serverActions';

const initialState: ClientState = {
  code: '',
  cursorColor: 'transparent',
  cursors: [],
  id: -1,
  isConnected: false,
  selection: createSelection(0),
  sentCode: undefined,
  serverCode: '',
};

const reducer = createReducer(Object.values(actions));

/** Follows the shared file, even when it is not the active one. */
export function useSharedFile({ active }: { active: boolean }): {
  clientState: ClientState;
  updateClientState: (newState: EditableState) => void;
  updateSelection: (selection: Selection) => void;
} {
  const [clientState, dispatch] = useReducer(reducer, initialState);
  const clientStateRef = useDynamicRef(clientState);
  const { code, isConnected, selection, sentCode, serverCode } = clientState;

  useKeyMap(
    {
      'CtrlCmd+Shift+Z': () =>
        dispatchToServer(serverActions.redo.create({ f: SHARED_FILENAME })),
      'CtrlCmd+Z': () =>
        dispatchToServer(serverActions.undo.create({ f: SHARED_FILENAME })),
    },
    active,
  );

  useEffect(
    () =>
      registerClient({
        dispatch,
        onClose: () => dispatch(actions.disconnect.create()),
        onOpen: () =>
          dispatchToServer(
            serverActions.subscribe.create({ f: SHARED_FILENAME }),
          ),
      }),
    [],
  );

  useEffect(() => {
    if (isConnected) {
      sendSelection(clientStateRef.current.selection);
    }
  }, [clientStateRef, isConnected]);

  // Before any other change, as the whole code is then marked as sent
  useLayoutEffect(() => {
    // One update at a time, as the server refuses the ones made on another code
    if (isConnected && sentCode === undefined && code !== serverCode) {
      dispatchToServer(
        serverActions.updateCode.create({
          d: getDiffs(serverCode, code, selection[0]),
          f: SHARED_FILENAME,
          ns: selection,
          sh: computeHash(serverCode),
        }),
      );
      dispatch(actions.markAsSent.create());
    }
  }, [code, isConnected, selection, sentCode, serverCode]);

  const updateClientState = useCallback((newState: EditableState) => {
    dispatch(actions.applyEdit.create(newState));
  }, []);

  const updateSelection = useCallback(
    (newSelection: Selection) => {
      const state = clientStateRef.current;

      dispatch(actions.applySelection.create({ s: newSelection }));

      // Otherwise it is sent with the next update
      if (state.code === (state.sentCode ?? state.serverCode)) {
        sendSelection(newSelection);
      }
    },
    [clientStateRef],
  );

  return { clientState, updateClientState, updateSelection };
}

function sendSelection(selection: Selection): void {
  dispatchToServer(
    serverActions.updateClientSelection.create({
      f: SHARED_FILENAME,
      s: minifySelection(selection),
    }),
  );
}
