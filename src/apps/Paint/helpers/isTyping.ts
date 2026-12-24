export function isTyping({ target }: KeyboardEvent): boolean {
  return ['INPUT', 'TEXTAREA'].includes((target as HTMLElement).tagName);
}
