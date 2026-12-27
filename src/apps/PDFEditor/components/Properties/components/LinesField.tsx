import { type FunctionComponent } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';

import { createStepId } from '../../../store/createStepId';
import { type StepId } from '../../../types/Document';
import fieldClasses from '../../field.module.css';
import classes from '../Properties.module.css';

export type LinesFieldProps = {
  /** When it appears. */
  isFocused?: boolean;
  label: string;
  /** All that is typed at once is a single step. */
  onChange: (value: string, stepId: StepId) => void;
  value: string;
};

/** Gives the text while it is typed. */
export const LinesField: FunctionComponent<LinesFieldProps> = ({
  isFocused = false,
  label,
  onChange,
  value,
}) => {
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const stepIdRef = useRef<StepId>(undefined);
  /** What is typed, until the page has it. */
  const [draft, setDraft] = useState<string>();

  useEffect(() => {
    if (isFocused) {
      fieldRef.current?.focus();
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- Only when it appears
  }, []);

  return (
    <label className={`${classes.field} ${classes.column}`}>
      <span>{label}</span>
      <textarea
        className={fieldClasses.field}
        onBlur={() => {
          setDraft(undefined);
          stepIdRef.current = undefined;
        }}
        onInput={({ currentTarget }) => {
          setDraft(currentTarget.value);
          onChange(currentTarget.value, (stepIdRef.current ??= createStepId()));
        }}
        ref={fieldRef}
        value={draft ?? value}
      />
    </label>
  );
};
