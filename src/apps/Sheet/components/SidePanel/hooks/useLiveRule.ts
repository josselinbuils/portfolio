import { useEffect, useState } from 'preact/hooks';

import { createLiveEdit, type Edit } from '../../../store/ruleActions';

/** The rule that a form changes in the sheet while it is being filled. */
export function useLiveRule<T>(
  initialRule: T | undefined,
  /** All the ones of the sheet. */
  rules: readonly T[],
  /** Called once it is no longer there, such as after an undo. */
  onGone: () => void,
): {
  /** Missing until the form is filled. */
  applied: T | undefined;
  editLive: Edit;
  setApplied: (rule: T) => void;
} {
  const [applied, setApplied] = useState(initialRule);
  const [editLive] = useState(createLiveEdit);
  const isGone = applied !== undefined && !rules.includes(applied);

  useEffect(() => {
    if (isGone) {
      onGone();
    }
  }, [isGone, onGone]);

  return { applied, editLive, setApplied };
}
