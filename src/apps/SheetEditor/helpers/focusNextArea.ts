const AREA_FIELD =
  'button:enabled, input:enabled, select:enabled, textarea:enabled';

/** Goes to the first field of the next part of the app, such as the toolbar or the sheets. */
export function focusNextArea(parts: readonly Element[], step: -1 | 1): void {
  const areas = parts.filter(
    (element) => element.querySelector(AREA_FIELD) !== null,
  );
  const index = areas.findIndex((area) =>
    area.contains(document.activeElement),
  );

  const field = areas
    .at((index + step) % areas.length)
    ?.querySelector<HTMLElement>(AREA_FIELD);

  field?.focus();

  if (field instanceof HTMLInputElement) {
    field.select();
  }
}
