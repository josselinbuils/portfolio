import { type StepId } from '../types/Document';
import { type FieldId } from '../types/FormField';
import { attempt } from './messages';
import { type PDFApp } from './PDFApp';

const PAUSE_MS = 500;

/** Sends what was typed in a field since the last pause. */
export async function finishFieldTyping({
  fieldTyping,
}: PDFApp): Promise<void> {
  await fieldTyping.send?.();
}

/** What `finishFieldTyping` sends, for the fields that wait until their text is complete. */
export function setFieldSending(
  { fieldTyping }: PDFApp,
  send?: () => Promise<void>,
): void {
  fieldTyping.send = send;
}

export async function setFieldValue(
  app: PDFApp,
  id: FieldId,
  value: string | string[],
  stepId: StepId,
): Promise<void> {
  await attempt(app, async () => app.engine.setFieldValue(id, value, stepId));
}

/** Sends the first key at once, then the text at each pause: drawing a field takes time and memory. */
export async function typeInField(
  app: PDFApp,
  id: FieldId,
  value: string,
  stepId: StepId,
): Promise<void> {
  const { fieldTyping } = app;
  const isStarted = fieldTyping.stepId === stepId;
  const send = async () => {
    clearTimeout(fieldTyping.timeout);
    fieldTyping.send = undefined;
    await setFieldValue(app, id, value, stepId);
  };

  clearTimeout(fieldTyping.timeout);
  fieldTyping.send = send;
  fieldTyping.stepId = stepId;

  if (isStarted) {
    fieldTyping.timeout = setTimeout(() => void send(), PAUSE_MS);
  } else {
    await send();
  }
}
