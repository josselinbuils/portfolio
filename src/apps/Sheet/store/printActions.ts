import { printSheet } from '../print/printSheet';
import { type Range } from '../types/Workbook';
import { getActiveSheet, showError } from './documentActions';
import { useSheetStore } from './useSheetStore';

const { getState, setState } = useSheetStore;

/** Prints the current sheet, or some of its cells. */
export async function print(ranges?: readonly Range[]): Promise<void> {
  const state = getState();
  const { name, workbook } = state.history.present;

  setState({ isBusy: true, message: undefined });

  try {
    await printSheet(workbook, getActiveSheet(state), name, ranges);
  } catch (error) {
    showError(error);
  } finally {
    setState({ isBusy: false });
  }
}
