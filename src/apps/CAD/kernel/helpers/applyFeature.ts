import {
  type Face,
  Plane as KernelPlane,
  makeBaseBox,
  makeCylinder,
  makeSphere,
  type Shape3D,
} from 'replicad';

import {
  type BodyLook,
  type BooleanOperation,
  type FaceRef,
  type Feature,
  type FeatureOf,
  type Point3,
  type RevolveAxis,
  type SeatRef,
  type SketchContent,
  type SketchProfile,
  type SketchShape,
  type SolidResult,
} from '../../types/Feature';
import { type BodyLabels, type Plane } from '../../types/Model';
import { getCutAxis, getCutPlane } from '../../utils/cutAxis';
import { getMissingPart } from '../../utils/extrusion';
import { moveProfiles } from '../../utils/moveProfiles';
import {
  add,
  createPlane,
  getPlaneAxes,
  planeToWorld,
} from '../../utils/plane';
import { planScrews, type ScrewsPlan } from '../../utils/screwPlan/planScrews';
import { getAxisPoints, isOwnAxis } from '../../utils/sketchEntities';
import { doFilletsFit } from '../../utils/sketchFillets';
import { getClosedShapes, getFilledOutlines } from '../../utils/sketchProfile';
import { createEquation, solveSketch } from '../../utils/sketchSolver';
import {
  resolveFace,
  resolveOpenFace,
  resolveSameFace,
} from '../../utils/topologyRefs';
import { assemble, getSeat, type MovableShape, type Move } from './assemble';
import { createHoles } from './createHoles';
import { createScrews } from './createScrews/createScrews';
import { cutThread } from './cutThread/cutThread';
import { deleteFaces } from './deleteFaces';
import { drawOutlines } from './drawOutlines';
import { FeatureError } from './FeatureError';
import { getMovedIds } from './getMovedIds';
import { getPivot } from './getPivot';
import { getVolume } from './getVolume';
import { hollowBody } from './hollowBody/hollowBody';
import { type ImportedSolid } from './ImportedSolid';
import { importFile } from './importFile';
import { importedShapes, meshShape } from './meshShape';
import { moveMesh } from './moveMesh';
import { projectExactEdge } from './projectExactEdge';
import { roundEdges } from './roundEdges';
import { addRoundings, findEdges, getEdges, type Rounding } from './roundings';
import { runBoolean } from './runBoolean';
import { splitBody } from './splitBody/splitBody';
import {
  extrudeProfile,
  getBodyAxis,
  type Profile,
  revolveProfiles,
} from './sweep';

const MIN_VOLUME = 1e-6;

export type KernelState = {
  bodies: ReadonlyMap<string, Shape3D>;
  importedLabels: ReadonlyMap<string, BodyLabels>;
  /** By step. */
  screws: ReadonlyMap<string, ScrewsPlan>;
  /** What was drawn may have moved with a body. */
  sketches: ReadonlyMap<
    string,
    SketchContent & { drawnShapes: SketchShape[]; plane: Plane }
  >;
  /** What each feature does to the bodies, to repeat it. */
  tools: ReadonlyMap<string, Tool>;
};

/** Solids to add or remove, then the edges to round on the result. */
export type Tool = SolidResult & {
  /** One of the bodies it changes has moved without the others. */
  isScattered?: boolean;
  roundings: Rounding[];
  solids: Shape3D[];
};

