import { type FunctionComponent } from 'preact';

import { followPointer } from '@/apps/shared/utils/followPointer';

import { type Controls } from '../engine/drive';
import classes from '../Race.module.css';

export type PedalsProps = { onControl: (controls: Partial<Controls>) => void };

/** Of the width of the pad from its middle, to turn as much as possible. */
const STEERING_RANGE = 0.3;

/** What the fingers drive with. */
export const Pedals: FunctionComponent<PedalsProps> = ({ onControl }) => {
  const press = (pedal: 'brake' | 'gas') => (event: PointerEvent) => {
    onControl({ [pedal]: 1 });
    followPointer(
      event,
      () => undefined,
      () => onControl({ [pedal]: 0 }),
    );
  };

  return (
    <div className={classes.pedals}>
      <div
        aria-label="Steering"
        className={classes.steering}
        onPointerDown={(event) => {
          const { left, width } = event.currentTarget.getBoundingClientRect();
          const steer = ({ clientX }: PointerEvent) => {
            const position = (clientX - left) / width - 0.5;
            onControl({
              steer: Math.min(Math.max(position / STEERING_RANGE, -1), 1),
            });
          };
          steer(event);
          followPointer(event, steer, () => onControl({ steer: 0 }));
        }}
        role="group"
      >
        <span>‹</span>
        <span>›</span>
      </div>
      <button
        className={classes.brake}
        onPointerDown={press('brake')}
        type="button"
      >
        Brake
      </button>
      <button
        className={classes.gas}
        onPointerDown={press('gas')}
        type="button"
      >
        Go
      </button>
    </div>
  );
};
