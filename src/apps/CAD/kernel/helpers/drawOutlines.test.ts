import { getOC, measureVolume, setOC, type Shape3D } from 'replicad';
import initOpenCascade from 'replicad-opencascadejs';
import { beforeAll, describe, expect, it } from 'vitest';

import {
  type Feature,
  type FeatureOf,
  type PictureOutline,
  type Point2,
  type SketchContent,
  type SketchShape,
} from '../../types/Feature';
import { getClosestPoint } from '../../utils/paths';
import { projectEdge } from '../../utils/projectEdge';
import { getSplinePaths } from '../../utils/sketchEntities';
import { getClosedShapes } from '../../utils/sketchProfile';
import { containsPoint, getArea } from '../../utils/sketchSides';
import { createEdgeRefs, createFaceRef } from '../../utils/topologyRefs';
import { applyFeature, INITIAL_STATE } from './applyFeature';
import { getExactEdge } from './getExactEdge';
import { meshShape } from './meshShape';
import { rebuildTimeline } from './rebuildTimeline';

describe('drawOutlines', () => {
  const HEIGHT = 10;
  const BLOB: SketchShape = {
    isClosed: true,
    points: [
      [0, 0],
      [20.1, 3],
      [30, 20],
      [10, 30],
      [-5, 15],
    ],
    type: 'spline',
  };

  const createSketch = (sketch: SketchContent): Feature => ({
    ...sketch,
    id: 'sketch',
    name: 'Sketch',
    offset: 0,
    plane: 'XY',
    type: 'sketch',
  });
  const createExtrusion = (
    change: Partial<FeatureOf<'extrude'>> = {},
  ): Feature => ({
    distance: HEIGHT,
    id: 'extrude',
    name: 'Extrude',
    operation: 'new',
    sketchId: 'sketch',
    targetId: '',
    throughAll: false,
    type: 'extrude',
    ...change,
  });
  const line = (...points: Point2[]): SketchShape => ({ points, type: 'line' });
  const rectangle = (
    [left, bottom]: Point2,
    [right, top]: Point2,
  ): SketchShape => ({
    height: top - bottom,
    type: 'rectangle',
    width: right - left,
    x: (left + right) / 2,
    y: (bottom + top) / 2,
  });

  async function build(features: Feature[]): Promise<Shape3D> {
    const steps = await rebuildTimeline(
      features,
      [],
      INITIAL_STATE,
      applyFeature,
      String,
    );
    expect(steps.flatMap(({ error }) => error ?? [])).toEqual([]);
    const body = steps.at(-1)!.state.bodies.get('extrude')!;
    const { BRepCheck_Analyzer: Analyzer } = getOC();
    expect(new Analyzer(body.wrapped, true, false).IsValid()).toBe(true);

    return body;
  }

  const extrude = async (sketch: SketchContent, profiles?: number[]) =>
    build([createSketch(sketch), createExtrusion({ profiles })]);

  /** Positions of the smallest areas around some points. */
  const findAreas = (sketch: SketchContent, ...points: Point2[]) =>
    points.map((point) => {
      const areas = getClosedShapes(sketch);
      const [area] = areas
        .filter((shape) => containsPoint(shape, point))
        .sort((a, b) => getArea(a) - getArea(b));

      return areas.indexOf(area);
    });

  beforeAll(async () => {
    setOC(await initOpenCascade({ print: () => {} }));
  });

  it('extrudes the areas that lines cut, without splitting their faces', async () => {
    const sketch = {
      shapes: [
        rectangle([0, 0], [10, 10]),
        line([4, -5], [4, 15]),
        line([-5, 5], [15, 5]),
      ],
    };
    const [bottomLeft, bottomRight, topRight] = findAreas(
      sketch,
      [2, 2],
      [8, 2],
      [8, 8],
    );
    const corner = await extrude(sketch, [bottomLeft]);
    const row = await extrude(sketch, [bottomLeft, bottomRight]);
    const bend = await extrude(sketch, [bottomLeft, bottomRight, topRight]);

    expect(measureVolume(corner)).toBeCloseTo(200, 3);
    expect(corner.faces).toHaveLength(6);
    expect(measureVolume(row)).toBeCloseTo(500, 3);
    expect(row.faces).toHaveLength(6);
    expect(measureVolume(bend)).toBeCloseTo(800, 3);
    expect(bend.faces).toHaveLength(8);
  });

  it('extrudes what two circles have in common, or both of them', async () => {
    const circle = (x: number): SketchShape => ({
      diameter: 10,
      type: 'circle',
      x,
      y: 0,
    });
    const sketch = { shapes: [circle(0), circle(6)] };
    const lens = 50 * Math.acos(0.6) - 24;

    expect(
      measureVolume(await extrude(sketch, findAreas(sketch, [3, 0]))),
    ).toBeCloseTo(HEIGHT * lens, 2);

    const both = await extrude(sketch);
    expect(measureVolume(both)).toBeCloseTo(HEIGHT * (50 * Math.PI - lens), 2);
    expect(both.faces).toHaveLength(4);
  });

  it('keeps the holes that touch their outline or each other', async () => {
    const triangles = [
      [line([0, 0], [10, 5]), line([10, 5], [5, 10]), line([5, 10], [0, 0])],
      [line([10, 5], [16, 2]), line([16, 2], [16, 8]), line([16, 8], [10, 5])],
    ].flat();
    const sketch = {
      shapes: [rectangle([0, 0], [20, 20]), ...triangles],
    };
    const body = await extrude(sketch, findAreas(sketch, [18, 18]));

    expect(measureVolume(body)).toBeCloseTo(HEIGHT * (400 - 37.5 - 18), 2);
    expect(body.faces).toHaveLength(12);
  });

  it('makes a single face of a spline, the same as the one of the page', async () => {
    const body = await extrude({ shapes: [BLOB] });
    const mesh = meshShape(body);
    const [edge] = mesh.edges.filter(({ center: [, , z] }) => z === 0);
    const { knots, points } = getExactEdge(
      body.edges.find(({ hashCode }) => hashCode === edge.hashCode)!.wrapped,
      200,
    );
    const paths = getSplinePaths(BLOB);
    const area = getArea(BLOB);

    expect(body.faces).toHaveLength(3);
    // The kernel only integrates curves up to about 0.02 %
    expect(measureVolume(body) / (HEIGHT * area)).toBeCloseTo(1, 3);
    expect(paths).toHaveLength(knots!.length - 1);
    expect(
      projectEdge(mesh, edge, { normal: [0, 0, 1], origin: [0, 0, 0] }),
    ).toEqual(BLOB);
    // The points of the kernel are on the curve of the page
    points.forEach(([x, y]) => {
      expect(
        Math.min(
          ...paths.map((path) => {
            const [px, py] = getClosestPoint(path, [x, y]);
            return Math.hypot(px - x, py - y);
          }),
        ),
      ).toBeLessThan(1e-6);
    });
  });

  it('extrudes a picture without its holes, each smooth curve making a single face', async () => {
    const circle = (radius: number): PictureOutline => ({
      corners: [],
      points: Array.from({ length: 8 }, (_, index): Point2 => [
        0.5 + radius * Math.cos((index * Math.PI) / 4),
        0.5 + radius * Math.sin((index * Math.PI) / 4),
      ]),
    });
    const square: PictureOutline = {
      corners: [0, 1, 2, 3],
      points: [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
    };
    const body = await extrude({
      shapes: [
        {
          outlines: [circle(0.4), square, circle(0.2)],
          // Turned by an eighth, for a side of 10
          points: [
            [5, 5],
            [5 + 10 * Math.SQRT1_2, 5 + 10 * Math.SQRT1_2],
          ],
          ratio: 1,
          type: 'picture',
        },
      ],
    });

    expect(
      measureVolume(body) / (HEIGHT * (100 - Math.PI * (16 - 4))),
    ).toBeCloseTo(1, 2);
    // The square and its hole, then what is in the hole
    expect(body.solids).toHaveLength(2);
    expect(body.faces).toHaveLength(4 + 1 + 2 + 1 + 2);
  });

  it('cuts a spline where a line crosses it', async () => {
    const sketch = { shapes: [BLOB, line([-20, 12], [50, 12])] };
    const [top, bottom] = findAreas(sketch, [10, 20], [10, 5]);
    const volumes = [];

    for (const profiles of [[top], [bottom], [top, bottom]]) {
      const body = await extrude(sketch, profiles);
      volumes.push(measureVolume(body));
      expect(body.faces).toHaveLength(profiles.length > 1 ? 3 : 4);
    }
    expect((volumes[0] + volumes[1]) / volumes[2]).toBeCloseTo(1, 3);
  });

  describe('from the edges of a body', () => {
    const TURN: Feature = {
      bodyId: 'extrude',
      id: 'move',
      name: 'Move',
      rotationX: 0,
      rotationY: 0,
      rotationZ: 31,
      type: 'move',
      x: 1.23456789,
      y: 2,
      z: 0,
    };

    /** Draws the outline of the top of a body, and what is made from it. */
    async function addOnTop(
      features: Feature[],
      change: Partial<FeatureOf<'extrude'>>,
    ): Promise<Feature[]> {
      const mesh = meshShape(await build(features));
      const bodies = [{ ...mesh, id: 'extrude' }];
      const index = mesh.faces.findIndex(({ normal }) => normal?.[2] === 1);
      const top = { bodyId: 'extrude', index, kind: 'face' } as const;

      return [
        ...features,
        {
          id: 'outline',
          name: 'Outline',
          offset: 0,
          plane: createFaceRef(top, bodies)!,
          shapes: createEdgeRefs([top], bodies).map((source) => ({
            ...projectEdge(mesh, mesh.edges[source.index], {
              normal: [0, 0, 1],
              origin: [0, 0, 0],
            })!,
            isDrawn: true,
            source,
          })),
          type: 'sketch',
        },
        createExtrusion({
          id: 'copy',
          sketchId: 'outline',
          targetId: 'extrude',
          ...change,
        }),
      ];
    }

    it.each<[string, SketchContent, number]>([
      [
        'lines and arcs',
        {
          constraints: [
            {
              entities: [{ index: 0, kind: 'point', shape: 0 }],
              measure: 'fillet',
              offset: [0, 0],
              type: 'size',
              value: 2.3,
            },
          ],
          shapes: [rectangle([0, 0], [100 / 7, 20 / 3])],
        },
        7,
      ],
      ['a spline', { shapes: [BLOB] }, 3],
    ])(
      'continues the faces of a turned body made of %s',
      async (_, sketch, faceCount) => {
        const features = [createSketch(sketch), createExtrusion(), TURN];
        const volume = measureVolume(await build(features));
        const cut = await build(
          await addOnTop(features, { distance: -4, operation: 'cut' }),
        );
        const joined = await build(
          await addOnTop(features, { distance: 5, operation: 'join' }),
        );

        expect(measureVolume(cut) / volume).toBeCloseTo(0.6, 4);
        expect(cut.faces).toHaveLength(faceCount);
        expect(measureVolume(joined) / volume).toBeCloseTo(1.5, 4);
        // Without slivers between the faces that should be the same
        expect(joined.faces.length).toBeLessThanOrEqual(faceCount + 1);
      },
    );

    it('follows the body when it changes', async () => {
      const create = (width: number) => [
        createSketch({ shapes: [rectangle([0, 0], [width, 10])] }),
        createExtrusion(),
      ];
      const added = (await addOnTop(create(20), { operation: 'new' })).slice(2);
      const steps = await rebuildTimeline(
        [...create(35), ...added],
        [],
        INITIAL_STATE,
        applyFeature,
        String,
      );
      const { bodies, sketches } = steps.at(-1)!.state;

      expect(measureVolume(bodies.get('copy')!)).toBeCloseTo(3500, 3);
      expect(
        sketches.get('outline')?.shapes.every(({ isDrawn }) => isDrawn),
      ).toBe(true);
    });
  });
});
