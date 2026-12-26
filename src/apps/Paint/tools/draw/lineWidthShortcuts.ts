import { LINE_WIDTHS } from '../../constants';
import { useDrawStore } from './useDrawStore';

// Many keyboards need some of these to type a bracket
const MODIFIERS = ['', 'Alt+', 'Alt+Shift+', 'Alt+Control+'];

export const lineWidthShortcuts = [
  {
    description: 'Thinner stroke',
    handler: () => changeLineWidth(-1),
    keyStr: getKeyStr('['),
  },
  {
    description: 'Thicker stroke',
    handler: () => changeLineWidth(1),
    keyStr: getKeyStr(']'),
  },
];

function changeLineWidth(step: number): void {
  const index = LINE_WIDTHS.indexOf(useDrawStore.getState().lineWidth) + step;

  if (index in LINE_WIDTHS) {
    useDrawStore.setState({ lineWidth: LINE_WIDTHS[index] });
  }
}

function getKeyStr(bracket: string): string {
  return MODIFIERS.map((modifier) => modifier + bracket).join();
}
