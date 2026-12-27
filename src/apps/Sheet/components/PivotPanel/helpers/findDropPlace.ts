import { type FieldPlace, type PivotZone } from '../../../pivots/changeFields';

/** Where a field goes when it is dropped at some height of the panel. */
export function findDropPlace(panel: HTMLElement, y: number): FieldPlace {
  const zones = [...panel.querySelectorAll<HTMLElement>('[data-zone]')];
  const zone =
    zones.findLast((element) => element.getBoundingClientRect().top <= y) ??
    zones[0];
  const items = [...zone.querySelectorAll('li')];
  const index = items.findIndex((item) => {
    const { height, top } = item.getBoundingClientRect();

    return y < top + height / 2;
  });

  return {
    index: index === -1 ? items.length : index,
    zone: zone.dataset.zone as PivotZone,
  };
}
