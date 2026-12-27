import { type XmlNode } from './xml';

/** Attributes of a view with another zoom. */
export function getZoomAttributes(
  attributes: XmlNode['attributes'],
  zoom = 1,
): [name: string, value: number][] {
  const percent = Math.round(zoom * 100);

  return [
    ...(isNormal(attributes)
      ? [['zoomScale', percent] satisfies [string, number]]
      : []),
    ['zoomScaleNormal', percent],
  ];
}

/** Of the normal view of a sheet, the only one that the app has. */
export function readZoom(view: undefined | XmlNode): number {
  const attributes = view?.attributes;
  const percent = attributes?.get(
    isNormal(attributes) ? 'zoomScale' : 'zoomScaleNormal',
  );

  return Number(percent ?? 100) / 100 || 1;
}

function isNormal(attributes: undefined | XmlNode['attributes']): boolean {
  return (attributes?.get('view') ?? 'normal') === 'normal';
}
