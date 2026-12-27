import { faFont } from '@fortawesome/free-solid-svg-icons/faFont';
import { create } from 'zustand/react';

import { FONT_OPTIONS, MAIN_BUTTON } from '../constants';
import classes from '../Paint.module.css';
import {
  type ToolDescriptor,
  type ToolListenerData,
} from '../types/ToolDescriptor';
import { actOnPress } from '../utils/actOnPress';
import { getCanvasContext } from '../utils/getCanvasContext';
import { getPositionInCanvas } from '../utils/getPositionInCanvas';
import { usePaletteStore } from './palette/usePaletteStore';

const LINE_HEIGHT = 1.2;

type TextState = {
  fontFamily: string;
  fontSize: number;
  input: HTMLTextAreaElement | null;
};

export const useTextStore = create<TextState>(() => ({
  fontFamily: FONT_OPTIONS[0].value,
  fontSize: 24,
  input: null,
}));

export const textDescriptor = {
  description: 'Text',
  icon: faFont,
  name: 'text' as const,
  onDeactivate: ({ mainCanvas, snapshot }) => commitText(mainCanvas, snapshot),
  onPointerDown: (event, data) =>
    event.button === MAIN_BUTTON
      ? actOnPress(event, () => openText(event, data))
      : undefined,
} satisfies ToolDescriptor;

export function commitText(
  mainCanvas: HTMLCanvasElement,
  snapshot: () => void,
): void {
  const { input } = useTextStore.getState();

  if (!input) {
    return;
  }
  const text = input.value;
  const x = +(input.dataset.x ?? '0');
  const y = +(input.dataset.y ?? '0');
  const size = +(input.dataset.size ?? '0');
  const fontFamily = input.dataset.family ?? '';
  const color = input.dataset.color ?? '';

  // Removing the focused input fires its blur event, which commits again
  useTextStore.setState({ input: null });
  input.remove();

  if (!text) {
    return;
  }
  snapshot();

  const context = getCanvasContext(mainCanvas);

  context.fillStyle = color;
  context.font = `${size}px ${fontFamily}`;
  context.textBaseline = 'alphabetic';

  // Each line is in the middle of its height, as in the input
  const { fontBoundingBoxAscent: ascent, fontBoundingBoxDescent: descent } =
    context.measureText(text);
  const lineHeight = size * LINE_HEIGHT;
  const baseline = y + (lineHeight + ascent - descent) / 2;

  text
    .split('\n')
    .forEach((line, lineIndex) =>
      context.fillText(line, x, baseline + lineIndex * lineHeight),
    );
}

function openText(
  event: PointerEvent,
  { mainCanvas, snapshot, viewportElement }: ToolListenerData,
): void {
  commitText(mainCanvas, snapshot);

  const position = getPositionInCanvas(event, mainCanvas);
  const { strokeColor } = usePaletteStore.getState();
  const { fontFamily, fontSize } = useTextStore.getState();
  const textarea = document.createElement('textarea');

  textarea.setAttribute(
    'aria-label',
    'Text input — Enter to commit, Escape to cancel',
  );
  textarea.className = classes.textOverlay;
  textarea.enterKeyHint = 'done';
  textarea.dataset.x = String(position.x);
  textarea.dataset.y = String(position.y);
  textarea.dataset.size = String(fontSize);
  textarea.dataset.family = fontFamily;
  textarea.dataset.color = strokeColor;
  textarea.style.setProperty('--x', String(position.x));
  textarea.style.setProperty('--y', String(position.y));
  textarea.style.font = `${fontSize}px ${fontFamily}`;
  textarea.style.color = strokeColor;
  textarea.style.lineHeight = String(LINE_HEIGHT);

  textarea.addEventListener('blur', () => commitText(mainCanvas, snapshot));

  textarea.addEventListener('keydown', (keydownEvent) => {
    if (keydownEvent.key === 'Escape') {
      textarea.value = '';
      commitText(mainCanvas, snapshot);
    }
    if (keydownEvent.key === 'Enter' && !keydownEvent.shiftKey) {
      keydownEvent.preventDefault();
      commitText(mainCanvas, snapshot);
    }
  });

  textarea.addEventListener('input', () => {
    textarea.style.width = `${textarea.scrollWidth + 8}px`;
    textarea.style.height = `${textarea.scrollHeight + 4}px`;
  });

  viewportElement.appendChild(textarea);
  useTextStore.setState({ input: textarea });

  if (event.pointerType === 'mouse') {
    // The press moves the focus just after
    requestAnimationFrame(() => textarea.focus());
  } else {
    // iOS only shows its keyboard during the release
    textarea.focus();
  }
}
