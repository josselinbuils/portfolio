/** Whether a field receives the keys. */
export function isTyping({ target }: Event): boolean {
  const { tagName, type } = target as HTMLInputElement;

  return (
    ['INPUT', 'OPTION', 'SELECT', 'TEXTAREA'].includes(tagName) &&
    type !== 'range'
  );
}
