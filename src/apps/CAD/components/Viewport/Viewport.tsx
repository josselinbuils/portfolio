import { faBorderAll } from '@fortawesome/free-solid-svg-icons/faBorderAll';
import { faCircleHalfStroke } from '@fortawesome/free-solid-svg-icons/faCircleHalfStroke';
import { faCube } from '@fortawesome/free-solid-svg-icons/faCube';
import { faExpand } from '@fortawesome/free-solid-svg-icons/faExpand';
import { faHouse } from '@fortawesome/free-solid-svg-icons/faHouse';
import cn from 'classnames';
import { type FunctionComponent, type TargetedWheelEvent } from 'preact';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'preact/hooks';

import { useTouchpadPinch } from '@/apps/shared/hooks/useTouchpadPinch';
import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';
import { MouseButton } from '@/platform/constants';
import { useKeyMap } from '@/platform/hooks/useKeyMap';

import {
  rebuild,
  selectItem,
  startSketch,
  updateDraft,
} from '../../store/actions';
import { type DocumentLink, getDocumentLink } from '../../store/documentLinks';
import { getShownBodies } from '../../store/getShownBodies';
import { isLoading } from '../../store/isLoading';
import { type SketchTool, useCADStore } from '../../store/useCADStore';
import { type Plane } from '../../types/Model';
import { type BodySelection } from '../../types/Selection';
import { findCutAxis, getCutPlane } from '../../utils/cutAxis';
import {
  getMissingPart,
  getSideExtent,
  type MissingPart,
} from '../../utils/extrusion';
import {
  applyDraft,
  getBodyLook,
  hasCreator,
  isVisible,
  usesSketch,
} from '../../utils/features';
import { ignoreTyping } from '../../utils/ignoreTyping';
import { isAdding } from '../../utils/isAdding';
import { isDrawingTool } from '../../utils/isDrawingTool';
import { isTouch } from '../../utils/isTouch';
import { createPlane } from '../../utils/plane';
import { findScrewHole } from '../../utils/screwPlan/planScrews';
import {
  CONSTRAINT_RULES,
  type ConstraintType,
  isConstraintType,
} from '../../utils/sketchConstraints';
import { getClosedShapes } from '../../utils/sketchProfile';
import { findRoundFace } from '../../utils/threads';
import {
  resolveEdge,
  resolveOpenFace,
  resolveSameFace,
} from '../../utils/topologyRefs';
import { AxisPicker } from './components/AxisPicker';
import { DistanceArrow } from './components/DistanceArrow';
import { ExtrusionArrows } from './components/ExtrusionArrows';
import { HoleOverlay } from './components/HoleOverlay';
import { HollowArrow } from './components/HollowArrow';
import { LidArrow } from './components/LidArrow';
import { LoadingStatus } from './components/LoadingStatus';
import { MeasureOverlay } from './components/MeasureOverlay';
import { MouseMenu } from './components/MouseMenu';
import { MoveHandles } from './components/MoveHandles';
import { ScrewArrow } from './components/ScrewArrow';
import { SectionArrow } from './components/SectionArrow';
import { SketchOverlay } from './components/SketchOverlay';
import { ThreadArrow } from './components/ThreadArrow';
import { ViewCube } from './components/ViewCube';
import { getExtrusionAxis } from './helpers/getExtrusionAxis';
import { getPickedItems } from './helpers/getPickedItems';
import { getTolerance } from './helpers/getTolerance';
import {
  type Highlight,
  type PickResult,
  Scene3D,
  type Theme,
} from './helpers/Scene3D';
import { useFingers } from './hooks/useFingers';
import { useHoleEditor } from './hooks/useHoleEditor';
import { usePrintCheck } from './hooks/usePrintCheck';
import { useSection } from './hooks/useSection';
import { useSketchEditor } from './hooks/useSketchEditor';
import classes from './Viewport.module.css';

const CLICK_TOLERANCE_PX = 4;
/** Of the controls of three.js, for a wheel of 100 pixels. */
const WHEEL_ZOOM = 0.95;

