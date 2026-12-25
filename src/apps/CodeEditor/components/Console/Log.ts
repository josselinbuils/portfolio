import { type JSX } from 'preact';

export enum LogLevel {
  Error = 'error',
  Info = 'info',
}

export type Log = (
  | {
      /** File whose lines are those of the message. */
      fileName?: string;
      level: LogLevel.Error;
      message: string[];
    }
  | { level: LogLevel.Info; message: JSX.Element[] }
) & { id: string };
