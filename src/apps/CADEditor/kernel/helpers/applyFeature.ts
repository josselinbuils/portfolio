import {
  basicFaceExtrusion,
  draw,
  type Drawing,
  drawRectangle,
  drawSingleCircle,
  type Face,
  getOC,
  Plane as KernelPlane,
  makeBaseBox,
  makeCylinder,
  makeSphere,
  measureVolume,
  type Shape3D,
  Vector,
} from 'replicad';

import {
  type BooleanOperation,
  type FaceRef,
  type Feature,
  type FeatureOf,
  type Point3,
  type SketchContent,
  type SketchProfile,
  type SketchShape,
  type SolidResult,
} from '../../types/Feature';
import { type Plane } from '../../types/Model';
import {
  add,
  createPlane,
  getPlaneAxes,
  planeToWorld,
} from '../../utils/plane';
import { projectEdge } from '../../utils/projectEdge';
import { getAxisPoints } from '../../utils/sketchEntities';
import { doFilletsFit } from '../../utils/sketchFillets';
import {
  getClosedShapes,
  getDefaultProfiles,
  getNestingDepths,
} from '../../utils/sketchProfile';
import { createEquation, solveSketch } from '../../utils/sketchSolver';
import { resolveEdge, resolveFace } from '../../utils/topologyRefs';
import { assemble, getSeat, type MovableShape, type Move } from './assemble';
import { FeatureError } from './FeatureError';
import { importFile } from './importFile';
import { meshShape } from './meshShape';
import { addRoundings, findEdges, getEdges, type Rounding } from './roundings';

const MIN_VOLUME = 1e-6;

export type KernelState = {
  bodies: ReadonlyMap<string, Shape3D>;
  sketches: ReadonlyMap<string, SketchContent & { plane: Plane }>;
  /** What each feature does to the bodies, to repeat it. */
  tools: ReadonlyMap<string, Tool>;
};

/** Solids to add or remove, then the edges to round on the result. */
export type Tool = SolidResult & { roundings: Rounding[]; solids: Shape3D[] };

export const INITIAL_STATE: KernelState = {
  bodies: new Map(),
  sketches: new Map(),
  tools: new Map(),
};

