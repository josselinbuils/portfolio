import { findChild, type XmlNode } from '../../file/helpers/xml';
import { type Theme } from '../../types/Theme';
import { type ChartRelief, type Shape } from '../types';
import { getNumber } from './readNode';
import { readShape } from './readShape';

/** View of a chart in three dimensions, undefined for the flat ones. */
export function readRelief(
  chart: XmlNode,
  groups: readonly XmlNode[],
  theme: Theme,
): ChartRelief | undefined {
  // Without the relief in its name, a surface is seen from above
  const isSurface = groups.some(({ name }) => name === 'surfaceChart');
  const isPie = groups.some(({ name }) => name === 'pie3DChart');

  if (!isSurface && !groups.every(({ name }) => name.includes('3D'))) {
    return undefined;
  }
  const view = findChild(chart, 'view3D');
  const height = getNumber(view, 'hPercent');
  const readWall = (name: string): Shape =>
    readShape(findChild(findChild(chart, name), 'spPr'), theme);

  return {
    backWall: readWall('backWall'),
    depth: (getNumber(view, 'depthPercent') ?? 100) / 100,
    floor: readWall('floor'),
    height: height === undefined ? undefined : height / 100,
    sideWall: readWall('sideWall'),
    turns: {
      around: getNumber(view, 'rotY') ?? (isPie || isSurface ? 0 : 20),
      over: getNumber(view, 'rotX') ?? (isSurface ? 90 : isPie ? 30 : 15),
    },
  };
}
