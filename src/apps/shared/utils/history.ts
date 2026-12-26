const UNDO_MAX = 100;

export type History<T> = { future: T[]; past: T[]; present: T };

export function commit<T>({ past, present }: History<T>, next: T): History<T> {
  return {
    future: [],
    past: [...past.slice(1 - UNDO_MAX), present],
    present: next,
  };
}

export function createHistory<T>(present: T): History<T> {
  return { future: [], past: [], present };
}

export function redo<T>(history: History<T>): History<T> {
  const { future, past, present } = history;

  return future.length > 0
    ? {
        future: future.slice(1),
        past: [...past, present],
        present: future[0],
      }
    : history;
}

export function undo<T>(history: History<T>): History<T> {
  const { future, past, present } = history;

  return past.length > 0
    ? {
        future: [present, ...future],
        past: past.slice(0, -1),
        present: past[past.length - 1],
      }
    : history;
}
