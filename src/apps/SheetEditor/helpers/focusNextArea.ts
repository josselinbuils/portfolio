const AREA_FIELD =
  'button:enabled, input:enabled, select:enabled, textarea:enabled';

/** Goes to the first field of the next part of the app, such as the toolbar or the sheets. */
export function focusNextArea(container: HTMLElement, step: -1 | 1): void {
  const areas = [...container.children].filter(
    (element) => element.querySelector(AREA_FIELD) !== null,
  );
  const index = areas.findIndex((area) =>
    area.contains(document.activeElement),
  );

  areas
    .at((index + step) % areas.length)
    ?.querySelector<HTMLElement>(AREA_FIELD)
    ?.focus();
}
