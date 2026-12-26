export function isTyping({ target }: KeyboardEvent): boolean {
  const { tagName, type } = target as HTMLInputElement;

  return ['INPUT', 'TEXTAREA'].includes(tagName) && type !== 'range';
}
