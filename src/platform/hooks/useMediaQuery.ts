import { useLayoutEffect, useState } from 'preact/hooks';

export function useMediaQuery(query: string): boolean {
  // The pages are rendered without knowing the screen
  const [matches, setMatches] = useState(false);

  useLayoutEffect(() => {
    const queryList = matchMedia(query);
    const update = () => setMatches(queryList.matches);

    update();
    queryList.addEventListener('change', update);

    return () => queryList.removeEventListener('change', update);
  }, [query]);

  return matches;
}
