import { makeBaseBox, measureVolume, setOC, type Shape3D } from 'replicad';
import initOpenCascade from 'replicad-opencascadejs';
import { beforeAll, describe, expect, it } from 'vitest';

import { type BooleanOperation } from '../../types/Feature';
import { runBoolean } from './runBoolean';

describe('runBoolean', () => {
  const createTarget = () =>
    makeBaseBox(10, 10, 10).fillet(2, (edge) => edge.inPlane('XY', 10));

  const createTool = (x: number): Shape3D =>
    makeBaseBox(5, 5, 5).translate(x, 0, 0);

  beforeAll(async () => {
    setOC(await initOpenCascade({ print: () => {} }));
  });

  it.each<[BooleanOperation, number]>([
    ['cut', -62.5],
    ['intersect', 62.5],
    ['join', 62.5],
  ])('leaves the shapes of a %s as they were', (operation, change) => {
    const target = createTarget();
    const tool = createTool(5);
    const shapes = [target.serialize(), tool.serialize()];
    const volume = measureVolume(target);

    const result = runBoolean(target, tool, operation);

    expect(measureVolume(result)).toBeCloseTo(
      operation === 'intersect' ? change : volume + change,
      6,
    );
    expect([target.serialize(), tool.serialize()]).toEqual(shapes);
  });
});
