import { type FunctionComponent } from 'preact';

export type Executor = FunctionComponent<ExecutorProps> & {
  getSuggestions?: () => string[];
};

export type ExecutorProps = {
  args: string[];
};
