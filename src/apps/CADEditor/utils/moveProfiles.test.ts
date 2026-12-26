import { describe, expect, it } from 'vitest';

import {
  type Feature,
  type FeatureOf,
  type Point2,
  type SketchShape,
} from '../types/Feature';
import { moveProfiles, replaceSketch } from './moveProfiles';
import { getSketchAreas } from './sketchProfile';
import { getArea } from './sketchSides';

const circle = (x: number, y: number, diameter: number): SketchShape => ({
  diameter,
  type: 'circle',
  x,
  y,
});
const line = (...points: Point2[]): SketchShape => ({ points, type: 'line' });
const rectangle = (
  x: number,
  y: number,
  width: number,
  height: number,
): SketchShape => ({ height, type: 'rectangle', width, x, y });

const getPickedSizes = (shapes: SketchShape[], profiles: number[]) =>
  profiles
    .map((index) => getArea(getSketchAreas({ shapes }).areas[index].shape))
    .sort((a, b) => a - b)
    .map((size) => Math.round(size));

describe('moveProfiles', () => {
  const plate = rectangle(0, 0, 40, 20);

  it('leaves the areas picked when a size changes', () => {
    // The circle no longer crosses the top of the plate, but its right side
    const from = [plate, circle(0, 10, 10), rectangle(30, 0, 10, 10)];
    const to = [plate, circle(18, 0, 10), rectangle(30, 0, 10, 10)];
    const pick = (shapes: SketchShape[], size: number) =>
      getSketchAreas({ shapes }).areas.findIndex(
        ({ shape }) => Math.round(getArea(shape)) === size,
      );

    expect(
      getPickedSizes(
        to,
        moveProfiles([pick(from, 100)], { shapes: from }, { shapes: to }),
      ),
    ).toEqual([100]);
  });

  it('picks both sides of a line that cuts an area', () => {
    const from = [plate, rectangle(50, 0, 10, 10)];
    const to = [...from, line([-5, -20], [-5, 20])];

    expect(
      getPickedSizes(to, moveProfiles([0], { shapes: from }, { shapes: to })),
    ).toEqual([300, 500]);
  });

  it('forgets the area of a shape that was removed', () => {
    const from = [plate, circle(50, 0, 10), rectangle(80, 0, 10, 10)];
    const to = from.toSpliced(1, 1);

    expect(
      getPickedSizes(
        to,
        moveProfiles([1, 2], { shapes: from }, { shapes: to }),
      ),
    ).toEqual([100]);
  });
});

describe('replaceSketch', () => {
  it('only changes the features whose areas have other numbers', () => {
    const sketch: FeatureOf<'sketch'> = {
      id: 'sketch',
      name: 'Sketch',
      offset: 0,
      plane: 'XY',
      shapes: [circle(0, 0, 10), circle(20, 0, 10), circle(40, 0, 10)],
      type: 'sketch',
    };
    const createExtrusion = (id: string, profiles: number[]): Feature => ({
      distance: 10,
      id,
      name: id,
      operation: 'new',
      profiles,
      sketchId: 'sketch',
      targetId: '',
      throughAll: false,
      type: 'extrude',
    });
    const features = [
      sketch,
      createExtrusion('first', [0]),
      createExtrusion('last', [2]),
    ];
    const newSketch = { ...sketch, shapes: sketch.shapes.toSpliced(1, 1) };
    const result = replaceSketch(features, newSketch);

    expect(result[0]).toBe(newSketch);
    expect(result[1]).toBe(features[1]);
    expect(result[2]).toMatchObject({ profiles: [1] });
  });
});