/** Returns a new state, the given one is kept for the next rebuilds. */
export async function applyFeature(
  state: KernelState,
  feature: Feature,
): Promise<KernelState> {
  switch (feature.type) {
    case 'assemble': {
      const { from, to } = feature;

      return from && to
        ? moveBody(
            state,
            from.bodyId,
            assemble(state.bodies, feature, from, to),
          )
        : state;
    }

    case 'box':
      return addSolid(
        state,
        feature,
        makeBaseBox(feature.width, feature.depth, feature.height).translate(
          feature.x,
          feature.y,
          feature.z,
        ),
      );

    case 'chamfer':
    case 'fillet': {
      const { edges, id, size, type } = feature;
      const roundings = [...Map.groupBy(edges, ({ bodyId }) => bodyId)].map(
        ([bodyId, refs]) => ({
          bodyId,
          edges: getEdges(getBody(state, bodyId), refs),
          size,
          type,
        }),
      );

      return {
        ...state,
        bodies: roundings.reduce(roundEdges, state.bodies),
        tools: new Map(
          [...state.tools].map(([toolId, tool]) => [
            toolId,
            addRoundings(tool, roundings),
          ]),
        ).set(id, {
          operation: 'join',
          roundings,
          solids: [],
          targetId: roundings.at(0)?.bodyId ?? '',
        }),
      };
    }

    case 'combine': {
      if (feature.targetId === '' || feature.toolId === '') {
        return state;
      }
      if (feature.targetId === feature.toolId) {
        throw new FeatureError('Select two different bodies.');
      }
      const bodies = new Map(state.bodies);
      bodies.set(
        feature.targetId,
        combine(
          getBody(state, feature.targetId),
          getBody(state, feature.toolId),
          feature.operation,
        ),
      );
      bodies.delete(feature.toolId);
      return { ...state, bodies };
    }

    case 'cylinder':
      return addSolid(
        state,
        feature,
        makeCylinder(feature.diameter / 2, feature.height, [
          feature.x,
          feature.y,
          feature.z,
        ]),
      );

    case 'extrude': {
      const { distance, face, sketchId, throughAll } = feature;
      const getLength = (plane: Plane) =>
        throughAll ? Math.sign(distance) * getReach(state, plane) : distance;

      if (sketchId === '') {
        if (!face) {
          return state;
        }
        const plane = resolvePlane(state, { offset: 0, plane: face });

        return addSolid(
          state,
          feature,
          basicFaceExtrusion(
            getFace(getBody(state, face.bodyId), face),
            new Vector(plane.normal).multiply(getLength(plane)),
          ),
        );
      }
      const { plane, sketch } = getSketch(state, feature);

      return addSolid(
        state,
        feature,
        sketch.extrude(getLength(plane)).asShape3D(),
      );
    }

    case 'import': {
      const solids = await importFile(feature.format, feature.data);

      if (solids.length === 0) {
        throw new FeatureError('This file does not contain any solid.');
      }
      return addSolids(state, feature.id, solids, {
        operation: 'new',
        targetId: '',
      });
    }

    case 'mirror': {
      const { bodyId, id, operation, plane } = feature;
      const { normal, origin } = resolvePlane(state, { offset: 0, plane });
      const copy = getBody(state, bodyId).clone().mirror(normal, origin);

      return addSolids(state, id, [copy], { operation, targetId: bodyId });
    }

    case 'move': {
      const { center } = getBody(state, feature.bodyId).boundingBox;

      return moveBody(state, feature.bodyId, (shape) =>
        shape
          .clone()
          .rotate(feature.rotationX, center, [1, 0, 0])
          .rotate(feature.rotationY, center, [0, 1, 0])
          .rotate(feature.rotationZ, center, [0, 0, 1])
          .translate(feature.x, feature.y, feature.z),
      );
    }

    case 'pattern': {
      const tool = getPatternTool(state, feature);
      const { operation, roundings, solids, targetId } = tool;
      const placements = getPlacements(state, feature);
      const copy = <Type extends MovableShape>(shapes: Type[]) =>
        placements.flatMap((place) => shapes.map((shape) => place(shape)));
      const copies = copy(solids);
      const copiedRoundings = roundings.map((rounding) => ({
        ...rounding,
        edges: copy(rounding.edges),
      }));
      const newState = addSolids(state, feature.id, copies, {
        operation,
        targetId,
      });
      // An edge may come from the rounding before
      const bodies = copiedRoundings.reduce((result, rounding) => {
        const body = getBody({ ...state, bodies: result }, rounding.bodyId);
        const edges = findEdges(body, rounding.edges);

        // Some of the copies may be out of the body
        return edges.length > 0
          ? roundEdges(result, { ...rounding, edges })
          : result;
      }, newState.bodies);

      if (solids.length === 0 && bodies === newState.bodies) {
        throw new FeatureError(
          'There is no edge to round where it is repeated.',
        );
      }

      return {
        ...newState,
        bodies,
        // The original too, so that a row can itself be repeated
        tools: new Map(state.tools).set(feature.id, {
          ...tool,
          roundings: [...roundings, ...copiedRoundings],
          solids: [...solids, ...copies],
        }),
      };
    }

    case 'revolve': {
      const { angle, axis, sketchId } = feature;
      const { plane, sketch } = getSketch(state, feature);

      if (!axis) {
        return state;
      }
      const points = getAxisPoints(state.sketches.get(sketchId)!.shapes, axis);

      if (!points) {
        throw new FeatureError('The axis it uses no longer exists.');
      }
      const [origin, end] = points.map((point) => planeToWorld(plane, point));

      return addSolid(
        state,
        feature,
        sketch
          .revolve(end.map((value, index) => value - origin[index]) as Point3, {
            angle,
            origin,
          })
          .asShape3D(),
      );
    }

    case 'sketch': {
      const plane = resolvePlane(state, feature);
      const shapes = followBodies(state, feature, plane);

      return {
        ...state,
        sketches: new Map(state.sketches).set(feature.id, {
          constraints: feature.constraints,
          plane,
          shapes,
        }),
      };
    }

    case 'sphere':
      return addSolid(
        state,
        feature,
        makeSphere(feature.diameter / 2).translate(
          feature.x,
          feature.y,
          feature.z,
        ),
      );
  }
}

export function getPatternAxis(
  { bodies }: KernelState,
  { axis }: FeatureOf<'pattern'>,
): Plane {
  return typeof axis === 'string'
    ? {
        normal: [
          Number(axis === 'X'),
          Number(axis === 'Y'),
          Number(axis === 'Z'),
        ],
        origin: [0, 0, 0],
      }
    : getSeat(bodies, axis);
}

/** What a pattern repeats. */
export function getPatternTool(
  state: KernelState,
  { operation, source }: FeatureOf<'pattern'>,
): Tool {
  if (source.kind === 'body') {
    const { id } = source;
    return {
      operation,
      roundings: [],
      solids: [getBody(state, id)],
      targetId: id,
    };
  }
  const tool = state.tools.get(source.id);

  if (!tool) {
    throw new FeatureError('The feature it repeats no longer exists.');
  }
  return tool;
}

