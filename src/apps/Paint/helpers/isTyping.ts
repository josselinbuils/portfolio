export function isTyping({ target }: Event): boolean {
  const { tagName, type } = target as HTMLInputElement;

  return ['INPUT', 'TEXTAREA'].includes(tagName) && type !== 'range';
}
