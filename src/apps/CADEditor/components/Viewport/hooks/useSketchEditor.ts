import { useState } from 'preact/hooks';

import { useKeyMap } from '@/platform/hooks/useKeyMap';

import { updateSketchShapes } from '../../../store/actions';
import { useCADStore } from '../../../store/useCADStore';
import { type Point2, type SketchShape } from '../../../types/Feature';
import { type Plane } from '../../../types/Model';
import { type Scene3D } from '../helpers/Scene3D';
import {
  createShape,
  findShapeAt,
  getDistance,
  snap,
} from '../helpers/sketchShapes';

const NO_SHAPES: SketchShape[] = [];
const SNAP_TOLERANCE_PX = 9;

/** Draws on the plane of the edited sketch, by clicking points or by dragging. */
export function useSketchEditor(
  scene: Scene3D | undefined,
  plane: Plane | undefined,
  active: boolean,
): {
  cursor: Point2 | undefined;
  movePointer: (event: PointerEvent) => void;
  pendingShape: SketchShape | undefined;
  pressPointer: (event: PointerEvent) => void;
  releasePointer: (event: PointerEvent) => void;
} {
  const shapes = useCADStore(({ draft }) =>
    draft?.present.type === 'sketch' ? draft.present.shapes : NO_SHAPES,
  );
  const sketchTool = useCADStore((state) => state.sketchTool);
  const [cursor, setCursor] = useState<Point2>();
  const [clicks, setClicks] = useState<{ points: Point2[]; tool: string }>();

  // Changing tool gives up the shape being drawn
  const points = plane && clicks?.tool === sketchTool ? clicks.points : [];
  const isDrawing = points.length > 0;
  const pendingShape =
    sketchTool !== 'select' && isDrawing && cursor
      ? createShape(sketchTool, [...points, cursor])
      : undefined;

  useKeyMap(
    {
      'Backspace,CtrlCmd+Z': () => setPoints(points.slice(0, -1)),
      Enter: () => addShape(createShape('polyline', points)),
      Escape: () => setPoints([]),
    },
    active && isDrawing,
    2,
  );

  function addPoint(point: Point2): void {
    if (sketchTool === 'select') {
      const index = findShapeAt(shapes, point);
      useCADStore.setState({
        selectedShapeIndex: index >= 0 ? index : undefined,
      });
      return;
    }
    const isClosing = points.length > 2 && getDistance(points[0], point) < 1e-6;

    if (sketchTool === 'polyline') {
      if (isClosing) {
        addShape(createShape(sketchTool, points));
      } else if (!isDrawing || getDistance(points.at(-1)!, point) > 1e-6) {
        setPoints([...points, point]);
      }
    } else if (isDrawing) {
      addShape(createShape(sketchTool, [...points, point]));
    } else {
      setPoints([point]);
    }
  }

  function addShape(shape: SketchShape | undefined): void {
    if (shape && (shape.type !== 'polyline' || shape.points.length > 2)) {
      updateSketchShapes([...shapes, shape], shapes.length);
      setPoints([]);
    }
  }

  function getPoint(event: PointerEvent): Point2 | undefined {
    const point = scene && plane && scene.getPlanePoint(event, plane);

    if (!point || sketchTool === 'select') {
      return point;
    }
    return snap(
      point,
      isDrawing ? [...shapes, { points, type: 'polyline' }] : shapes,
      scene.gridStep,
      SNAP_TOLERANCE_PX * scene.unitsPerPixel,
    );
  }

  function setPoints(newPoints: Point2[]): void {
    setClicks({ points: newPoints, tool: sketchTool });
  }

  return {
    cursor: plane && cursor,
    movePointer: (event) => setCursor(getPoint(event)),
    pendingShape,
    pressPointer: (event) => {
      const point = getPoint(event);

      if (point) {
        setCursor(point);
        addPoint(point);
      }
    },
    releasePointer: (event) => {
      const point = getPoint(event);

      // A rectangle or a circle can also be drawn by dragging
      if (
        point &&
        points.length === 1 &&
        sketchTool !== 'polyline' &&
        getDistance(points[0], point) > 0
      ) {
        addPoint(point);
      }
    },
  };
}
