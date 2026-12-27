import { useEffect, useState } from 'preact/hooks';

import { attempt } from '../../../../../store/messages';
import { usePDFApp, usePDFState } from '../../../../../store/PDFApp';

/** The groups of choice buttons of the document. */
export function useGroups(): string[] {
  const app = usePDFApp();
  const pages = usePDFState((state) => state.pages);
  const [groups, setGroups] = useState<string[]>([]);

  useEffect(() => {
    const controller = new AbortController();

    void attempt(app, async () =>
      setGroups(await app.withSignal(controller.signal).getGroups()),
    );
    return () => controller.abort();
  }, [app, pages]);

  return groups;
}
