import { type FunctionComponent } from 'preact';
import { useRef } from 'preact/hooks';

import { createStepId } from '../../../store/createStepId';
import { type StepId } from '../../../types/Document';
import classes from '../Properties.module.css';
import { Section } from './Section';

export type OpacityFieldProps = {
  /** All the changes made until the slider is released are a single step. */
  onChange: (opacity: number, stepId: StepId) => void;
  /** From 0 to 1. */
  value: number;
};

export const OpacityField: FunctionComponent<OpacityFieldProps> = ({
  onChange,
  value,
}) => {
  const stepIdRef = useRef<StepId>(undefined);
  const percentage = Math.round(value * 100);

  return (
    <Section label="Opacity">
      <input
        aria-label="Opacity"
        className={classes.range}
        max={100}
        min={10}
        onChange={() => {
          stepIdRef.current = undefined;
        }}
        onInput={({ currentTarget }) =>
          onChange(
            Number(currentTarget.value) / 100,
            (stepIdRef.current ??= createStepId()),
          )
        }
        step={5}
        type="range"
        value={percentage}
      />
      <output className={classes.percentage}>{percentage}%</output>
    </Section>
  );
};
