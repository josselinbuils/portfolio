import { type Executor } from './Executor';

export const UserQuery: Executor = ({ args, children }) => (
  <p>
    {args[0]} {args[1]}
    {children}
  </p>
);
