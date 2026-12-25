/** Without the zeros at the end. */
export function formatMeasure(value: number, unit = 'mm'): string {
  const text = value.toLocaleString('en', { maximumFractionDigits: 3 });

  return unit === '°' ? `${text}°` : `${text} ${unit}`;
}
