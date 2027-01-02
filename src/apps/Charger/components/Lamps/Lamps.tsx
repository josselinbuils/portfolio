import { type FunctionComponent } from 'preact';

import { type Lamp } from '../../utils/describeNow';
import { Icon } from '../Icon/Icon';
import classes from './Lamps.module.css';

export const Lamps: FunctionComponent<{ lamps: Lamp[] }> = ({ lamps }) => (
  <dl className={classes.lamps}>
    {lamps.map(({ icon, label, tone, value }) => (
      <div data-tone={tone} key={icon}>
        <Icon name={icon} />
        <dt>{label}</dt>
        <dd>{value}</dd>
      </div>
    ))}
  </dl>
);
