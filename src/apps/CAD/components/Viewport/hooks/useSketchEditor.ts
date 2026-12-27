import { useMemo, useState } from 'preact/hooks';

import { useKeyMap } from '@/platform/hooks/useKeyMap';

import {
  addConstraint,
  addFillet,
  addProjections,
  addShape,
  selectConstraint,
  selectEntity,
  selectNothing,
  trimEdge,
  updateDraft,
  updateSketch,
} from '../../../store/actions';
import { useCADStore } from '../../../store/useCADStore';
import {
  type FeatureOf,
  type Point2,
  type SketchConstraint,
  type SketchEntity,
  type SketchShape,
  type SketchSize,
} from '../../../types/Feature';
import { type Plane } from '../../../types/Model';
import { isDrawingTool } from '../../../utils/isDrawingTool';
import { findCorner } from '../../../utils/roundCorner';
import {
  canConstrain,
  type ConstraintType,
  getSizeEntities,
  isConstraintType,
} from '../../../utils/sketchConstraints';
import {
  getDistance,
  getEntityType,
  getPosition,
  isSameEntity,
  isSamePoint,
  ORIGIN,
} from '../../../utils/sketchEntities';
import {
  type Fillet,
  findPartAt,
  getFillets,
  getShortenedEnds,
  getVisiblePoints,
  isPartOf,
  type SketchPart,
} from '../../../utils/sketchFillets';
import { createSize, isFillet } from '../../../utils/sketchSizes';
import {
  analyseSketch,
  createAnchorEquations,
  createDragEquation,
  solveSketch,
} from '../../../utils/sketchSolver';
import { canClose } from '../../../utils/spline';
import { getTrimmedPart } from '../../../utils/trimSketch';
import { getTolerance } from '../helpers/getTolerance';
import { isTouch } from '../helpers/isTouch';
import { type Scene3D, type SketchLook } from '../helpers/Scene3D';
import { createShape, findShapeAt, snap } from '../helpers/sketchShapes';

const NO_CONSTRAINTS: SketchConstraint[] = [];
const NO_SHAPES: SketchShape[] = [];
const DRAG_START_PX = 4;
const FILLET_LABEL_DISTANCE_PX = 30;
const SNAP_TOLERANCE_PX = 9;

export type SketchEditor = {
  cursor: Point2 | undefined;
  fillets: Fillet[];
  getLook: (part: SketchPart) => SketchLook;
  /** Shapes whose dimensions are shown: the drawn, the dragged and the selected ones. */
  labelledShapes: SketchShape[];
  movePointer: (event: PointerEvent) => void;
  /** Points of the spline being drawn, or of any shape that a finger draws. */
  pendingPoints: Point2[];
  /** Shapes being drawn, or what a click would trim or project. */
  pendingShapes: SketchShape[];
  /** Size being placed. */
  pendingSize: SketchSize | undefined;
  pressPointer: (event: PointerEvent) => void;
  /** A tap only gives the point that was pressed. */
  releasePointer: (event: PointerEvent, isTap: boolean) => void;
  /** Returns how to go back to the shape being drawn now, without the drag that may follow. */
  saveDrawing: () => () => void;
  /** Shapes of the sketch, as they are while one of them is dragged. */
  shapes: SketchShape[];
};

type Drag = {
  entity: SketchEntity | undefined;
  /** The pressed one, whose corner is dragged. */
  fillet: Fillet | undefined;
  hasMoved: boolean;
  position: Point2;
  shapes: SketchShape[];
  /** Shapes of the sketch before the drag. */
  source: SketchShape[] | undefined;
  start: Point2;
};

