import { useCallback, useMemo } from 'preact/hooks';

import { type EditableState } from '@/apps/Code/interfaces/EditableState';
import { type Selection } from '@/apps/Code/interfaces/Selection';
import { History } from '@/apps/Code/utils/History';
import { useDynamicRef } from '@/platform/hooks/useDynamicRef';
import { useKeyMap } from '@/platform/hooks/useKeyMap';

export function useHistory({
  active,
  applyState,
  code,
  fileName,
  historyKey,
  selection,
}: {
  active: boolean;
  applyState: (state: EditableState) => any;
  code: string;
  fileName: string;
  historyKey: number;
  selection: Selection;
}): {
  /** `previousState` is the displayed one unless another is given. */
  pushState: (state: EditableState, previousState?: EditableState) => void;
} {
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  const historyByFile = useMemo(() => new Map<string, History>(), [historyKey]);
  const applyStateRef = useDynamicRef(applyState);
  const currentStateRef = useDynamicRef({ code, selection });

  if (!historyByFile.has(fileName)) {
    historyByFile.set(fileName, new History());
  }

  const fileHistory = historyByFile.get(fileName);

  useKeyMap(
    {
      'CtrlCmd+Shift+Z': () => {
        const newState = fileHistory?.redo(currentStateRef.current.code);

        if (newState !== undefined) {
          applyStateRef.current(newState);
        }
      },
      'CtrlCmd+Z': () => {
        const previousState = fileHistory?.undo(currentStateRef.current.code);

        if (previousState !== undefined) {
          applyStateRef.current(previousState);
        }
      },
    },
    active,
  );

  const pushState = useCallback(
    (
      newState: EditableState,
      previousState: EditableState = currentStateRef.current,
    ): void => {
      fileHistory?.pushState(previousState, newState);
    },
    [currentStateRef, fileHistory],
  );

  return { pushState };
}
