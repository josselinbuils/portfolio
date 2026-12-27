import { useEffect, useState } from 'preact/hooks';

import { attempt } from '../../../store/messages';
import { type PDFApp, usePDFApp, usePDFState } from '../../../store/PDFApp';

const QUIET_MS = 200;

/** Reads something in the whole document, again after each change. */
export function useDocumentData<Data>(
  read: (engine: PDFApp['engine']) => Promise<Data>,
): Data | undefined {
  const app = usePDFApp();
  const pages = usePDFState((state) => state.pages);
  const [data, setData] = useState<Data>();

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(
      () =>
        void attempt(app, async () =>
          setData(await read(app.withSignal(controller.signal))),
        ),
      QUIET_MS,
    );

    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [app, pages, read]);

  return data;
}