const PART_HINTS: Record<MissingPart, string> = {
  axis: 'Click the axis: a line of a sketch, an edge, or a round face',
  end: 'Click the face or the corner where it stops',
  otherEnd: 'Click the face or the corner where the second side stops',
  profile: 'Click a flat face or a sketch',
  start: 'Click the flat face where it starts',
};

const SKETCH_HINTS: Record<Exclude<SketchTool, ConstraintType>, string> = {
  arc: 'Click both ends, then a point the curve goes through',
  circle: 'Click the center, then the edge of the circle',
  fillet: 'Click a corner or two lines, then type the radius',
  line: 'Click the start, then the end of the line',
  picture: 'Click a corner of the picture, then how large it is',
  project:
    'Click an edge of a body to draw it here, or a face for all its edges',
  rectangle: 'Click two opposite corners',
  select: 'Drag or select points and edges, or click inside a shape',
  size: 'Click a line, a circle or two items, then place the size',
  spline:
    'Click the points the curve goes through, then press Enter, or click the last point again or the first one to close it',
  trim: 'Click the part to remove: it stops where another shape crosses it',
};

export type ViewportProps = {
  active: boolean;
  onToggleTheme: () => void;
  theme: Theme;
};

export const Viewport: FunctionComponent<ViewportProps> = ({
  active,
  onToggleTheme,
  theme,
}) => {
  const {
    draft,
    editedSize,
    history,
    isBusy,
    isPickingColor,
    isPickingPlane,
    isSectionOpen,
    isSelectingBodies,
    isWireframe,
    measurement,
    model,
    paintedBodyId,
    printedBodyId,
    section,
    selection,
    sketchTool,
    toggledIds,
  } = useCADStore();
  const [scene, setScene] = useState<Scene3D>();
  const [hasFailed, setHasFailed] = useState(false);
  const [hovered, setHovered] = useState<PickResult>();
  /** Document that was last framed, with its features at that time. */
  const framedRef = useRef<{ ids: string[]; link: DocumentLink }>(undefined);
  const pressRef = useRef({ x: 0, y: 0 });
  const viewportRef = useRef<HTMLDivElement>(null);

  const feature = draft?.present;
  const features = useMemo(
    () => applyDraft(history.present, feature),
    [feature, history],
  );
  const isLoaded = model !== undefined;
  const isOpening = useCADStore(isLoading);
  const isPickingEdges = feature !== undefined && 'edges' in feature;
  const deletion = feature?.type === 'deleteFace' ? feature : undefined;
  const hollow = feature?.type === 'hollow' ? feature : undefined;
  const lid = feature?.type === 'lid' ? feature : undefined;
  const assembly = feature?.type === 'assemble' ? feature : undefined;
  const combination = feature?.type === 'combine' ? feature : undefined;
  const holes = feature?.type === 'hole' ? feature : undefined;
  const isMovingAll = feature?.type === 'move' && feature.isAll;
  const mirror = feature?.type === 'mirror' ? feature : undefined;
  const pattern = feature?.type === 'pattern' ? feature : undefined;
  const screw = feature?.type === 'screw' ? feature : undefined;
  const thread = feature?.type === 'thread' ? feature : undefined;
  // An assembly is picked where it is shown
  const pickableBodies = assembly ? undefined : model?.pickableBodies;
  const sketch =
    editedSize?.preview ?? (feature?.type === 'sketch' ? feature : undefined);
  const sketchId = sketch?.id;
  const missingPart = feature && getMissingPart(feature);
  const extrusion =
    feature?.type === 'extrude' && !missingPart ? feature : undefined;
  const extrusionAxis =
    extrusion &&
    getExtrusionAxis(
      extrusion,
      features,
      model?.sketchPlanes ?? {},
      pickableBodies ?? [],
    );
  const pickedPoints = getPickedItems(feature, pickableBodies ?? []).filter(
    ({ kind }) => kind === 'point',
  );

  const profileSketch =
    feature && 'sketchId' in feature
      ? features
          .filter((item) => item.type === 'sketch')
          .find(({ id }) => id === feature.sketchId)
      : undefined;

  // Keeps the same object as long as the plane does not change
  const planeJson = sketchId && JSON.stringify(model?.sketchPlanes[sketchId]);
  const sketchPlane = useMemo(
    () => (planeJson ? (JSON.parse(planeJson) as Plane) : undefined),
    [planeJson],
  );
  const cutPlane = useSection(scene, sketchPlane !== undefined);
  const editor = useSketchEditor(scene, sketchPlane, sketch, active);
  const { cursor, getLook, pendingShapes, shapes } = editor;
  const fingers = useFingers(editor);

  useTouchpadPinch(viewportRef, (factor, { x, y }) =>
    viewportRef.current?.querySelector('canvas')?.dispatchEvent(
      new WheelEvent('wheel', {
        clientX: x,
        clientY: y,
        deltaY: (100 * Math.log(factor)) / Math.log(WHEEL_ZOOM),
      }),
    ),
  );

  const attachScene = useCallback((container: HTMLDivElement | null) => {
    if (!container) {
      return;
    }
    try {
      const newScene = new Scene3D(container);
      setScene(newScene);
      // Would take the focus from the field that a press may open
      container.addEventListener('mousedown', (event) =>
        event.preventDefault(),
      );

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
          ((feature && usesSketch(feature, item.id)) ||
            isVisible(features, toggledIds, item.id))
          ? [
              {
                constraints: item.constraints,
                hoveredProfiles: getProfiles(item.id, hovered ? [hovered] : []),
                id: item.id,
                plane,
                selectedProfiles: getProfiles(item.id, selection),
                shapes: item.shapes,
              },
            ]
          : [];
      }),
      ...(sketchPlane
        ? [
            {
              constraints: sketch?.constraints,
              getLook,
              id: 'edited',
              plane: sketchPlane,
              shapes,
            },
            {
              getLook: () =>
                sketchTool === 'trim' ? ('removed' as const) : 'selected',
              id: 'pending',
              plane: sketchPlane,
              shapes: pendingShapes,
            },
          ]
        : []),
    ],
    [
      feature,
      features,
      getLook,
      hovered,
      model,
      pendingShapes,
      selection,
      shapes,
      sketch?.constraints,
      sketchId,
      sketchPlane,
      sketchTool,
      toggledIds,
    ],
  );

  const holeEditor = useHoleEditor(scene, holes, pickableBodies, sketches);

  // For the dialogs
  useEffect(() => {
    if (scene) {
      useCADStore.setState({ scene });

      return () => {
        // Unless another window has its own
        if (useCADStore.getState().scene === scene) {
          useCADStore.setState({ scene: undefined });
        }
      };
    }
  }, [scene]);

  const shownBodies = useCADStore(getShownBodies);
  const shownPickableBodies = useMemo(
    () =>
      (pickableBodies ?? []).filter(({ id }) =>
        isVisible(features, toggledIds, id),
      ),
    [features, pickableBodies, toggledIds],
  );

  useEffect(() => {
    scene?.setBodies(
      (shownBodies ?? [])
        .map((body, index) => ({
          body,
          index,
          look: getBodyLook(features, body.id, index),
        }))
        .filter(
          ({ body }) =>
            hasCreator(features, body.id) &&
            isVisible(features, toggledIds, body.id),
        ),
      shownPickableBodies,
      isWireframe,
    );
  }, [
    features,
    isWireframe,
    scene,
    shownBodies,
    shownPickableBodies,
    toggledIds,
  ]);

  useEffect(() => scene?.setTheme(theme), [scene, theme]);

  const mirrorPlane = mirror?.plane;
  const lidAxis = useMemo(
    () => lid && findCutAxis(lid, pickableBodies ?? []),
    [lid, pickableBodies],
  );

  useEffect(
    () =>
      scene?.setGuide(
        mirrorPlane
          ? createPlane(mirrorPlane)
          : isSectionOpen
            ? cutPlane
            : lid && lidAxis && getCutPlane(lidAxis, lid.height),
      ),
    [cutPlane, isSectionOpen, lid, lidAxis, mirrorPlane, model, scene],
  );

  const printView = usePrintCheck(scene);

  const areSketchesOnTop =
    sketchPlane !== undefined || profileSketch !== undefined;

  useEffect(
    () => scene?.setSketches(printView ? [] : sketches, areSketchesOnTop),
    [areSketchesOnTop, printView, scene, sketches],
  );

  useEffect(
    () => scene?.setBasePlanesVisible(isPickingPlane),
    [isPickingPlane, scene],
  );

  useEffect(() => {
    scene?.setSketchPlane(sketchPlane);

    if (scene && sketchPlane) {
      const view = scene.getView();
      scene.goHome(sketchPlane);

      return () => scene.setView(view);
    }
  }, [scene, sketchPlane]);

  // Resets the view for another document, and frames what comes first in it or what is imported
  useEffect(() => {
    const framed = framedRef.current;
    const link = getDocumentLink(history.present);

    // The model only matches the features once it is rebuilt, or kept from the last time they were opened
    if (
      !scene ||
      !isLoaded ||
      sketchId ||
      (framed?.link === link ? isBusy : isOpening)
    ) {
      return;
    }
    framedRef.current = { ids: features.map(({ id }) => id), link };

    // Two documents can have features with the same identifiers
    if (framed?.link !== link) {
      scene.goHome();
    } else if (
      features.some(
        ({ id, type }) =>
          !framed.ids.includes(id) &&
          (type === 'import' || framed.ids.length === 0),
      )
    ) {
      scene.fit();
    }
  }, [features, history, isBusy, isLoaded, isOpening, scene, sketchId]);

  useEffect(() => {
    const bodies = printView
      ? [printView.shownBody.body]
      : (pickableBodies ?? model?.bodies ?? []);
    const chosenItems: PickResult[] = measurement?.items ?? selection;
    const items = chosenItems.filter(isHighlighted);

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
    if (deletion) {
      deletion.faces.forEach((ref) => {
        const body = bodies.find(({ id }) => id === ref.bodyId);
        const face = body && resolveSameFace(ref, body);

        if (face) {
          const index = body.faces.indexOf(face);
          items.push({ bodyId: ref.bodyId, index, kind: 'face' });
        }
      });
    }
    hollow?.faces.forEach((ref) => {
      const body = bodies.find(({ id }) => id === ref.bodyId);
      const face = body && resolveOpenFace(ref, body);

      // What is inside stays visible
      face?.edges.forEach((index) =>
        items.push({ bodyId: ref.bodyId, index, kind: 'edge' }),
      );
    });
    if (combination) {
      items.push(
        ...[combination.targetId, combination.toolId].map(
          (bodyId): BodySelection => ({ bodyId, kind: 'body' }),
        ),
      );
    }
    items.push(...getPickedItems(feature, bodies).filter(isHighlighted));

    if (assembly) {
      items.push(
        ...[assembly.from, assembly.to].filter((ref) => ref !== undefined),
      );
    }
    if (typeof pattern?.axis === 'object') {
      items.push(pattern.axis);
    }
    const highlights = items.map((item) => ({ isHovered: false, item }));

    scene?.setHighlights(
      hovered && isHighlighted(hovered)
        ? [...highlights, { isHovered: true, item: hovered }]
        : highlights,
      bodies,
      hovered?.kind === 'plane' ? hovered.plane : undefined,
    );
  }, [
    assembly,
    combination,
    deletion,
    feature,
    hollow,
    hovered,
    measurement,
    model,
    pattern,
    pickableBodies,
    printView,
    scene,
    selection,
  ]);

  useKeyMap(
    {
      0: ignoreTyping(() => scene?.goHome(sketchPlane)),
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
      return isConstraintType(sketchTool)
        ? `Select ${CONSTRAINT_RULES[sketchTool].needs}`
        : SKETCH_HINTS[sketchTool];
    }
    if (isPickingPlane) {
      return 'Pick a plane or a flat face to draw on';
    }
    if (isPickingEdges) {
      return 'Click the edges to modify';
    }
    if (deletion) {
      return 'Click the faces to delete, the ones around are extended until they meet';
    }
    if (hollow) {
      return hollow.bodyId
        ? 'Click the faces to leave open'
        : 'Click the body to hollow, on a face to leave open';
    }
    if (lid) {
      return lid.bodyId
        ? 'Drag the arrow, or click a face to cut along it'
        : 'Click the body to cut';
    }
    if (missingPart && missingPart !== 'profile') {
      return PART_HINTS[missingPart];
    }
    if (assembly) {
      if (assembly.from && assembly.to) {
        return 'Drag the arrow to space them, or click another face';
      }
      return assembly.from
        ? 'Click where it goes on another body'
        : 'Click a face or a round edge of the body to move';
    }
    if (combination) {
      return combination.targetId && !combination.toolId
        ? 'Click the other body'
        : 'Click the body to keep, then the other one';
    }
    if (holes) {
      return 'Click a flat face for each hole, or drag a hole to move it';
    }
    if (mirror) {
      return 'Click the flat face to mirror by, or choose a plane';
    }
    if (pattern) {
      return pattern.layout === 'row'
        ? 'Drag the arrow to space the copies, or click a flat face to go away from it'
        : 'Click a round face or a round edge to turn around it';
    }
    if (screw) {
      return model?.screws
        ? 'Drag the arrow, or click a hole to add or remove it'
        : 'Click a round hole';
    }
    if (thread) {
      return thread.on && !thread.isWhole
        ? 'Drag the arrow to change its length, or click another cylinder'
        : 'Click a cylinder, or the inside of a round hole';
    }
    if (isSectionOpen) {
      return 'Drag the arrow to move the cut, or click a flat face';
    }
    if (isMovingAll) {
      return 'Drag an arrow to move the bodies, or a ring to turn them';
    }
    if (feature?.type === 'move') {
      return 'Drag an arrow to move it, a ring to turn it, or click another body';
    }
    if (feature?.type === 'scale') {
      return 'Type how many times larger it becomes, or click another body';
    }
    if (profileSketch && getClosedShapes(profileSketch).length > 1) {
      return 'Click the parts of the sketch to use or leave out';
    }
    if (missingPart === 'profile') {
      return PART_HINTS.profile;
    }
    if (extrusion) {
      const hasArrow = [extrusion, extrusion.otherSide].some(
        (side) => side && getSideExtent(side) === 'distance',
      );
      return hasArrow
        ? 'Drag the arrow, or click another flat face or sketch'
        : 'Click a flat face or a sketch to extrude it instead';
    }
    if (measurement) {
      return isSelectingBodies
        ? 'Click a body, then another one to measure between them'
        : 'Click a face, an edge or a corner, then another one to measure between them';
    }
    if (printedBodyId !== undefined) {
      return 'Click the flat face that lies on the bed';
    }
    if (isPickingColor) {
      return 'Click the body to take the color of';
    }
    if (paintedBodyId !== undefined) {
      return 'Click a body to change its color and its material';
    }
    if (features.length === 0) {
      return 'Start with a sketch, or import a STEP, STL or 3MF file';
    }
  }

  function handlePointerMove(event: PointerEvent): void {
    if (fingers.isPinching(event)) {
      return;
    }
    if (sketchPlane) {
      editor.movePointer(event);
    } else if (event.buttons === 0) {
      const result = pick(event);

      if (JSON.stringify(result) !== JSON.stringify(hovered)) {
        setHovered(result);
      }
      if (holes) {
        holeEditor.movePointer(event, result);
      }
    }
  }

  function handlePointerUp(event: PointerEvent): void {
    if (event.button !== MouseButton.Left || fingers.isPinching(event)) {
      return;
    }
    const { x, y } = pressRef.current;
    const isClick =
      Math.hypot(event.clientX - x, event.clientY - y) <
      getTolerance(event, CLICK_TOLERANCE_PX);

    if (sketchPlane) {
      editor.releasePointer(event, isClick && isTouch(event));
      return;
    }

    if (isClick) {
      const result = pick(event);

      if (isPickingPlane) {
        if (result?.kind === 'plane') {
          startSketch(result.plane);
        } else if (result?.kind === 'face') {
          startSketch(result);
        }
      } else if (holes) {
        holeEditor.placeHole(event, result);
      } else if (result?.kind !== 'plane') {
        // A finger has no key to hold
        const isAddingTouched =
          isSelectingBodies && isTouch(event) && !feature && result;
        selectItem(result, isAdding(event) || Boolean(isAddingTouched));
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
    if (deletion || hollow || lid) {
      return scene?.pick(event, 'surface');
    }
    if (assembly || pattern) {
      return scene?.pick(event, 'seat');
    }
    if (screw) {
      return findScrewHole(
        scene?.pick(event, 'seat'),
        shownPickableBodies,
        scene?.getRay(event),
      );
    }
    if (thread) {
      return findRoundFace(scene?.pick(event, 'seat'), pickableBodies ?? []);
    }
    if (holes || mirror || isSectionOpen || printedBodyId !== undefined) {
      return scene?.pick(event, 'face');
    }
    if (missingPart === 'start') {
      return scene?.pick(event, 'face');
    }
    if (missingPart === 'end' || missingPart === 'otherEnd') {
      return scene?.pick(event, 'end');
    }
    if (feature && 'sketchId' in feature) {
      const [others, used] = [false, true].map((isUsed) =>
        sketches.filter(({ id }) => usesSketch(feature, id) === isUsed),
      );

      // The edges around the profile come before it
      if (missingPart === 'axis') {
        return (
          scene?.pick(event, 'axis', sketches) ??
          scene?.pick(event, 'profile', used)
        );
      }
      const isTargeting =
        isAdding(event) && feature.operation !== 'new' && !missingPart;

      return (
        scene?.pick(event, 'profile', used) ??
        scene?.pick(event, isTargeting ? 'body' : 'face', others)
      );
    }
    if (measurement) {
      return scene?.pick(event, isSelectingBodies ? 'body' : 'measure');
    }
    if (paintedBodyId !== undefined) {
      return scene?.pick(event, 'body');
    }
    if (isMovingAll) {
      return;
    }
    return scene?.pick(
      event,
      isSelectingBodies ||
        combination ||
        feature?.type === 'move' ||
        feature?.type === 'scale'
        ? 'body'
        : 'all',
      feature || isSelectingBodies ? [] : sketches,
    );
  }

  const hint = getHint();

  return (
    <div
      className={classes.viewport}
      onWheel={handleWheel}
      ref={viewportRef}
      {...fingers.handlers}
    >
      <div
        className={cn(classes.canvas, {
          [classes.drawing]:
            isPickingColor || (sketchPlane && isDrawingTool(sketchTool)),
        })}
        onContextMenu={(event) => event.preventDefault()}
        onPointerDown={(event) => {
          if (fingers.isPinching(event)) {
            return;
          }
          pressRef.current = { x: event.clientX, y: event.clientY };

          // Leaves the field that is being typed in
          if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
          }
          // What was typed stays
          fingers.saveState();

          if (sketchPlane && event.button === MouseButton.Left) {
            editor.pressPointer(event);
          }
        }}
        onPointerLeave={() => setHovered(undefined)}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        ref={attachScene}
      />
      {scene && <ViewCube scene={scene} />}
      {scene && sketchPlane && (
        <SketchOverlay
          constraints={sketch?.constraints ?? []}
          editor={editor}
          plane={sketchPlane}
          scene={scene}
        />
      )}
      {scene && feature?.type === 'revolve' && missingPart === 'axis' && (
        <AxisPicker
          onPick={(axis) => updateDraft({ ...feature, axis })}
          ownSketchId={feature.sketchId}
          scene={scene}
          sketches={sketches}
        />
      )}
      {scene && extrusion && extrusionAxis && (
        <ExtrusionArrows
          axis={extrusionAxis}
          extrusion={extrusion}
          features={features}
          scene={scene}
        />
      )}
      {scene && feature?.type === 'extrude' && (
        <MeasureOverlay
          distances={[]}
          hovered={hovered}
          items={pickedPoints}
          scene={scene}
        />
      )}
      {scene && holes && (
        <HoleOverlay
          editor={holeEditor}
          feature={holes}
          isPending={hovered !== undefined}
          scene={scene}
        />
      )}
      {scene && thread && (
        <ThreadArrow bodies={pickableBodies} feature={thread} scene={scene} />
      )}
      {scene && screw && model?.screws && (
        <ScrewArrow feature={screw} plan={model.screws} scene={scene} />
      )}
      {scene && section && isSectionOpen && (
        <SectionArrow scene={scene} section={section} />
      )}
      {scene && pattern?.layout === 'row' && model?.axis && (
        <DistanceArrow
          axis={model.axis}
          distance={pattern.spacing}
          label="Spacing"
          onChange={(spacing, isFirst) =>
            updateDraft({ ...pattern, spacing }, !isFirst)
          }
          scene={scene}
        />
      )}
      {scene && hollow && (
        <HollowArrow
          bodies={pickableBodies ?? []}
          hollow={hollow}
          scene={scene}
        />
      )}
      {scene && lid && lidAxis && (
        <LidArrow axis={lidAxis} lid={lid} scene={scene} />
      )}
      {scene && assembly && model?.axis && (
        <DistanceArrow
          axis={model.axis}
          distance={assembly.distance}
          label="Distance"
          onChange={(distance, isFirst) =>
            updateDraft({ ...assembly, distance }, !isFirst)
          }
          scene={scene}
        />
      )}
      {scene && feature?.type === 'move' && model?.pivot && (
        <MoveHandles
          feature={feature}
          onChange={(change, isFirst) => updateDraft(change, !isFirst)}
          pivot={model.pivot}
          scene={scene}
        />
      )}
      {scene && measurement && (
        <MeasureOverlay
          distances={measurement.result?.distances ?? []}
          hovered={hovered}
          items={measurement.items}
          scene={scene}
        />
      )}
      <div aria-label="View" className={classes.navigation} role="toolbar">
        <button
          onClick={() => scene?.goHome(sketchPlane)}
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
        <button
          aria-pressed={theme === 'light'}
          onClick={onToggleTheme}
          title="Light theme"
          type="button"
        >
          <FontAwesomeIcon icon={faCircleHalfStroke} />
        </button>
        {scene && <MouseMenu scene={scene} />}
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
      {!hasFailed && <LoadingStatus />}
      {hasFailed && (
        <p className={classes.loader} role="alert">
          The 3D view needs WebGL 2, which this browser does not provide.
        </p>
      )}
    </div>
  );
};

function getProfiles(sketchId: string, items: PickResult[]): number[] {
  return items.flatMap((item) =>
    item.kind === 'profile' && item.sketchId === sketchId ? [item.index] : [],
  );
}

/** Pinching a touchpad over what is on the canvas would zoom the page. */
function handleWheel(event: TargetedWheelEvent<HTMLDivElement>): void {
  const canvas = event.currentTarget.querySelector('canvas');

  if (event.ctrlKey) {
    event.preventDefault();

    if (event.target !== canvas) {
      canvas?.dispatchEvent(new WheelEvent('wheel', event));
    }
  }
}

function isHighlighted(item: PickResult): item is Highlight['item'] {
  return ['body', 'edge', 'face'].includes(item.kind);
}

function reloadKernel(): void {
  useCADStore.setState({ message: undefined });
  void rebuild();
}

function toggleWireframe(): void {
  useCADStore.setState(({ isWireframe }) => ({ isWireframe: !isWireframe }));
}
