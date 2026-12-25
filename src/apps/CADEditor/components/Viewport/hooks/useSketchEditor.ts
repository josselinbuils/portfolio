import { useMemo, useState } from 'preact/hooks';

import { useKeyMap } from '@/platform/hooks/useKeyMap';

import {
  addConstraint,
  addFillet,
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
  findEntityAt,
  getDistance,
  getDistanceTo,
  getEntityType,
  getPoints,
  isSameEntity,
  ORIGIN,
} from '../../../utils/sketchEntities';
import {
  type Fillet,
  findFilletAt,
  getFillets,
  isPartOf,
  type SketchPart,
} from '../../../utils/sketchFillets';
import { createSize, isFillet } from '../../../utils/sketchSizes';
import {
  analyseSketch,
  createDragEquation,
  solveSketch,
} from '../../../utils/sketchSolver';
import { getTrimmedPart } from '../../../utils/trimSketch';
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
  /** Shapes being drawn, or what a click would trim. */
  pendingShapes: SketchShape[];
  /** Size being placed. */
  pendingSize: SketchSize | undefined;
  pressPointer: (event: PointerEvent) => void;
  releasePointer: (event: PointerEvent) => void;
  /** Shapes of the sketch, as they are while one of them is dragged. */
  shapes: SketchShape[];
};

