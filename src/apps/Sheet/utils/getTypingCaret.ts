/** Position of the caret in what is being typed in a cell, -1 if nothing is. */
export function getTypingCaret(): number {
  const { activeElement } = document;

  return activeElement instanceof HTMLTextAreaElement
    ? activeElement.selectionStart
    : -1;
}
