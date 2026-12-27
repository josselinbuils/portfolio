import { measureVolume, setOC } from 'replicad';
import initOpenCascade from 'replicad-opencascadejs';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { type Point2, type Point3 } from '@/apps/CADEditor/types/Feature';

import { type FusionStep, type FusionStepOf } from '../types/FusionTimeline';
import { Conversion } from './Conversion';
import { convertLostCut } from './convertLostCut';

describe('convertLostCut', () => {
  const OUTLINE: Point2[] = [
    [0, 0],
    [40, 0],
    [40, 30],
    [0, 30],
  ];
  /** Top of the box in centimetres, once a notch is cut in its front. */
  const NOTCHED_TOP: Point3[] = [
    [0, 0, 2],
    [1, 0, 2],
    [1, 1, 2],
    [2, 1, 2],
    [2, 0, 2],
    [4, 0, 2],
    [4, 3, 2],
    [0, 3, 2],
  ];
  let conversion: Conversion;

  const createBody = (volume: number, area: number) => ({
    area,
    boundingBox: { max: [4, 3, 2] as Point3, min: [0, 0, 0] as Point3 },
    isVisible: true,
    name: 'Box',
    volume,
  });

  /** The box, a cut without its profile, then a sketch on top of what it left. */
  function createTimeline(volume: number): FusionStep[] {
    const cut = {
      bodies: [createBody(volume, 54)],
      index: 0,
      inputs: {
        extentOne: {
          isPositiveDirection: false,
          type: 'ThroughAllExtentDefinition',
        },
        operation: 'CutFeatureOperation',
        participantBodies: [createBody(24, 52)],
        profile: null,
      },
      name: 'Extrude2',
      type: 'ExtrudeFeature',
    };
    const sketch = {
      index: 1,
      name: 'Sketch2',
      sketch: {
        referencePlane: {
          area: 11,
          body: { name: 'Box' },
          centroid: [2, 1.6, 2],
          loops: [
            {
              edges: NOTCHED_TOP.map((startPoint, index) => ({
                endPoint: NOTCHED_TOP[(index + 1) % NOTCHED_TOP.length],
                startPoint,
                type: 'Line3D',
              })),
            },
          ],
          type: 'BRepFace',
        },
      },
      type: 'Sketch',
    };

    return [cut, sketch] as unknown as FusionStep[];
  }

  async function convert(volume: number): Promise<void> {
    const timeline = createTimeline(volume);
    conversion = new Conversion(timeline);
    const sketchId = await conversion.add({
      constraints: [],
      offset: 0,
      plane: 'XY',
      shapes: OUTLINE.map((point, index) => ({
        points: [point, OUTLINE[(index + 1) % OUTLINE.length]],
        type: 'line',
      })),
      type: 'sketch',
    });
    const id = await conversion.add({
      distance: 20,
      operation: 'new',
      profiles: [0],
      sketchId,
      targetId: '',
      throughAll: false,
      type: 'extrude',
    });
    conversion.bodyIds.set('Box', id);

    await convertLostCut(
      conversion,
      timeline[0] as FusionStepOf<'ExtrudeFeature'>,
    );
  }

  beforeAll(async () => {
    setOC(await initOpenCascade({ print: () => undefined }));
  });

  beforeEach(() => {
    conversion = new Conversion([]);
  });

  it('draws the profile again from the edges that the cut left', async () => {
    await convert(22);

    expect(conversion.features.map(({ type }) => type)).toEqual([
      'sketch',
      'extrude',
      'sketch',
      'extrude',
    ]);
    expect(measureVolume(conversion.getBody('Box').shape)).toBeCloseTo(22e3, 3);
    expect(conversion.notes).toHaveLength(1);
  });

  it('leaves the body as it was when nothing removes as much as in Fusion', async () => {
    await expect(convert(21)).rejects.toThrow('its profile is lost in Fusion');

    expect(conversion.features).toHaveLength(2);
    expect(measureVolume(conversion.getBody('Box').shape)).toBeCloseTo(24e3, 3);
  });
});
