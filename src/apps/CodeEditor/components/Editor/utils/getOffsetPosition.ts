import { type Position } from '@/platform/interfaces/Position';

const properties = [
  'direction',
  'boxSizing',
  'width',
  'height',
  'overflowX',
  'overflowY',
  'borderTopWidth',
  'borderRightWidth',
  'borderBottomWidth',
  'borderLeftWidth',
  'borderStyle',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
  'fontStyle',
  'fontVariant',
  'fontWeight',
  'fontStretch',
  'fontSize',
  'fontSizeAdjust',
  'lineHeight',
  'fontFamily',
  'textAlign',
  'textTransform',
  'textIndent',
  'textDecoration',
  'letterSpacing',
  'wordSpacing',
  'tabSize',
] as const satisfies (keyof CSSStyleDeclaration)[];

// Based on https://github.com/component/textarea-caret-position
export function getOffsetPosition(
  code: string,
  element: HTMLTextAreaElement,
  cursorOffset: number,
): Position<number> {
  const div = document.createElement('div');
  div.id = 'input-textarea-caret-position-mirror-div';
  document.body.appendChild(div);

  const { style } = div;
  const computed = window.getComputedStyle(element);

  style.whiteSpace = 'pre-wrap';
  style.overflowWrap = 'break-word';
  style.position = 'absolute';
  style.visibility = 'hidden';

  for (const prop of properties) {
    style[prop] = computed[prop];
  }

  if (element.scrollHeight > parseInt(computed.height, 10)) {
    style.overflowY = 'scroll';
  }

  div.textContent = code.substring(0, cursorOffset);

  const span = document.createElement('span');
  span.textContent = code.substring(cursorOffset) || '.';
  div.appendChild(span);

  const position = {
    x: span.offsetLeft + parseInt(computed.borderLeftWidth, 10),
    y: span.offsetTop + parseInt(computed.borderTopWidth, 10),
  };

  document.body.removeChild(div);

  return position;
}
