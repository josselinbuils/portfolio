import { describe, expect, it } from 'vitest';

import { type ViewType } from '../../../interfaces/ViewType';
import { Dataset } from '../../../models/Dataset';
import { DicomFrame } from '../../../models/DicomFrame';
import { Viewport } from '../../../models/Viewport';
import { V } from '../../../utils/math/Vector';
import { moveToPosition } from '../../../utils/slices';
import {
  getCrossing,
  getHandles,
  getPlaneLine,
  getTilt,
  turnPlane,
} from './planes';

describe('planes', () => {
  const SIZE = 41;
  const PIXELS_PER_MM = 5;
  const HEIGHT = 1.2 * SIZE * PIXELS_PER_MM;

  // A cube of 41 mm
  const dataset = Dataset.create(
    'planes',
    Array.from(
      { length: SIZE },
      (_, index) =>
        new DicomFrame({
          bitsAllocated: 16,
          columns: SIZE,
          imageOrientation: [
            [1, 0, 0],
            [0, 1, 0],
          ],
          imagePosition: [0, 0, index],
          photometricInterpretation: 'MONOCHROME2',
          pixelData: new Uint8Array(SIZE * SIZE * 2),
          pixelRepresentation: 1,
          pixelSpacing: [1, 1],
          rows: SIZE,
          sopInstanceUID: `${index}`,
          windowCenter: 128,
          windowWidth: 256,
        }),
    ),
  );

  function createViewport(viewType: ViewType): Viewport {
    return Viewport.create(dataset, viewType).clone({
      height: HEIGHT,
      width: 2 * HEIGHT,
    });
  }

  function setup() {
    const axial = createViewport('axial');
    const coronal = createViewport('coronal');
    const cut = createViewport('linked');
    const planes = [axial, coronal, createViewport('sagittal')];
    turnPlane(cut, [1, 0, 0], dataset.volume!.center, Math.PI / 9);
    turnPlane(cut, [0, 1, 0], dataset.volume!.center, Math.PI / 26);

    function getCutAngle(plane: Viewport): number {
      const [dx, dy] = getPlaneLine(plane, cut, getCrossing(planes))!.direction;
      return (Math.atan2(dy, dx) * 180) / Math.PI;
    }
    return { axial, coronal, cut, getCutAngle, planes };
  }

  it('describes the tilt from the closest straight plane', () => {
    const { axial, cut } = setup();

    expect(getTilt(axial.camera)).toBe('not tilted');
    expect(getTilt(cut.camera)).toBe('21° from axial');
  });

  it('finds the point shared by the straight planes', () => {
    const { planes } = setup();
    expect(V(getCrossing(planes)).distance(dataset.volume!.center)).toBeCloseTo(
      0,
    );

    for (const plane of planes) {
      moveToPosition(plane, V(5, 6, 7).dot(plane.camera.getDirection()));
    }
    expect(V(getCrossing(planes)).distance([5, 6, 7])).toBeCloseTo(0);
  });

  it('draws a plane where it cuts another one', () => {
    const { axial, coronal, planes } = setup();
    const crossing = getCrossing(planes);
    moveToPosition(coronal, crossing[1] + 4);

    const { direction, point } = getPlaneLine(axial, coronal, crossing)!;

    expect(V([...direction, 0]).distance([1, 0, 0])).toBeCloseTo(0);
    expect(
      V([...point, 0]).distance([HEIGHT, HEIGHT / 2 + 4 * PIXELS_PER_MM, 0]),
    ).toBeCloseTo(0);
    expect(getPlaneLine(axial, axial, crossing)).toBeUndefined();
  });

  it('turns the cut as much as its line', () => {
    const { axial, coronal, cut, getCutAngle, planes } = setup();
    const crossing = getCrossing(planes);

    for (const plane of [axial, coronal]) {
      const angle = getCutAngle(plane);
      turnPlane(cut, plane.camera.getDirection(), crossing, Math.PI / 18);
      expect(getCutAngle(plane)).toBeCloseTo(angle + 10);
    }
    expect(V(cut.camera.upVector).dot(cut.camera.getDirection())).toBeCloseTo(
      0,
    );
  });

  it('turns the cut around the crossing without changing the pan', () => {
    const { axial, cut } = setup();
    const { camera } = cut;
    const { center } = dataset.volume!;
    const getPan = () =>
      camera
        .getWorldBasis()
        .slice(0, 2)
        .map((axis) => V(camera.lookPoint).sub(center).dot(axis));
    const pan = V(camera.getWorldBasis()[0]).scale(3);
    camera.lookPoint = V(camera.lookPoint).add(pan);
    camera.eyePoint = V(camera.eyePoint).add(pan);
    const pivot = V(center).add([4, 2, 0]);
    moveToPosition(cut, pivot.dot(camera.getDirection()));

    turnPlane(cut, axial.camera.getDirection(), pivot, 0.5);

    expect(
      V(camera.lookPoint).sub(pivot).dot(camera.getDirection()),
    ).toBeCloseTo(0);
    expect(V([...getPan(), 0]).distance([3, 0, 0])).toBeCloseTo(0);
  });

  it('puts the handles on the visible part of the line', () => {
    const viewport = { height: 100, width: 200 };

    expect(
      getHandles({ direction: [1, 0], point: [100, 50] }, viewport),
    ).toEqual([
      [63, 50],
      [137, 50],
    ]);
    expect(
      getHandles({ direction: [0, 1], point: [100, 80] }, viewport),
    ).toEqual([
      [100, 43],
      [100, 86],
    ]);
    expect(
      getHandles({ direction: [1, 0], point: [100, 120] }, viewport),
    ).toEqual([]);
  });
});
