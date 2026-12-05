import { useCallback, useRef, useState } from 'preact/hooks';

export function useMemState<S>(
  initialValue: (() => S) | S,
): [S, S | undefined, (newValue: ((prevState: S) => S) | S) => void] {
  const [value, setValue] = useState<S>(initialValue);
  const previousValueRef = useRef<S | undefined>(undefined);

  const setValues = useCallback((newValue: ((prevState: S) => S) | S) => {
    setValue((previousValue) => {
      previousValueRef.current = previousValue;

      return typeof newValue === 'function'
        ? (newValue as (prevState: S) => S)(previousValue)
        : newValue;
    });
  }, []);

  // oxlint-disable-next-line react-hooks/refs
  return [value, previousValueRef.current, setValues];
}