export const INITIAL_STATE: KernelState = {
  bodies: new Map(),
  importedLabels: new Map(),
  screws: new Map(),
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
        ? moveBodies(
            state,
            getMovedIds(state, feature),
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
        bodies: roundings.reduce(
          (bodies, rounding) => roundBody({ ...state, bodies }, rounding),
          state.bodies,
        ),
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
      const [body] = combine(
        [getBody(state, feature.targetId)],
        getBody(state, feature.toolId),
        feature.operation,
      );
      bodies.set(feature.targetId, body);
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

    case 'deleteBody':
      // Some of them may be gone with the feature that made them
      return {
        ...state,
        bodies: new Map(
          [...state.bodies].filter(([id]) => !feature.bodyIds.includes(id)),
        ),
      };

    case 'deleteFace': {
      const bodies = new Map(state.bodies);

      Map.groupBy(feature.faces, ({ bodyId }) => bodyId).forEach(
        (refs, bodyId) => {
          const body = getBody(state, bodyId);
          bodies.set(bodyId, deleteFaces(body, getFaces(body, refs)));
        },
      );
      return { ...state, bodies };
    }

    case 'extrude': {
      if (getMissingPart(feature)) {
        return state;
      }
      const profiles = getSweptProfiles(state, feature);
      const [{ plane }] = profiles;

      return addSolid(
        state,
        feature,
        joinSolids(
          profiles.map((profile) =>
            extrudeProfile(
              profile,
              plane.normal,
              feature,
              state.bodies,
              getReach(state, profile.plane),
            ),
          ),
        ),
      );
    }

    case 'hole': {
      const holes = createHoles(state, feature);
      const [targetId, ...otherTargetIds] = holes.keys();

      if (holes.size === 0) {
        return state;
      }
      return {
        ...state,
        bodies: new Map([
          ...state.bodies,
          ...[...holes].map(
            ([bodyId, solids]) =>
              [
                bodyId,
                combine([getBody(state, bodyId)], joinSolids(solids), 'cut')[0],
              ] as const,
          ),
        ]),
        tools: new Map(state.tools).set(feature.id, {
          operation: 'cut',
          otherTargetIds,
          roundings: [],
          solids: [...holes.values()].flat(),
          targetId,
        }),
      };
    }

    case 'hollow': {
      const { bodyId, faces, thickness } = feature;

      if (bodyId === '') {
        return state;
      }
      const body = getBody(state, bodyId);
      const openFaces = getFaces(body, faces, resolveOpenFace);

      return {
        ...state,
        bodies: new Map(state.bodies).set(
          bodyId,
          hollowBody(body, openFaces, thickness),
        ),
      };
    }

    case 'import': {
      const { data, format, id, part } = feature;
      const items = await importFile(format, data);

      if (items.length === 0) {
        throw new FeatureError('This file does not contain any solid.');
      }
      items.forEach(({ solid }) => importedShapes.add(solid));

      return {
        ...addSolids(
          state,
          id,
          items.map(({ solid }) => solid),
          { operation: 'new', targetId: '' },
        ),
        importedLabels: new Map(state.importedLabels).set(
          id,
          // Its only body is called like the part, instead of "Chamfer001"
          getLabels(
            id,
            part?.id && items.length === 1
              ? [{ ...items[0], name: undefined }]
              : items,
          ),
        ),
      };
    }

    case 'lid': {
      const { bodyId, height, id, isFromFace, plane } = feature;

      if (bodyId === '') {
        return state;
      }
      const body = getBody(state, bodyId);
      const lidSide = resolvePlane(state, { offset: 0, plane });
      const axis = getCutAxis(meshShape(body), lidSide, isFromFace);

      if (height <= 0 || height >= axis.length) {
        throw new FeatureError(
          `The cut is out of the body, which is ${axis.length.toFixed(1)} mm high there.`,
        );
      }
      const [box, ...others] = splitBody(body, {
        ...feature,
        plane: { ...getCutPlane(axis, height), normal: lidSide.normal },
      });

      return addSolids(
        { ...state, bodies: new Map(state.bodies).set(bodyId, box) },
        id,
        others,
        { operation: 'new', targetId: bodyId },
      );
    }

    case 'mirror': {
      const { bodyId, id, operation, plane } = feature;
      const { normal, origin } = resolvePlane(state, { offset: 0, plane });
      const copy = getBody(state, bodyId).clone().mirror(normal, origin);

      return addSolids(state, id, [copy], { operation, targetId: bodyId });
    }

    case 'move': {
      const bodyIds = getMovedIds(state, feature);
      const { center } = getPivot(bodyIds.map((id) => getBody(state, id)));

      return moveBodies(state, bodyIds, (shape) =>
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
      const { operation, otherTargetIds, roundings, solids, targetId } = tool;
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
        otherTargetIds,
        targetId,
      });
      // An edge may come from the rounding before
      const bodies = copiedRoundings.reduce((result, rounding) => {
        const body = getBody({ ...state, bodies: result }, rounding.bodyId);
        const edges = findEdges(body, rounding.edges);

        // Some of the copies may be out of the body
        return edges.length > 0
          ? roundBody({ ...state, bodies: result }, { ...rounding, edges })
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
      const { axis, sketchId } = feature;

      if (getMissingPart(feature) === 'profile') {
        return state;
      }
      const profiles = getSweptProfiles(state, feature);

      if (!axis) {
        return state;
      }
      return addSolid(
        state,
        feature,
        joinSolids(
          revolveProfiles(
            profiles,
            feature,
            getAxisLine(state, sketchId, axis),
            isOwnAxis(axis),
          ),
        ),
      );
    }

    case 'scale': {
      const { factor } = feature;
      const bodyIds = getMovedIds(state, feature);
      const { center, size } = getPivot(
        bodyIds.map((id) => getBody(state, id)),
      );
      // Stays on what it is on
      const base = add(center, [0, 0, -1], size[2] / 2);

      return moveBodies(
        state,
        bodyIds,
        (shape) => shape.clone().scale(factor, base),
        factor,
      );
    }

    case 'screw': {
      const { holes, id } = feature;

      if (holes.length === 0) {
        return state;
      }
      const screws = planScrews(
        feature,
        [...state.bodies].map(([bodyId, body]) => ({
          ...meshShape(body),
          id: bodyId,
        })),
      );
      if (typeof screws === 'string') {
        throw new FeatureError(screws);
      }
      const parts = [...createScrews(screws, id)];

      return {
        ...state,
        bodies: new Map([
          ...state.bodies,
          ...parts.map(([bodyId, { solid }]) => [bodyId, solid] as const),
        ]),
        importedLabels: new Map(state.importedLabels).set(id, {
          bodyNames: getNames(
            parts.map(([bodyId, { name }]) => [bodyId, name]),
          ),
        }),
        screws: new Map(state.screws).set(id, screws),
      };
    }

    case 'sketch': {
      const plane = resolvePlane(state, feature);
      const shapes = followBodies(state, feature, plane);

      return {
        ...state,
        sketches: new Map(state.sketches).set(feature.id, {
          constraints: feature.constraints,
          drawnShapes: feature.shapes,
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

    case 'thread': {
      const { on } = feature;

      return on
        ? {
            ...state,
            bodies: new Map(state.bodies).set(
              on.bodyId,
              cutThread(getBody(state, on.bodyId), feature),
            ),
          }
        : state;
    }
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
  if (tool.isScattered) {
    throw new FeatureError(
      'The feature it repeats changes several bodies, and one of them moved since.',
    );
  }
  return tool;
}

function addSolid(
  state: KernelState,
  { id, operation, otherTargetIds = [], targetId }: Feature & SolidResult,
  solid: Shape3D,
): KernelState {
  if (getVolume(solid) < MIN_VOLUME) {
    throw new FeatureError(
      'The result is empty. Check the dimensions and the sketch.',
    );
  }
  const otherIds = otherTargetIds.filter((otherId) => otherId !== targetId);
  const tool: Tool = {
    operation,
    // A join leaves a single body
    ...(['cut', 'intersect'].includes(operation) &&
      otherIds.length > 0 && { otherTargetIds: otherIds }),
    roundings: [],
    solids: [solid],
    targetId,
  };
  const bodies = new Map(state.bodies);

  if (operation === 'new') {
    bodies.set(id, solid);
  } else if (operation === 'join') {
    bodies.set(
      targetId,
      joinSolids([
        getBody(state, targetId),
        solid,
        ...otherIds.map((otherId) => getBody(state, otherId)),
      ]),
    );
    otherIds.forEach((otherId) => bodies.delete(otherId));
  } else {
    const ids = [targetId, ...otherIds];
    const targets = ids.map((bodyId) => getBody(state, bodyId));

    combine(targets, solid, operation).forEach((body, index) =>
      bodies.set(ids[index], body),
    );
  }
  return { ...state, bodies, tools: new Map(state.tools).set(id, tool) };
}

/** Adds several bodies, or changes some of them several times. */
function addSolids(
  state: KernelState,
  id: string,
  solids: Shape3D[],
  { operation, otherTargetIds = [], targetId }: SolidResult,
): KernelState {
  const bodies = new Map(state.bodies);

  if (operation === 'new') {
    solids.forEach((solid, index) => bodies.set(getBodyId(id, index), solid));
    return { ...state, bodies };
  }
  for (const bodyId of [targetId, ...otherTargetIds]) {
    // Some of the copies of a hole may be out of the body
    const body = solids.reduce(
      (result, solid) => runBoolean(result, solid, operation),
      getBody(state, bodyId),
    );
    if (getVolume(body) < MIN_VOLUME) {
      throw new FeatureError('Nothing would be left of the body.');
    }
    bodies.set(bodyId, body);
  }
  return { ...state, bodies };
}

/** A cut may leave some of the bodies as they are, but not all of them. */
function combine(
  targets: Shape3D[],
  tool: Shape3D,
  operation: BooleanOperation,
): Shape3D[] {
  const results = targets.map((target) => runBoolean(target, tool, operation));
  const volumes = results.map(getVolume);

  if (
    operation === 'cut' &&
    targets.every(
      (target, index) => getVolume(target) - volumes[index] < MIN_VOLUME,
    )
  ) {
    throw new FeatureError(
      'The cut does not touch the body. Check its direction.',
    );
  }
  if (volumes.some((volume) => volume < MIN_VOLUME)) {
    throw new FeatureError('Nothing would be left of the body.');
  }
  return results;
}

/** Moves the shapes that follow an edge of a body, or that are measured from it, with it. */
function followBodies(
  { bodies }: KernelState,
  { constraints = [], shapes }: FeatureOf<'sketch'>,
  plane: Plane,
): SketchShape[] {
  const movedShapes = shapes.map((shape) => {
    const { source } = shape;
    const body = source && bodies.get(source.bodyId);
    const projection = body && projectExactEdge(body, source, plane, shape);

    // Stays where it was once its edge no longer exists
    return projection?.type === shape.type
      ? { ...shape, ...projection }
      : shape;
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

/** Two points of the axis of a revolution. */
function getAxisLine(
  { bodies, sketches }: KernelState,
  ownSketchId: string,
  axis: RevolveAxis,
): [Point3, Point3] {
  if (typeof axis === 'object' && 'bodyId' in axis) {
    return getBodyAxis(axis, bodies);
  }
  const sketch = sketches.get(
    typeof axis === 'object' && 'sketchId' in axis
      ? axis.sketchId
      : ownSketchId,
  );
  const points = sketch && getAxisPoints(sketch.shapes, axis);

  if (!points) {
    throw new FeatureError('The axis it uses no longer exists.');
  }
  const [start, end] = points.map((point) => planeToWorld(sketch.plane, point));

  return [start, end];
}

function getBody({ bodies }: KernelState, id: string): Shape3D {
  const body = bodies.get(id);

  if (!body) {
    throw new FeatureError('The body it applies to no longer exists.');
  }
  return body;
}

/** The first body of a feature has its id, the next ones are numbered. */
function getBodyId(featureId: string, index: number): string {
  return index > 0 ? `${featureId}/${index + 1}` : featureId;
}

function getFace(body: Shape3D, ref: FaceRef): Face {
  const hashCode = resolveFace(ref, meshShape(body))?.hashCode;

  return body.faces.find((face) => face.hashCode === hashCode)!;
}

/** Hash codes of faces, flat or not. */
function getFaces(
  body: Shape3D,
  refs: SeatRef[],
  resolve = resolveSameFace,
): Set<number> {
  const mesh = meshShape(body);

  return new Set(
    refs.map((ref) => {
      const face = resolve(ref, mesh);

      if (!face) {
        throw new FeatureError(
          'A face it uses no longer exists. Edit it to pick the faces again.',
        );
      }
      return face.hashCode;
    }),
  );
}

function getLabels(featureId: string, items: ImportedSolid[]): BodyLabels {
  const looks: [string, BodyLook][] = [];
  const names: [string, string][] = [];

  items.forEach(({ look, name }, index) => {
    const id = getBodyId(featureId, index);

    if (look) {
      looks.push([id, look]);
    }
    if (name) {
      names.push([id, name]);
    }
  });
  return {
    ...(looks.length > 0 && { bodyLooks: Object.fromEntries(looks) }),
    ...(names.length > 0 && { bodyNames: getNames(names) }),
  };
}

/** The bodies that have the same name are numbered. */
function getNames(names: [string, string][]): Record<string, string> {
  const counts = new Map<string, number>();

  return Object.fromEntries(
    names.map(([id, name]) => {
      const count = (counts.get(name) ?? 0) + 1;
      counts.set(name, count);

      return [id, count > 1 ? `${name} (${count})` : name];
    }),
  );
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
  const { constraints, drawnShapes, plane } = sketch;

  if (getClosedShapes(sketch).length === 0) {
    throw new FeatureError(
      'The lines of the sketch it uses do not form a closed shape.',
    );
  }
  const outlines = getFilledOutlines(
    sketch,
    profiles &&
      moveProfiles(profiles, { constraints, shapes: drawnShapes }, sketch),
  );

  if (outlines.shapes.length === 0) {
    throw new FeatureError('Click the parts of the sketch to use.');
  }
  return {
    plane,
    sketch: drawOutlines(
      outlines,
      new KernelPlane(plane.origin, getPlaneAxes(plane).x, plane.normal),
    ),
  };
}

/** What is extruded or revolved, the first one tells the others which way to go. */
function getSweptProfiles(
  state: KernelState,
  {
    face,
    otherProfiles = [],
    profiles,
    sketchId,
  }: FeatureOf<'extrude' | 'revolve'>,
): Profile[] {
  const fromSketch = (profile: SketchProfile): Profile => {
    const { plane, sketch } = getSketch(state, profile);
    const { faces } = 'faces' in sketch ? sketch.faces() : sketch.face();

    return { faces, plane };
  };
  const fromFace = (ref: FaceRef): Profile => {
    const plane = resolvePlane(state, { offset: 0, plane: ref });

    return { faces: [getFace(getBody(state, ref.bodyId), ref)], plane };
  };

  return [
    sketchId === '' && face
      ? fromFace(face)
      : fromSketch({ profiles, sketchId }),
    ...otherProfiles.map(fromSketch),
  ];
}

function joinSolids(solids: Shape3D[]): Shape3D {
  return solids.reduce((result, solid) => runBoolean(result, solid, 'join'));
}

/** Moves or scales some bodies, with what can still be repeated on them. */
function moveBodies(
  state: KernelState,
  bodyIds: string[],
  move: Move,
  factor = 1,
): KernelState {
  const isMoved = (bodyId: string) => bodyIds.includes(bodyId);
  const moveTool = (tool: Tool): Tool => ({
    ...tool,
    isScattered:
      tool.isScattered ||
      tool.otherTargetIds?.some(
        (bodyId) => isMoved(bodyId) !== isMoved(tool.targetId),
      ),
    roundings: tool.roundings.map((rounding) =>
      isMoved(rounding.bodyId)
        ? {
            ...rounding,
            edges: rounding.edges.map((edge) => move(edge)),
            size: rounding.size * factor,
          }
        : rounding,
    ),
    solids:
      tool.operation !== 'new' && isMoved(tool.targetId)
        ? tool.solids.map((solid) => move(solid))
        : tool.solids,
  });

  return {
    ...state,
    bodies: new Map([
      ...state.bodies,
      ...bodyIds.map((id) => {
        const body = getBody(state, id);
        const copy = move(body);
        moveMesh(body, copy, move);

        return [id, copy] as const;
      }),
    ]),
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

function roundBody(
  { bodies, tools }: KernelState,
  rounding: Rounding,
): KernelState['bodies'] {
  const { bodyId } = rounding;
  const others = [...tools.values()].flatMap((tool) => tool.roundings);

  return new Map(bodies).set(
    bodyId,
    roundEdges(bodies.get(bodyId)!, rounding, others),
  );
}
