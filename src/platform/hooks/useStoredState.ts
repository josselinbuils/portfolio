import { useState } from 'preact/hooks';

/** State kept in the local storage. */
export function useStoredState(
  key: string,
): [string | null, (value: string) => void] {
  const [value, setValue] = useState(() => localStorage.getItem(key));

  return [
    value,
    (newValue) => {
      localStorage.setItem(key, newValue);
      setValue(newValue);
    },
  ];
}
