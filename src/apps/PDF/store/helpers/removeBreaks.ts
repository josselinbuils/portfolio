/** Those of a pasted text. */
export function removeBreaks(field: HTMLTextAreaElement): void {
  if (field.value.includes('\n')) {
    const clean = (text: string) => text.replaceAll(/\s*\n\s*/g, ' ');
    const caret = clean(field.value.slice(0, field.selectionEnd)).length;

    field.value = clean(field.value);
    field.setSelectionRange(caret, caret);
  }
}
