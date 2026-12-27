/**
 * Height of an element under the keyboard of a phone, that covers the page
 * instead of resizing it.
 */
export function getCoveredHeight(
  bottom: number,
  pageHeight: number,
  { height, scale }: Pick<VisualViewport, 'height' | 'scale'>,
): number {
  return Math.max(Math.min(bottom, pageHeight) - height * scale, 0);
}
