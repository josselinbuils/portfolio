import { DEFAULT_SETTINGS } from '../print/helpers/defaultSettings';
import { getPageNumbers, setPageNumbers } from '../print/helpers/pageNumbers';
import { printSheet } from '../print/printSheet';
import { type Range } from '../types/Workbook';
import { commitWorkbook, getActiveSheet, showError } from './documentActions';
import { useSheetStore } from './useSheetStore';
import { updateSheet } from './utils/cells';

const { getState, setState } = useSheetStore;

/** Prints the current sheet, or some of its cells. */
export async function print(ranges?: readonly Range[]): Promise<void> {
  const state = getState();
  const { name, workbook } = state.history.present;
  const controller = new AbortController();
  const { signal } = controller;

  if (state.printing) {
    return;
  }
  setState({ message: undefined });

  const showProgress = (page: number, pageCount: number): void => {
    if (getState().history.present.workbook !== workbook) {
      throw new Error(
        'The document changed before it was printed. Print it again.',
      );
    }
    setState({
      printing: { page, pageCount, stop: () => controller.abort() },
    });
  };

  try {
    await printSheet(workbook, getActiveSheet(state), name, {
      onProgress: showProgress,
      ranges,
      signal,
    });
  } catch (error) {
    if (!signal.aborted) {
      showError(error);
    }
  } finally {
    setState({ printing: undefined });
  }
}

/** Kept in the file, with the other texts around the pages. */
export function togglePageNumbers(sheetId: string): void {
  commitWorkbook(
    updateSheet(
      getState().history.present.workbook,
      sheetId,
      ({ print: settings = DEFAULT_SETTINGS, ...sheet }) => ({
        ...sheet,
        print: {
          ...settings,
          headerFooter: setPageNumbers(
            settings.headerFooter,
            getPageNumbers(settings.headerFooter) !== 'added',
          ),
        },
      }),
    ),
    undefined,
    sheetId,
  );
}
