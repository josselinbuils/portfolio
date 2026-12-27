import { Definitions } from '../components/Definitions/Definitions';
import { type Executor } from './Executor';

export const Help: Executor = () => (
  <Definitions
    areCommands
    definitions={[
      ['about', 'who I am'],
      ['bm', 'build manager'],
      ['clear', 'clear the terminal'],
      ['kill', 'close a window'],
      ['open', 'open an application'],
      ['ps', 'list the open windows'],
    ]}
    title="Available commands"
  />
);