type Drag = {
  entity: SketchEntity | undefined;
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
  const { editedSize, selectedConstraintIndex, selectedEntities, sketchTool } =
    useCADStore();
  const [cursor, setCursor] = useState<Point2>();
  const [clicks, setClicks] = useState<{ points: Point2[]; tool: string }>();
  const [lastDrag, setLastDrag] = useState<Drag>();
  const [hovered, setHovered] = useState<SketchPart>();
  /** Edge of a body under the pointer, not yet in the sketch. */
  const [projection, setProjection] = useState<SketchShape>();

  const { constraints = NO_CONSTRAINTS } = sketch ?? {};
  // Any other change of the sketch gives up the drag
  const drag = lastDrag?.source === sketch?.shapes ? lastDrag : undefined;
  const sketchShapes = drag?.shapes ?? sketch?.shapes ?? NO_SHAPES;
  const shapes = useMemo(
    () => (projection ? [...sketchShapes, projection] : sketchShapes),
    [projection, sketchShapes],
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
  const pendingSize = getPendingSize();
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
      Enter: () => finishShape(createShape('polyline', points), points),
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
    if (sketchTool === 'polyline') {
      if (points.every((other) => getDistance(other, point) > 0)) {
        setPoints([...points, point]);
      } else if (isOnFirstPoint(point)) {
        finishShape(createShape(sketchTool, points), points);
      }
    } else if (!isDrawing) {
      setPoints([point]);
    } else if (sketchTool === 'arc' && points.length === 1) {
      if (getDistance(points[0], point) > 0) {
        setPoints([...points, point]);
      }
    } else if (isDrawingTool(sketchTool)) {
      const clickedPoints = [...points, point];
      finishShape(createShape(sketchTool, clickedPoints), clickedPoints);
    }
  }

  function canPick(entity: SketchEntity, candidates: SketchShape[]): boolean {
    const isDrawn = entity.shape >= 0 && !candidates[entity.shape].source;

    switch (sketchTool) {
      case 'fillet':
        return entity.kind === 'point'
          ? selectedEntities.length === 0 &&
              findCorner(candidates, entity) !== undefined
          : isDrawn && getEntityType(candidates, entity) === 'line';
      case 'trim':
        return entity.kind === 'edge' && isDrawn;
      default:
        // The constraints only pick what they can apply to, given what is selected
        return (
          !isConstraintType(sketchTool) ||
          canConstrain(sketchTool, [...selectedEntities, entity], candidates)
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

  function dragTo(point: Point2): void {
    if (
      !scene ||
      !drag?.entity ||
      drag.entity.shape === ORIGIN.shape ||
      (!drag.hasMoved &&
        getDistance(point, drag.start) < DRAG_START_PX * scene.unitsPerPixel)
    ) {
      return;
    }
    const position = snap(point, [], scene.gridStep, 0);

    if (getDistance(position, drag.position) === 0) {
      return;
    }
    const newShapes = solveSketch(drag.shapes, constraints, [
      createDragEquation(drag.shapes, drag.entity, drag.position, position),
    ]);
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
  ): { entity?: SketchEntity; fillet?: Fillet; projection?: SketchShape } {
    const entity = findEntity(sketchShapes, point);
    const fillet =
      scene &&
      (sketchTool === 'select' ||
        (sketchTool === 'fillet' && selectedEntities.length === 0))
        ? findFilletAt(
            fillets,
            point,
            entity
              ? getDistanceTo(sketchShapes, entity, point)
              : SNAP_TOLERANCE_PX * scene.unitsPerPixel,
          )
        : undefined;

    if (fillet) {
      return { fillet };
    }

    if (entity || sketchTool === 'fillet' || sketchTool === 'trim') {
      return { entity };
    }
    if (sketchTool === 'select') {
      const shape = findShapeAt(sketchShapes, point);

      return shape >= 0 ? { entity: { index: 0, kind: 'shape', shape } } : {};
    }
    const edge = plane && scene?.pickProjection(event, plane);
    const edgeEntity = edge && findEntity([...sketchShapes, edge], point);

    return edgeEntity ? { entity: edgeEntity, projection: edge } : {};
  }

  function findEntity(
    candidates: SketchShape[],
    point: Point2,
  ): SketchEntity | undefined {
    return (
      scene &&
      findEntityAt(
        candidates,
        point,
        SNAP_TOLERANCE_PX * scene.unitsPerPixel,
        (entity) => canPick(entity, candidates),
      )
    );
  }

  function finishShape(
    shape: SketchShape | undefined,
    clickedPoints: Point2[],
  ): void {
    if (shape && (shape.type !== 'polyline' || shape.points.length > 2)) {
      addShape(shape, clickedPoints);
      setPoints([]);
    }
  }

  /** A polyline is only closed once the pointer is back on its first point. */
  function getPendingShapes(clickedPoints: Point2[]): SketchShape[] {
    if (sketchTool === 'trim' && cursor) {
      const edge = findEntity(sketchShapes, cursor);

      return edge ? [getTrimmedPart(sketchShapes, edge, cursor)] : NO_SHAPES;
    }
    if (!isDrawing || !isDrawingTool(sketchTool)) {
      return NO_SHAPES;
    }
    if (sketchTool === 'polyline' && !isOnFirstPoint(cursor)) {
      return clickedPoints
        .slice(1)
        .flatMap(
          (point, index) =>
            createShape('line', [clickedPoints[index], point]) ?? [],
        );
    }
    const shape =
      createShape(
        sketchTool,
        sketchTool === 'polyline' ? points : clickedPoints,
      ) ??
      // An arc is straight until its third point
      (sketchTool === 'arc' ? createShape('line', clickedPoints) : undefined);

    return shape ? [shape] : NO_SHAPES;
  }

  function getPendingSize(): SketchSize | undefined {
    const entities = getSizeEntities(shapes, selectedEntities);

    return sketchTool === 'size' && entities && cursor
      ? createSize(shapes, entities, cursor)
      : undefined;
  }

  function isOnFirstPoint(point: Point2 | undefined): boolean {
    return (
      point !== undefined &&
      points.length > 2 &&
      getDistance(point, points[0]) === 0
    );
  }

  /** Position of the pointer, on what is close to it when drawing. */
  function getPoint(event: PointerEvent): Point2 | undefined {
    const point = scene && plane && scene.getPlanePoint(event, plane);

    if (!point || !isDrawingTool(sketchTool)) {
      return point;
    }
    return snap(
      point,
      [...points, ...shapes.flatMap(getPoints)],
      scene.gridStep,
      SNAP_TOLERANCE_PX * scene.unitsPerPixel,
      sketchTool === 'line' || sketchTool === 'polyline'
        ? points.at(-1)
        : undefined,
    );
  }

  /** Another line, point or circle can still be measured with the first one. */
  function measureAt(entity: SketchEntity | undefined): void {
    const { entities = [] } = pendingSize ?? {};

    if (
      pendingSize &&
      (!entity || entities.length > 1 || isSameEntity(entity, entities[0]))
    ) {
      useCADStore.setState({
        editedSize: { index: constraints.length, size: pendingSize },
        selectedEntities: [],
      });
    } else if (entity) {
      selectEntity(entity);
    }
  }

  /** Rounds the clicked corner, or the one of the two clicked lines. */
  function roundAt(entity: SketchEntity | undefined): void {
    const [firstLine] = selectedEntities as [SketchEntity?];

    if (!scene || !entity) {
      selectNothing();
    } else if (
      entity.kind === 'edge' &&
      (!firstLine || isSameEntity(firstLine, entity))
    ) {
      selectEntity(entity);
    } else {
      addFillet(
        firstLine ? [firstLine, entity] : [entity],
        FILLET_LABEL_DISTANCE_PX * scene.unitsPerPixel,
      );
    }
  }

  function setPoints(newPoints: Point2[]): void {
    setClicks({ points: newPoints, tool: sketchTool });
  }

  return {
    cursor: plane && cursor,
    fillets,
    getLook,
    labelledShapes:
      sketchTool === 'trim' ? NO_SHAPES : [...labelledShapes, ...pendingShapes],
    movePointer: (event) => {
      const point = getPoint(event);
      setCursor(point);

      if (point && drag) {
        dragTo(point);
      } else {
        const found =
          point && !isDrawingTool(sketchTool) ? findAt(event, point) : {};
        // Only the part to trim stands out
        setHovered(
          sketchTool === 'trim' ? undefined : (found.fillet ?? found.entity),
        );

        if (JSON.stringify(found.projection) !== JSON.stringify(projection)) {
          setProjection(found.projection);
        }
      }
    },
    pendingShapes,
    pendingSize,
    pressPointer: (event) => {
      const point = getPoint(event);

      // The first press only leaves the field of the size, except to round several corners
      if (!point || !scene || (editedSize && sketchTool !== 'fillet')) {
        return;
      }
      setCursor(point);

      if (isDrawingTool(sketchTool)) {
        addPoint(point);
        return;
      }
      const found = findAt(event, point);

      if (found.projection && sketch) {
        const newShapes = [...sketchShapes, found.projection];
        setProjection(undefined);
        updateDraft({ ...sketch, shapes: newShapes }, true);
      }
      if (found.fillet) {
        selectConstraint(constraints.indexOf(found.fillet.size), false);
      } else if (sketchTool === 'select') {
        setLastDrag({
          entity: found.entity,
          hasMoved: false,
          position: snap(point, [], scene.gridStep, 0),
          shapes: sketchShapes,
          source: sketch?.shapes,
          start: point,
        });
      } else if (sketchTool === 'size') {
        measureAt(found.entity);
      } else if (sketchTool === 'fillet') {
        roundAt(found.entity);
      } else if (sketchTool === 'trim') {
        if (found.entity) {
          trimEdge(found.entity, point);
        }
      } else {
        constrainAt(sketchTool, found.entity);
      }
    },
    releasePointer: (event) => {
      const point = getPoint(event);

      if (drag) {
        setLastDrag(undefined);

        if (drag.hasMoved) {
          updateSketch({ shapes: drag.shapes });
        } else if (drag.entity) {
          selectEntity(drag.entity);
        } else {
          selectNothing();
        }
      } else if (
        // Anything but a polyline can also be drawn by dragging
        point &&
        points.length === 1 &&
        sketchTool !== 'polyline' &&
        getDistance(points[0], point) > 0
      ) {
        addPoint(point);
      }
    },
    shapes,
  };
}
