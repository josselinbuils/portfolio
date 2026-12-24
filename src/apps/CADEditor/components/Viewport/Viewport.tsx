import { faBorderAll } from '@fortawesome/free-solid-svg-icons/faBorderAll';
import { faCube } from '@fortawesome/free-solid-svg-icons/faCube';
import { faExpand } from '@fortawesome/free-solid-svg-icons/faExpand';
import { faHouse } from '@fortawesome/free-solid-svg-icons/faHouse';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';
import { Spinner } from '@/platform/components/Spinner/Spinner';
import { MouseButton } from '@/platform/constants';
import { useKeyMap } from '@/platform/hooks/useKeyMap';

import { rebuild, selectItem, startSketch } from '../../store/actions';
import { type SketchTool, useCADStore } from '../../store/useCADStore';
import { type Plane } from '../../types/Model';
import { applyDraft, isVisible } from '../../utils/features';
import { ignoreTyping } from '../../utils/ignoreTyping';
import { resolveEdge } from '../../utils/topologyRefs';
import { SketchLabels } from './components/SketchLabels';
import { ViewCube } from './components/ViewCube';
import { type Highlight, type PickResult, Scene3D } from './helpers/Scene3D';
import { useSketchEditor } from './hooks/useSketchEditor';
import classes from './Viewport.module.css';

const CLICK_TOLERANCE_PX = 4;

const SKETCH_HINTS: Record<SketchTool, string> = {
  circle: 'Click the center, then the edge of the circle',
  polyline: 'Click each point, then the first one again to close the shape',
  rectangle: 'Click two opposite corners',
  select: 'Click a shape to change its dimensions',
};

export type ViewportProps = { active: boolean };