function addSolid(
  state: KernelState,
  { id, operation, targetId }: Feature & SolidResult,
  solid: Shape3D,
): KernelState {
  if (getVolume(solid) < MIN_VOLUME) {
    throw new FeatureError(
      'The result is empty. Check the dimensions and the sketch.',
    );
  }
  return {
    ...state,
    bodies:
      operation === 'new'
        ? new Map(state.bodies).set(id, solid)
        : new Map(state.bodies).set(
            targetId,
            combine(getBody(state, targetId), solid, operation),
          ),
    tools: new Map(state.tools).set(id, {
      operation,
      roundings: [],
      solids: [solid],
      targetId,
    }),
  };
}

/** Adds several bodies, or changes one several times. */
function addSolids(
  state: KernelState,
  id: string,
  solids: Shape3D[],
  { operation, targetId }: SolidResult,
): KernelState {
  const bodies = new Map(state.bodies);

  if (operation === 'new') {
    solids.forEach((solid, index) =>
      bodies.set(index > 0 ? `${id}/${index + 1}` : id, solid),
    );
  } else {
    // Some of the copies of a hole may be out of the body
    const body = solids.reduce(
      (result, solid) => runBoolean(result, solid, operation),
      getBody(state, targetId),
    );
    if (getVolume(body) < MIN_VOLUME) {
      throw new FeatureError('Nothing would be left of the body.');
    }
    bodies.set(targetId, body);
  }
  return { ...state, bodies };
}

function combine(
  target: Shape3D,
  tool: Shape3D,
  operation: BooleanOperation,
): Shape3D {
  const result = runBoolean(target, tool, operation);

  if (operation === 'join') {
    return result;
  }
  const volume = getVolume(result);

  if (operation === 'cut' && getVolume(target) - volume < MIN_VOLUME) {
    throw new FeatureError(
      'The cut does not touch the body. Check its direction.',
    );
  }
  if (volume < MIN_VOLUME) {
    throw new FeatureError('Nothing would be left of the body.');
  }
  return result;
}

/** Returns undefined when nothing is filled. */
function drawProfile(
  shapes: SketchShape[],
  profiles: number[],
): Drawing | undefined {
  const depths = getNestingDepths(shapes);

  // From the outside to the inside: a hole can itself contain another shape
  return shapes
    .map((shape, index) => ({
      depth: depths[index],
      isFilled: profiles.includes(index),
      shape,
    }))
    .sort(
      (a, b) => a.depth - b.depth || Number(a.isFilled) - Number(b.isFilled),
    )
    .reduce<Drawing | undefined>((profile, { isFilled, shape }) => {
      if (!profile) {
        return isFilled ? drawShape(shape) : undefined;
      }
      return isFilled
        ? profile.fuse(drawShape(shape))
        : profile.cut(drawShape(shape));
    }, undefined);
}

function drawShape(shape: SketchShape): Drawing {
  switch (shape.type) {
    case 'circle':
      return drawSingleCircle(shape.diameter / 2).translate(shape.x, shape.y);
    case 'polyline': {
      const { heights = [], points } = shape;
      return points
        .reduce((pen, _, index) => {
          const end = points[(index + 1) % points.length];

          return heights[index]
            ? pen.sagittaArcTo(end, heights[index])
            : pen.lineTo(end);
        }, draw(points[0]))
        .close();
    }
    case 'rectangle':
      return drawRectangle(shape.width, shape.height).translate(
        shape.x,
        shape.y,
      );
    default:
      throw new FeatureError('Only closed shapes can be used.');
  }
}

/** Moves the shapes that are measured from an edge of a body with it. */
function followBodies(
  { bodies }: KernelState,
  { constraints = [], shapes }: FeatureOf<'sketch'>,
  plane: Plane,
): SketchShape[] {
  const movedShapes = shapes.map((shape) => {
    const { source } = shape;
    const body = source && bodies.get(source.bodyId);
    const mesh = body && meshShape(body);
    const edge = mesh && resolveEdge(source, mesh);
    const projection = edge && projectEdge(mesh, edge, plane);

    // Stays where it was once its edge no longer exists
    return projection?.type === shape.type ? { ...projection, source } : shape;
  });

  if (JSON.stringify(movedShapes) === JSON.stringify(shapes)) {
    return shapes;
  }
  const solution = solveSketch(
    movedShapes,
    // Each shape stays on the same side of the edges
    constraints.map((constraint) => createEquation(constraint, shapes)),
  );
  if (!solution || !doFilletsFit({ constraints, shapes: solution })) {
    throw new FeatureError(
      'Its sizes no longer suit the body it is measured from. Edit it to change them.',
    );
  }
  return solution;
}

function getBody({ bodies }: KernelState, id: string): Shape3D {
  const body = bodies.get(id);

  if (!body) {
    throw new FeatureError('The body it applies to no longer exists.');
  }
  return body;
}

