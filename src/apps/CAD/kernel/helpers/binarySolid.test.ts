import { makeCylinder, measureVolume, setOC } from 'replicad';
import initOpenCascade from 'replicad-opencascadejs';
import { beforeAll, describe, expect, it } from 'vitest';

import { readBinarySolid, writeBinarySolid } from './binarySolid';
import { meshShape } from './meshShape';

describe('binarySolid', () => {
  beforeAll(async () => {
    setOC(await initOpenCascade({ print: () => {} }));
  });

  it('gives back the same solid', () => {
    const solid = makeCylinder(5, 20).rotate(30, [1, 2, 3], [1, 1, 0]);
    const copy = readBinarySolid(writeBinarySolid(solid));

    expect(measureVolume(copy)).toBeCloseTo(measureVolume(solid), 9);
    expect(meshShape(copy).vertices).toEqual(meshShape(solid).vertices);
  });
});