export const Viewport: FunctionComponent<ViewportProps> = ({ active }) => {
  const {
    draft,
    history,
    isBusy,
    isPickingPlane,
    isSelectingBodies,
    isWireframe,
    model,
    selectedShapeIndex,
    selection,
    sketchTool,
    toggledIds,
  } = useCADStore();
  const [scene, setScene] = useState<Scene3D>();
  const [hasFailed, setHasFailed] = useState(false);
  const [hovered, setHovered] = useState<PickResult>();
  const pressRef = useRef({ x: 0, y: 0 });

  const feature = draft?.present;
  const features = useMemo(
    () => applyDraft(history.present, feature),
    [feature, history],
  );
  const isLoaded = model !== undefined;
  // Another one means that a document or a first body has just appeared
  const firstBodyId = model?.bodies.at(0)?.id;
  const isPickingEdges = feature !== undefined && 'edges' in feature;
  const sketchId = feature?.type === 'sketch' ? feature.id : undefined;

  // Keeps the same object as long as the plane does not change
  const planeJson = sketchId && JSON.stringify(model?.sketchPlanes[sketchId]);
  const sketchPlane = useMemo(
    () => (planeJson ? (JSON.parse(planeJson) as Plane) : undefined),
    [planeJson],
  );
  const { cursor, movePointer, pendingShape, pressPointer, releasePointer } =
    useSketchEditor(scene, sketchPlane, active);

  const attachScene = useCallback((container: HTMLDivElement | null) => {
    if (!container) {
      return;
    }
    try {
      const newScene = new Scene3D(container);
      setScene(newScene);

      return () => newScene.dispose();
    } catch (error) {
      console.error(error);
      setHasFailed(true);
    }
  }, []);

  const sketches = useMemo(
    () => [
      ...features.flatMap((item) => {
        const plane = model?.sketchPlanes[item.id];

        return item.type === 'sketch' &&
          plane &&
          item.id !== sketchId &&
          isVisible(features, toggledIds, item.id)
          ? [{ plane, shapes: item.shapes }]
          : [];
      }),
      ...(feature?.type === 'sketch' && sketchPlane
        ? [
            {
              plane: sketchPlane,
              selectedIndex: selectedShapeIndex,
              shapes: feature.shapes,
            },
          ]
        : []),
      ...(pendingShape && sketchPlane
        ? [{ plane: sketchPlane, selectedIndex: 0, shapes: [pendingShape] }]
        : []),
    ],
    [
      feature,
      features,
      model,
      pendingShape,
      selectedShapeIndex,
      sketchId,
      sketchPlane,
      toggledIds,
    ],
  );

  useEffect(() => {
    scene?.setBodies(
      (model?.bodies ?? [])
        .map((body, index) => ({ body, index }))
        .filter(({ body }) => isVisible(features, toggledIds, body.id)),
      model?.pickableBodies ?? [],
      isWireframe,
    );
  }, [features, isWireframe, model, scene, toggledIds]);

  useEffect(() => scene?.setSketches(sketches), [scene, sketches]);

  useEffect(
    () => scene?.setBasePlanesVisible(isPickingPlane),
    [isPickingPlane, scene],
  );

  useEffect(() => {
    if (scene && isLoaded) {
      scene.setSketchPlane(sketchPlane);

      if (sketchPlane) {
        scene.fit(sketchPlane.normal, sketchPlane);
      } else {
        scene.goHome();
      }
    }
  }, [firstBodyId, isLoaded, scene, sketchPlane]);

  useEffect(() => {
    const bodies = model?.pickableBodies ?? model?.bodies ?? [];
    const items: Highlight['item'][] = [...selection];

    if (feature && 'edges' in feature) {
      feature.edges.forEach((ref) => {
        const body = bodies.find(({ id }) => id === ref.bodyId);
        const edge = body && resolveEdge(ref, body);

        if (edge) {
          const index = body.edges.indexOf(edge);
          items.push({ bodyId: ref.bodyId, index, kind: 'edge' });
        }
      });
    }
    const highlights = items.map((item) => ({ isHovered: false, item }));

    scene?.setHighlights(
      hovered && hovered.kind !== 'plane'
        ? [...highlights, { isHovered: true, item: hovered }]
        : highlights,
      bodies,
      hovered?.kind === 'plane' ? hovered.plane : undefined,
    );
  }, [feature, hovered, model, scene, selection]);

  useKeyMap(
    {
      0: ignoreTyping(() => scene?.goHome()),
      1: ignoreTyping(() => scene?.fit([0, -1, 0])),
      2: ignoreTyping(() => scene?.fit([0, 0, 1])),
      3: ignoreTyping(() => scene?.fit([1, 0, 0])),
      A: ignoreTyping(() => scene?.fit()),
      W: ignoreTyping(toggleWireframe),
    },
    active,
  );

  function getHint(): string | undefined {
    if (sketchPlane) {
      return SKETCH_HINTS[sketchTool];
    }
    if (isPickingPlane) {
      return 'Pick a plane or a flat face to draw on';
    }
    if (isPickingEdges) {
      return 'Click the edges to modify';
    }
    if (features.length === 0) {
      return 'Start with a box or a sketch, or import a STEP or STL file';
    }
  }

  function handlePointerMove(event: PointerEvent): void {
    if (sketchPlane) {
      movePointer(event);
    } else if (event.buttons === 0) {
      const result = pick(event);

      if (JSON.stringify(result) !== JSON.stringify(hovered)) {
        setHovered(result);
      }
    }
  }

  function handlePointerUp(event: PointerEvent): void {
    if (event.button !== MouseButton.Left) {
      return;
    }
    if (sketchPlane) {
      releasePointer(event);
      return;
    }
    const { x, y } = pressRef.current;
    const isClick =
      Math.hypot(event.clientX - x, event.clientY - y) < CLICK_TOLERANCE_PX;

    if (isClick) {
      const result = pick(event);

      if (isPickingPlane) {
        if (result) {
          startSketch(result.kind === 'plane' ? result.plane : result);
        }
      } else if (result?.kind !== 'plane') {
        selectItem(result, event.ctrlKey || event.metaKey || event.shiftKey);
      }
      setHovered(undefined);
    }
  }

  function pick(event: PointerEvent): PickResult | undefined {
    if (isPickingPlane) {
      return scene?.pick(event, 'plane');
    }
    if (isPickingEdges) {
      return scene?.pick(event, 'edge');
    }
    return scene?.pick(
      event,
      isSelectingBodies || feature?.type === 'move' ? 'body' : 'all',
    );
  }

  const hint = getHint();

  return (
    <div className={classes.viewport}>
      <div
        className={cn(classes.canvas, { [classes.drawing]: sketchPlane })}
        onContextMenu={(event) => event.preventDefault()}
        onPointerDown={(event) => {
          pressRef.current = { x: event.clientX, y: event.clientY };

          if (sketchPlane && event.button === MouseButton.Left) {
            pressPointer(event);
          }
        }}
        onPointerLeave={() => setHovered(undefined)}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        ref={attachScene}
      />
      {scene && <ViewCube scene={scene} />}
      {scene && sketchPlane && feature?.type === 'sketch' && (
        <SketchLabels
          plane={sketchPlane}
          scene={scene}
          shapes={
            pendingShape ? [...feature.shapes, pendingShape] : feature.shapes
          }
        />
      )}
      <div aria-label="View" className={classes.navigation} role="toolbar">
        <button
          onClick={() => scene?.goHome()}
          title="Default view (0)"
          type="button"
        >
          <FontAwesomeIcon icon={faHouse} />
        </button>
        <button
          onClick={() => scene?.fit()}
          title="Fit to the screen (A)"
          type="button"
        >
          <FontAwesomeIcon icon={faExpand} />
        </button>
        <button
          aria-pressed={isWireframe}
          onClick={toggleWireframe}
          title="Wireframe (W)"
          type="button"
        >
          <FontAwesomeIcon icon={faBorderAll} />
        </button>
        <button
          aria-pressed={isSelectingBodies}
          onClick={() =>
            useCADStore.setState({
              isSelectingBodies: !isSelectingBodies,
              selection: [],
            })
          }
          title="Select whole bodies"
          type="button"
        >
          <FontAwesomeIcon icon={faCube} />
        </button>
      </div>
      {hint && (
        <p className={classes.hint}>
          {hint}
          {cursor && (
            <span className={classes.coordinates}>
              {cursor.map((value) => value.toFixed(1)).join(' , ')} mm
            </span>
          )}
        </p>
      )}
      {!isLoaded && !isBusy && !hasFailed && (
        <div className={classes.loader}>
          <button onClick={reloadKernel} type="button">
            Load the CAD kernel
          </button>
        </div>
      )}
      {!isLoaded && isBusy && !hasFailed && (
        <div className={classes.loader} role="status">
          <div className={classes.spinner}>
            <Spinner color="var(--cad-accent)" />
          </div>
          Loading the CAD kernel…
        </div>
      )}
      {hasFailed && (
        <p className={classes.loader} role="alert">
          The 3D view needs WebGL 2, which this browser does not provide.
        </p>
      )}
    </div>
  );
};

function reloadKernel(): void {
  useCADStore.setState({ message: undefined });
  void rebuild();
}

function toggleWireframe(): void {
  useCADStore.setState(({ isWireframe }) => ({ isWireframe: !isWireframe }));
}
