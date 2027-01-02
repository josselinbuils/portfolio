import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { type Now } from '../../utils/describeNow';
import {
  type EndedCharge,
  summariseCharges,
} from '../../utils/summariseCharges';
import { ChargeList } from '../ChargeList/ChargeList';
import { Hero } from '../Hero/Hero';
import { Pill } from '../Pill/Pill';
import classes from './Dashboard.module.css';

export type DashboardProps = {
  /** The last one first. */
  charges: EndedCharge[];
  lastMessageTime?: number;
  maxCurrent?: number;
  now: number;
  onSelect: (start: number) => void;
  state: Now;
};

export const Dashboard: FunctionComponent<DashboardProps> = ({
  charges,
  lastMessageTime,
  maxCurrent,
  now,
  onSelect,
  state,
}) => {
  const [onlyCuts, setOnlyCuts] = useState(false);
  const cuts = charges.filter(({ end }) => end.isCut);

  return (
    <>
      <Hero
        lastCharge={charges.at(0)}
        lastMessageTime={lastMessageTime}
        maxCurrent={maxCurrent}
        now={now}
        state={state}
      />
      <section className={classes.charges}>
        <header>
          <h2>{summariseCharges(charges)}</h2>
          {cuts.length > 0 && cuts.length < charges.length && (
            <div>
              <Pill
                isPressed={!onlyCuts}
                isQuiet
                onClick={() => setOnlyCuts(false)}
              >
                All
              </Pill>
              <Pill
                isPressed={onlyCuts}
                isQuiet
                onClick={() => setOnlyCuts(true)}
              >
                Cut out
              </Pill>
            </div>
          )}
        </header>
        {charges.length > 0 ? (
          <ChargeList
            charges={onlyCuts && cuts.length > 0 ? cuts : charges}
            now={now}
            onSelect={onSelect}
          />
        ) : (
          <p>
            The next one will show here, with its power, its energy and how it
            ended.
          </p>
        )}
      </section>
    </>
  );
};
