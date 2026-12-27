import { type PDFApp, type PDFState } from '../PDFApp';

export async function waitForState(
  { getState, subscribe }: PDFApp,
  isReady: (state: PDFState) => boolean,
): Promise<void> {
  if (!isReady(getState())) {
    await new Promise<void>((resolve) => {
      const unsubscribe = subscribe((state) => {
        if (isReady(state)) {
          unsubscribe();
          resolve();
        }
      });
    });
  }
}