/** Draws, sizes, constrains, selects and moves shapes on the plane of the edited sketch. */
export function useSketchEditor(
  scene: Scene3D | undefined,
  plane: Plane | undefined,
  sketch: FeatureOf<'sketch'> | undefined,
  active: boolean,
): SketchEditor {
  const {
    editedSize,
    selectedConstraintIndex,
    selectedEntities,
    sketchTool,
    tracedPicture,
  } = useCADStore();
  const [cursor, setCursor] = useState<Point2>();
  const [clicks, setClicks] = useState<{ points: Point2[]; tool: string }>();
  const [lastDrag, setLastDrag] = useState<Drag>();
  const [hovered, setHovered] = useState<SketchPart>();
  const [isFinger, setIsFinger] = useState(false);
  const [lastProjections, setLastProjections] = useState<{
    shapes: SketchShape[];
    tool: string;
  }>();

  const { constraints = NO_CONSTRAINTS } = sketch ?? {};
  // Any other change of the sketch gives up the drag
  const drag = lastDrag?.source === sketch?.shapes ? lastDrag : undefined;
  const sketchShapes = drag?.shapes ?? sketch?.shapes ?? NO_SHAPES;
  /** Edges of a body under the pointer, not yet in the sketch. */
  const projections =
    lastProjections?.tool === sketchTool ? lastProjections.shapes : NO_SHAPES;
  const isProjecting = sketchTool === 'project';
  const shapes = useMemo(
    () =>
      isProjecting || projections.length === 0
        ? sketchShapes
        : [...sketchShapes, ...projections],
    [isProjecting, projections, sketchShapes],
  );
  const fillets = useMemo(
    () => getFillets({ constraints, shapes }),
    [constraints, shapes],
  );
  // Changing tool gives up the shape being drawn
  const points = plane && clicks?.tool === sketchTool ? clicks.points : [];
  const isDrawing = points.length > 0;
  const pendingShapes = cursor
    ? getPendingShapes([...points, cursor])
    : NO_SHAPES;
  const pendingSize = cursor && getPendingSize(cursor);
  // The sizes of a shape replace its labels
  const labelledShapes = shapes.filter(
    (_, index) =>
      (drag?.entity?.shape === index ||
        selectedEntities.some(
          ({ kind, shape }) => kind === 'shape' && shape === index,
        )) &&
      !constraints.some(
        (constraint) =>
          constraint.type === 'size' &&
          !isFillet(constraint) &&
          constraint.entities.some(({ shape }) => shape === index),
      ),
  );

  useKeyMap(
    {
      'Backspace,CtrlCmd+Z': () => setPoints(points.slice(0, -1)),
      // The sketch is not finished while a shape is being drawn
      Enter: () => (sketchTool === 'spline' ? finishSpline(points) : false),
      Escape: () => setPoints([]),
    },
    active && isDrawing,
    2,
  );

  const getLook = useMemo(() => {
    const { isDefined } = analyseSketch(shapes, constraints);
    const constraint = constraints.at(
      selectedConstraintIndex ?? constraints.length,
    );
    const selectedFillet = fillets.find(({ size }) => size === constraint);
    const selected = [
      ...selectedEntities,
      ...(selectedFillet ? [selectedFillet] : (constraint?.entities ?? [])),
    ];
    return (part: SketchPart): SketchLook => {
      if (hovered && isPartOf(part, hovered)) {
        return 'hovered';
      }
      if (selected.some((other) => isPartOf(part, other))) {
        return 'selected';
      }
      const entities = 'size' in part ? part.lines : [part];

      if (entities.some(({ shape }) => shape >= 0 && shapes[shape].source)) {
        return 'projected';
      }
      return entities.every(isDefined) ? 'defined' : 'default';
    };
  }, [
    constraints,
    fillets,
    hovered,
    selectedConstraintIndex,
    selectedEntities,
    shapes,
  ]);

  function addPoint(point: Point2): void {
    if (!isDrawing) {
      setPoints([point]);
    } else if (sketchTool === 'arc' && points.length === 1) {
      if (getDistance(points[0], point) > 0) {
        setPoints([...points, point]);
      }
    } else if (sketchTool === 'spline') {
      addSplinePoint(point);
    } else if (isDrawingTool(sketchTool)) {
      const clickedPoints = [...points, point];
      const shape = createShape(sketchTool, clickedPoints, tracedPicture);

      if (shape) {
        addShape(shape, clickedPoints);
        setPoints([]);
      }
    }
  }

  /** Clicking the last point again finishes it, and clicking the first one closes it. */
  function addSplinePoint(point: Point2): void {
    if (isSamePoint(point, points.at(-1)!)) {
      finishSpline(points);
    } else if (canClose(points) && isSamePoint(point, points[0])) {
      finishSpline([...points, point]);
    } else if (!points.some((other) => isSamePoint(other, point))) {
      setPoints([...points, point]);
    }
  }

  function canPick(part: SketchPart, candidates: SketchShape[]): boolean {
    if ('size' in part) {
      return (
        sketchTool === 'fillet' ||
        sketchTool === 'select' ||
        (sketchTool === 'size' && selectedEntities.length === 0)
      );
    }
    // The edges of a picture are its frame, which stays a rectangle
    const canChange =
      part.shape >= 0 &&
      !candidates[part.shape].source &&
      candidates[part.shape].type !== 'picture';

    switch (sketchTool) {
      case 'fillet':
        return part.kind === 'point'
          ? findCorner(candidates, part) !== undefined
          : canChange && getEntityType(candidates, part) === 'line';
      case 'size':
        return getEntityType(candidates, part) !== 'spline';
      case 'trim':
        return part.kind === 'edge' && canChange;
      default:
        // The constraints only pick what they can apply to, given what is selected
        return (
          !isConstraintType(sketchTool) ||
          canConstrain(sketchTool, [...selectedEntities, part], candidates)
        );
    }
  }

  /** Without anything under the pointer, starts again. */
  function constrainAt(
    type: ConstraintType,
    entity: SketchEntity | undefined,
  ): void {
    if (entity) {
      selectEntity(entity);
      addConstraint(type);
    } else {
      selectNothing();
    }
  }

  function dragTo(point: Point2, startDistance: number): void {
    if (
      !scene ||
      !drag?.entity ||
      drag.entity.shape === ORIGIN.shape ||
      (!drag.hasMoved &&
        getDistance(point, drag.start) < startDistance * scene.unitsPerPixel)
    ) {
      return;
    }
    // The corner of a fillet is not under the pointer
    const [x, y] = drag.fillet?.corner ?? drag.start;
    const target: Point2 = [
      x + point[0] - drag.start[0],
      y + point[1] - drag.start[1],
    ];
    const position = snap(target, [], scene.gridStep, 0);

    if (getDistance(position, drag.position) === 0) {
      return;
    }
    const wishes = [
      createDragEquation(drag.shapes, drag.entity, drag.position, position),
    ];
    const anchors = createAnchorEquations(drag.shapes, drag.entity);
    const newShapes =
      solveSketch(drag.shapes, [...constraints, ...anchors], wishes) ??
      (anchors.length > 0
        ? solveSketch(drag.shapes, constraints, wishes)
        : undefined);

    if (newShapes) {
      setLastDrag({ ...drag, hasMoved: true, position, shapes: newShapes });
    }
  }

  /**
   * What is under the pointer: a point, an edge or a fillet, otherwise a whole
   * shape to select, or an edge of a body to measure from.
   */
  function findAt(
    event: PointerEvent,
    point: Point2,
  ): { part?: SketchPart; projection?: SketchShape } {
    const tolerance = getTolerance(event, SNAP_TOLERANCE_PX);
    const part = findPart(sketchShapes, point, tolerance);

    if (part || sketchTool === 'fillet' || sketchTool === 'trim') {
      return { part };
    }
    if (sketchTool === 'select') {
      const shape = findShapeAt(sketchShapes, point);

      return shape >= 0 ? { part: { index: 0, kind: 'shape', shape } } : {};
    }
    const edge =
      plane && scene?.pickProjections(event, plane, 'edge')?.shapes.at(0);
    const edgePart =
      edge && findPart([...sketchShapes, edge], point, tolerance);

    return edgePart ? { part: edgePart, projection: edge } : {};
  }

  function findPart(
    candidates: SketchShape[],
    point: Point2,
    tolerance = SNAP_TOLERANCE_PX,
  ): SketchPart | undefined {
    return (
      scene &&
      findPartAt(
        candidates,
        fillets,
        point,
        tolerance * scene.unitsPerPixel,
        (part) => canPick(part, candidates),
      )
    );
  }

  function finishSpline(clickedPoints: Point2[]): void {
    const shape = createShape('spline', clickedPoints);

    if (shape) {
      addShape(shape, clickedPoints);
      setPoints([]);
    } else {
      useCADStore.setState({
        message: 'A spline needs at least three points.',
      });
    }
  }

  function getPendingShapes(clickedPoints: Point2[]): SketchShape[] {
    if (isProjecting) {
      return projections;
    }
    if (sketchTool === 'trim' && cursor) {
      const edge = findPart(sketchShapes, cursor);

      if (
        !edge ||
        'size' in edge ||
        getEntityType(sketchShapes, edge) === 'spline'
      ) {
        return NO_SHAPES;
      }
      const part = getTrimmedPart(sketchShapes, edge, cursor);

      return [
        part.type === 'line'
          ? {
              ...part,
              points: getShortenedEnds(part.points, edge, fillets),
            }
          : part,
      ];
    }
    if (!isDrawing || !isDrawingTool(sketchTool)) {
      return NO_SHAPES;
    }
    const shape =
      createShape(sketchTool, clickedPoints, tracedPicture) ??
      // An arc and a spline are straight until their third point
      (sketchTool === 'arc' || sketchTool === 'spline'
        ? createShape('line', clickedPoints)
        : undefined);

    return shape ? [shape] : NO_SHAPES;
  }

  function getPendingSize(label: Point2): SketchSize | undefined {
    const entities = getSizeEntities(shapes, selectedEntities);

    return sketchTool === 'size' && entities
      ? createSize(shapes, entities, label)
      : undefined;
  }

  /** Position of the pointer, on what is close to it when drawing. */
  function getPoint(event: PointerEvent): Point2 | undefined {
    const point = scene && plane && scene.getPlanePoint(event, plane);

    if (!point || !isDrawingTool(sketchTool)) {
      return point;
    }
    return snap(
      point,
      [
        ...points,
        ...getVisiblePoints(shapes, fillets).map((entity) =>
          getPosition(shapes, entity),
        ),
      ],
      scene.gridStep,
      getTolerance(event, SNAP_TOLERANCE_PX) * scene.unitsPerPixel,
      sketchTool === 'line' ? points.at(-1) : undefined,
    );
  }

  /** Another line, point or circle can still be measured with the first one. */
  function measureAt(entity: SketchEntity | undefined, point: Point2): void {
    // A finger gets there without moving first
    const newSize = getPendingSize(point);
    const { entities = [] } = newSize ?? {};

    if (
      newSize &&
      (!entity || entities.length > 1 || isSameEntity(entity, entities[0]))
    ) {
      useCADStore.setState({
        editedSize: { index: constraints.length, size: newSize },
        selectedEntities: [],
      });
    } else if (entity) {
      selectEntity(entity);
    }
  }

  function projectAt(event: PointerEvent): void {
    const found = plane && scene?.pickProjections(event, plane, 'all');

    if (!found) {
      return;
    }
    addProjections(found.shapes);

    if (!found.areAllDrawn) {
      useCADStore.setState({
        message:
          found.shapes.length > 0
            ? 'Some edges of this face cannot be drawn on the plane of the sketch.'
            : 'This cannot be drawn on the plane of the sketch.',
      });
    }
  }

  /**
   * Rounds the clicked corner, or the one of the two clicked lines. When a fillet
   * already links them, the second line only takes the place of the first one.
   */
  function roundAt(entity: SketchEntity | undefined): void {
    const [firstLine] = selectedEntities as [SketchEntity?];
    const lines = entity && firstLine ? [firstLine, entity] : [];

    if (!scene || !entity) {
      selectNothing();
    } else if (entity.kind === 'point') {
      addFillet([entity], FILLET_LABEL_DISTANCE_PX * scene.unitsPerPixel);
    } else if (!firstLine || isSameEntity(firstLine, entity)) {
      selectEntity(entity);
    } else if (
      fillets.some((fillet) =>
        lines.every((line) =>
          fillet.lines.some((other) => isSameEntity(other, line)),
        ),
      )
    ) {
      selectNothing();
      selectEntity(entity);
    } else {
      addFillet(lines, FILLET_LABEL_DISTANCE_PX * scene.unitsPerPixel);
    }
  }

  function setPoints(newPoints: Point2[]): void {
    setClicks({ points: newPoints, tool: sketchTool });
  }

  function showProjections(newProjections: SketchShape[] = NO_SHAPES): void {
    if (JSON.stringify(newProjections) !== JSON.stringify(projections)) {
      setLastProjections({ shapes: newProjections, tool: sketchTool });
    }
  }

  return {
    cursor: plane && cursor,
    fillets,
    getLook,
    labelledShapes:
      isProjecting || sketchTool === 'trim'
        ? NO_SHAPES
        : [...labelledShapes, ...pendingShapes],
    movePointer: (event) => {
      const point = getPoint(event);
      setCursor(point);
      setIsFinger(isTouch(event));

      if (point && drag) {
        dragTo(point, getTolerance(event, DRAG_START_PX));
      } else if (isProjecting) {
        const found = plane && scene?.pickProjections(event, plane, 'all');

        setHovered(undefined);
        showProjections(
          found?.shapes.map((shape) => ({ ...shape, isDrawn: true })),
        );
      } else {
        const found =
          point && !isDrawingTool(sketchTool) ? findAt(event, point) : {};
        // Only the part to trim stands out
        setHovered(sketchTool === 'trim' ? undefined : found.part);
        showProjections(found.projection && [found.projection]);
      }
    },
    pendingPoints: isFinger || sketchTool === 'spline' ? points : [],
    pendingShapes,
    pendingSize,
    pressPointer: (event) => {
      const point = getPoint(event);

      // The first press only leaves the field of the size, except to round several corners
      if (!point || !scene || (editedSize && sketchTool !== 'fillet')) {
        return;
      }
      setCursor(point);
      setIsFinger(isTouch(event));

      if (isDrawingTool(sketchTool)) {
        addPoint(point);
        return;
      }
      if (isProjecting) {
        projectAt(event);
        return;
      }
      const { part, projection: edge } = findAt(event, point);

      if (edge && sketch) {
        setLastProjections(undefined);
        updateDraft({ ...sketch, shapes: [...sketchShapes, edge] }, true);
      }
      const fillet = part && 'size' in part ? part : undefined;
      const entity = part && 'size' in part ? part.size.entities[0] : part;

      if (sketchTool === 'select') {
        setLastDrag({
          entity,
          fillet,
          hasMoved: false,
          position: snap(point, [], scene.gridStep, 0),
          shapes: sketchShapes,
          source: sketch?.shapes,
          start: point,
        });
      } else if (fillet) {
        selectConstraint(
          constraints.indexOf(fillet.size),
          sketchTool === 'size',
        );
      } else if (sketchTool === 'size') {
        measureAt(entity, point);
      } else if (sketchTool === 'fillet') {
        roundAt(entity);
      } else if (sketchTool === 'trim') {
        if (entity) {
          trimEdge(entity, point);
        }
      } else if (isConstraintType(sketchTool)) {
        constrainAt(sketchTool, entity);
      }
    },
    releasePointer: (event, isTap) => {
      const point = getPoint(event);

      // Nothing is under a finger once it is lifted
      if (isTouch(event)) {
        setHovered(undefined);
        setLastProjections(undefined);

        if (sketchTool === 'trim') {
          setCursor(undefined);
        }
      }
      if (drag) {
        setLastDrag(undefined);

        if (drag.hasMoved) {
          updateSketch({ shapes: drag.shapes });
        } else if (drag.fillet) {
          selectConstraint(constraints.indexOf(drag.fillet.size), false);
        } else if (drag.entity) {
          selectEntity(drag.entity);
        } else {
          selectNothing();
        }
      } else if (
        // A shape can also be drawn by dragging
        point &&
        !isTap &&
        sketchTool !== 'spline' &&
        points.length === 1 &&
        getDistance(points[0], point) > 0
      ) {
        addPoint(point);
      }
    },
    saveDrawing: () => () => {
      setClicks(clicks);
      setCursor(undefined);
      setHovered(undefined);
      setLastDrag(undefined);
      setLastProjections(undefined);
    },
    shapes,
  };
}
