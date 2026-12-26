export function isDateFormat(format: string): boolean {
  return /[dhmy]/i.test(getLetters(format));
}

/** Whether it only shows the time of a date. */
export function isTimeFormat(format: string): boolean {
  return /h/i.test(getLetters(format)) && !/[dy]/i.test(getLetters(format));
}

function getLetters(format: string): string {
  return format.replaceAll(/"[^"]*"|\[[^\]]*\]|\\./g, '');
}
