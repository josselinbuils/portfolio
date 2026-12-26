import { type LogValue } from '../describeLog';

/** Functions given to the code of the user in the variable `name`. */
export type SandboxApi = {
  /**
   * The functions that register a callback of the user, with the function that
   * this callback has to call to answer.
   */
  answers: Record<string, string>;
  name: string;
};

export type SandboxLog =
  | {
      /** File whose lines are those of the message. */
      fileName?: string;
      message: string;
      type: 'error';
    }
  | { type: 'log'; values: LogValue[] };

/** Asks the code of the user for an answer, through one of its callbacks. */
export type SandboxQuestion = {
  callbackName: string;
  context: Record<string, unknown>;
  data: unknown;
  timeMs: number;
};

export type SandboxRequest =
  | { api?: SandboxApi; code: string; type: 'run' }
  | { question: SandboxQuestion; type: 'ask' };

export type SandboxResponse =
  | SandboxLog
  /** Whether the code is being evaluated or has pending timers. */
  | { isActive: boolean; type: 'activity' }
  | { message: string; type: 'failure' }
  | { type: 'answer'; values: unknown[] }
  | { type: 'start' };
