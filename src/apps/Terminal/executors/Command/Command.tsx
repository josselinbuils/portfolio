import { type Executor } from '../Executor';
import classes from './Command.module.css';

export const Command: Executor = ({ args, children }) => (
  <p className={classes.command}>
    <span>~</span>
    <span className={classes.separator}>{' > '}</span>
    <span>
      {args[0]}
      {children}
    </span>
  </p>
);