function getFace(body: Shape3D, ref: FaceRef): Face {
  const hashCode = resolveFace(ref, meshShape(body))?.hashCode;

  return body.faces.find((face) => face.hashCode === hashCode)!;
}

/** How each copy of a pattern is moved from the original. */
function getPlacements(
  state: KernelState,
  feature: FeatureOf<'pattern'>,
): Move[] {
  const { angle, count, layout, spacing } = feature;
  const { normal, origin } = getPatternAxis(state, feature);
  // The last copy of a full turn would be on the original
  const step = angle / (angle === 360 ? count : count - 1);

  return Array.from(
    { length: count - 1 },
    (_, index): Move =>
      (shape) =>
        layout === 'row'
          ? shape
              .clone()
              .translate(add([0, 0, 0], normal, spacing * (index + 1)))
          : shape.clone().rotate(step * (index + 1), origin, normal),
  );
}

/** Distance that goes through every body from a plane. */
function getReach({ bodies }: KernelState, { origin }: Plane): number {
  const coordinates = [...bodies.values()].flatMap((body) =>
    body.boundingBox.bounds.flat(),
  );
  return (
    2 * Math.hypot(...origin) +
    4 * Math.max(1, ...coordinates.map((value) => Math.abs(value)))
  );
}

function getSketch(
  { sketches }: KernelState,
  { profiles, sketchId }: SketchProfile,
) {
  const sketch = sketches.get(sketchId);

  if (!sketch) {
    throw new FeatureError('The sketch it uses no longer exists.');
  }
  if (sketch.shapes.length === 0) {
    throw new FeatureError('The sketch it uses is empty.');
  }
  const { plane } = sketch;
  const shapes = getClosedShapes(sketch);

  if (shapes.length === 0) {
    throw new FeatureError(
      'The lines of the sketch it uses do not form a closed shape.',
    );
  }
  const drawing = drawProfile(shapes, profiles ?? getDefaultProfiles(shapes));

  if (!drawing) {
    throw new FeatureError('Click the parts of the sketch to use.');
  }
  return {
    plane,
    sketch: drawing.sketchOnPlane(
      new KernelPlane(plane.origin, getPlaneAxes(plane).x, plane.normal),
    ),
  };
}

function getVolume(shape: Shape3D): number {
  return Math.abs(measureVolume(shape));
}

function isValid({ wrapped }: Shape3D): boolean {
  const analyzer = new (getOC().BRepCheck_Analyzer)(wrapped);
  const result = analyzer.IsValid();
  analyzer.delete();

  return result;
}

/** Moves a body, with what can still be repeated on it. */
function moveBody(state: KernelState, bodyId: string, move: Move): KernelState {
  const moveTool = (tool: Tool): Tool => ({
    ...tool,
    roundings: tool.roundings.map((rounding) =>
      rounding.bodyId === bodyId
        ? { ...rounding, edges: rounding.edges.map((edge) => move(edge)) }
        : rounding,
    ),
    solids:
      tool.operation !== 'new' && tool.targetId === bodyId
        ? tool.solids.map((solid) => move(solid))
        : tool.solids,
  });

  return {
    ...state,
    bodies: new Map(state.bodies).set(bodyId, move(getBody(state, bodyId))),
    tools: new Map([...state.tools].map(([id, tool]) => [id, moveTool(tool)])),
  };
}

function resolvePlane(
  state: KernelState,
  { offset, plane }: Pick<FeatureOf<'sketch'>, 'offset' | 'plane'>,
): Plane {
  if (typeof plane === 'string') {
    return createPlane(plane, offset);
  }
  const { center, normal } =
    resolveFace(plane, meshShape(getBody(state, plane.bodyId))) ?? {};

  if (!center || !normal) {
    throw new FeatureError('The face it was drawn on no longer exists.');
  }
  return createPlane({ center, normal }, offset);
}

function roundEdges(
  bodies: KernelState['bodies'],
  { bodyId, edges, size, type }: Rounding,
): KernelState['bodies'] {
  const hashCodes = new Set(edges.map(({ hashCode }) => hashCode));
  const result = bodies
    .get(bodyId)!
    [type](({ hashCode }) => (hashCodes.has(hashCode) ? size : null));

  if (!isValid(result)) {
    result.delete();
    // Explained like any other failure of the kernel
    throw new Error('The result is not a valid solid.');
  }
  return new Map(bodies).set(bodyId, result);
}

function runBoolean(
  target: Shape3D,
  tool: Shape3D,
  operation: BooleanOperation,
): Shape3D {
  const method = operation === 'join' ? 'fuse' : operation;

  try {
    const result = target[method](tool);

    if (isValid(result)) {
      return result;
    }
    result.delete();
  } catch {
    // Handled like an invalid result
  }
  // Merging the faces that are almost coplanar is what breaks some solids
  return target[method](tool, { simplify: false });
}
