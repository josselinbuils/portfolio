import {
  AmbientLight,
  Box3,
  DirectionalLight,
  DoubleSide,
  Group,
  Plane as MathPlane,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MOUSE,
  OrthographicCamera,
  PlaneGeometry,
  PMREMGenerator,
  Raycaster,
  Scene,
  TOUCH,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';

import {
  type BasePlane,
  type BodyLook,
  type Point2,
  type Point3,
  type SketchContent,
  type SketchShape,
} from '../../../types/Feature';
import { type MeasuredItem } from '../../../types/Measure';
import {
  type Body,
  type MeshEdge,
  type MeshGroup,
  type Plane,
} from '../../../types/Model';
import { type PrintProblem } from '../../../types/PrintReport';
import {
  type BodySelection,
  type ProfileSelection,
} from '../../../types/Selection';
import { isTouch } from '../../../utils/isTouch';
import { createPlane, planeToWorld, worldToPlane } from '../../../utils/plane';
import { isProjectedToPoint, projectEdge } from '../../../utils/projectEdge';
import { type PointerRay } from '../../../utils/screwPlan/planScrews';
import { isUsed } from '../../../utils/sketchEntities';
import { type SketchPart } from '../../../utils/sketchFillets';
import { getClosedShapes } from '../../../utils/sketchProfile';
import { createEdgeRefs, isClosedEdge } from '../../../utils/topologyRefs';
import { BodyMaterials } from './BodyMaterials';
import { BodyEdges, BodyFaces } from './createBodyObjects';
import { createGrid, getGridStep } from './createGrid';
import { createGuide } from './createGuide';
import {
  createPrintObjects,
  printMaterials,
  type PrintView,
} from './createPrintView';
import { createCap, createStencilMaterials, getOutline } from './createSection';
import { createSketchObject } from './createSketchObject';
import { getPlaneMatrix } from './getPlaneMatrix';
import { getTolerance } from './getTolerance';
import {
  DEFAULT_MOUSE_SETTINGS,
  getMouseButtons,
  getOrbitAction,
  type MouseSettings,
} from './mouseButtons';
import { findShapeAt } from './sketchShapes';
import {
  getViewAngles,
  getViewDirection,
  HOME_VIEW,
  interpolateAngles,
  type ViewAngles,
} from './viewAngles';

const ANIMATION_MS = 350;
const BASE_PLANES: BasePlane[] = ['XY', 'XZ', 'YZ'];
const BASE_PLANE_SIZE_PX = 130;
/** Nothing further than this from the center of the view is drawn. */
const CAMERA_DISTANCE = 10_000;
const CUT_TOLERANCE = 1e-3;
/** Dragging over 100 pixels then zooms about twice. */
const DRAG_ZOOM_SPEED = 15;
const EDGE_TOLERANCE_PX = 7;
const EMPTY_VIEW_SIZE = 60;
/** Number of small flat faces above which a body is seen as made of facets. */
const FACETS_MIN = 300;
/** Leaves room for the panels on the sides. */
const FIT_MARGIN = 1.7;
const FIT_MARGIN_HEIGHT = 1.25;
const LIGHT = { bodies: 1.3, environment: 0.38 };
/** Between the camera and the vertical, when it turns to a part of a body. */
const MAX_POLAR = 2.1;
const MIN_POLAR = 0.6;
const PICTURE_MARGIN = 1.1;
const PICTURE_SIZE = { height: 240, width: 320 };
const POINT_TOLERANCE_PX = 9;
/** How much closer than the whole body. */
const PROBLEM_ZOOM = 2;
/** What stands out in a sketch is the opposite of the bodies: light on darker ones, or dark on lighter ones. */
const THEMES = {
  dark: {
    hoveredLine: '#ffe0ad',
    hoveredProfile: '#ffd999',
    sketch: {
      default: '#4fb3ff',
      defined: '#f4f7fa',
      hovered: '#ffe0ad',
      projected: '#c9a0ff',
      removed: '#ff7a6e',
      selected: '#ffb02e',
    },
    sketchLight: { bodies: 0.3, environment: 0.15 },
    wireframe: '#a7b6c8',
  },
  light: {
    hoveredLine: '#d97706',
    hoveredProfile: '#d97706',
    sketch: {
      default: '#1474c4',
      defined: '#18202a',
      hovered: '#e08a2e',
      projected: '#7c3aed',
      removed: '#d92d20',
      selected: '#c75b00',
    },
    sketchLight: { bodies: 4, environment: 1.5 },
    wireframe: '#18202a',
  },
};

/** Where the camera looks from, at what, and how close. */
export type CameraView = { angles: ViewAngles; target: Vector3; zoom: number };

export type Highlight = {
  isHovered: boolean;
  item: BodySelection;
};

/**
 * Everything can be measured, even the ends of the edges. A body is assembled by
 * its faces and its closed edges. An extrusion stops at any face, or at the end
 * of an edge. A profile turns around any edge or a round face. Only the flat
 * faces are picked as such.
 */
/** A face is a flat one, a surface is any of them. */
export type PickFilter =
  | 'all'
  | 'axis'
  | 'body'
  | 'edge'
  | 'end'
  | 'face'
  | 'measure'
  | 'plane'
  | 'profile'
  | 'seat'
  | 'surface';

export type PickResult =
  MeasuredItem | ProfileSelection | { kind: 'plane'; plane: BasePlane };

/** What the edges of a body give on the plane of a sketch. */
export type Projections = {
  /** False when one of them cannot be drawn there. */
  areAllDrawn: boolean;
  shapes: SketchShape[];
};

/** The index is the one among all the bodies, even the hidden ones. */
export type ShownBody = {
  body: Body;
  index: number;
  look: Required<BodyLook>;
};

/**
 * An entity is defined when its constraints leave it no way to move, projected
 * when it follows a body, and removed when a click would remove it.
 */
export type SketchLook =
  'default' | 'defined' | 'hovered' | 'projected' | 'removed' | 'selected';

export type SketchView = SketchContent & {
  getLook?: (part: SketchPart) => SketchLook;
  hoveredProfiles?: number[];
  id: string;
  plane: Plane;
  selectedProfiles?: number[];
};

export type Theme = keyof typeof THEMES;

/** Everything that is drawn with three.js. One pixel is `1 / camera.zoom` millimetres. */
export class Scene3D {
  get gridStep(): number {
    return getGridStep(this.unitsPerPixel);
  }
  /** The unit is the millimetre. */
  get unitsPerPixel(): number {
    return 1 / this.camera.zoom;
  }
  /** Shortest side of the view, in millimetres. */
  get viewSize(): number {
    const { clientHeight, clientWidth } = this.container;
    return Math.min(clientHeight, clientWidth) * this.unitsPerPixel;
  }
  /** Even when only the one to print is shown. */
  get visibleBodies(): ShownBody[] {
    return this.usualBodies[0];
  }
  private animationId = 0;
  private readonly basePlaneObjects = BASE_PLANES.map(createBasePlaneObject);
  private readonly basePlanes = new Group();
  private readonly bodies = new Group();
  private readonly bodyMaterials = new BodyMaterials();
  private readonly camera = new OrthographicCamera();
  private readonly controls: OrbitControls;
  /** Lines of the shapes that do not bound what is filled. */
  private readonly dashedLineMaterials = createSketchLineMaterials(true);
  private readonly edgeMaterial = new LineMaterial({
    color: '#18202a',
    linewidth: 1.4,
  });
  /** The facets of an imported mesh would otherwise look black. */
  private readonly facetEdgeMaterial = new LineMaterial({
    color: '#18202a',
    linewidth: 1,
    opacity: 0.15,
    transparent: true,
  });
  /** View the camera is moving to. */
  private goal?: CameraView;
  private readonly grid = createGrid();
  private readonly guide = new Group();
  private readonly highlightMaterials = {
    face: new MeshBasicMaterial({
      color: '#ffb02e',
      depthWrite: false,
      opacity: 0.55,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      side: DoubleSide,
      transparent: true,
    }),
    hoveredFace: new MeshBasicMaterial({
      color: '#ffd999',
      depthWrite: false,
      opacity: 0.35,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      side: DoubleSide,
      transparent: true,
    }),
    hoveredLine: new LineMaterial({
      color: THEMES.dark.hoveredLine,
      depthTest: false,
      linewidth: 3.5,
      transparent: true,
    }),
    line: new LineMaterial({
      color: '#ffb02e',
      depthTest: false,
      linewidth: 3.5,
      transparent: true,
    }),
  };
  private readonly highlights = new Group();
  private isRenderRequested = false;
  private isSketching = false;
  /** Lights the bodies from the camera. */
  private readonly light = new DirectionalLight('white');
  private readonly listeners = new Set<() => void>();
  private mouseSettings = DEFAULT_MOUSE_SETTINGS;
  /** Bodies to pick on when they are not the displayed ones. */
  private readonly pickableBodies = new Group();
  private readonly pickableMaterial = new MeshBasicMaterial({
    side: DoubleSide,
  });
  private readonly print = new Group();
  private printView?: PrintView;
  /** The last ones, which take longer than the other picks. */
  private projections?: Projections & { body: Body; key: string };
  private readonly raycaster = new Raycaster();
  private readonly renderer: WebGLRenderer;
  private readonly resizeObserver: ResizeObserver;
  private readonly scene = new Scene();
  /** Fills the bodies where they are cut. */
  private readonly section = new Group();
  private readonly sectionLineMaterial = new LineMaterial({
    color: '#18202a',
    linewidth: 2,
  });
  /** Follows the body that lies on the bed. */
  private sectionPlane?: Plane;
  private shownBodies: ShownBody[] = [];
  private readonly sketches = new Group();
  private readonly sketchFillMaterials = {
    default: createSketchFillMaterial(THEMES.dark.sketch.default, 0.16),
    hovered: createSketchFillMaterial(THEMES.dark.hoveredProfile, 0.35),
    selected: createSketchFillMaterial('#ffb02e', 0.45),
  };
  private readonly sketchLineMaterials = createSketchLineMaterials();
  private readonly stencilMaterials = createStencilMaterials();
  /** Share the geometry of the bodies. */
  private readonly stencils = new Group();
  private theme: Theme = 'dark';
  /** What is shown when no body lies on the bed. */
  private usualBodies: Parameters<Scene3D['setBodies']> = [[], [], false];
  private usualSectionPlane?: Plane;

  constructor(private readonly container: HTMLElement) {
    this.renderer = new WebGLRenderer({
      alpha: true,
      antialias: true,
      stencil: true,
    });
    this.renderer.localClippingEnabled = true;
    this.renderer.setPixelRatio(getPixelRatio());
    container.append(this.renderer.domElement);

    this.camera.up.set(0, 0, 1);
    this.camera.zoom = 5;
    this.camera.far = 2 * CAMERA_DISTANCE;
    this.camera.position
      .set(...getViewDirection(HOME_VIEW))
      .multiplyScalar(CAMERA_DISTANCE);

    this.light.position.set(-0.4, 0.7, 1);
    this.light.target.position.set(0, 0, -1);
    this.camera.add(this.light, this.light.target);

    const generator = new PMREMGenerator(this.renderer);
    this.scene.environment = generator.fromScene(
      new RoomEnvironment(),
      0.04,
    ).texture;
    this.scene.environmentRotation.x = Math.PI / 2;
    generator.dispose();

    this.basePlanes.visible = false;
    this.basePlanes.add(...this.basePlaneObjects);

    this.scene.add(
      this.camera,
      new AmbientLight('white', 0.12),
      this.grid,
      this.basePlanes,
      this.bodies,
      this.stencils,
      this.section,
      this.guide,
      this.print,
      this.sketches,
      this.highlights,
    );

    // Before the controls, which look at the button once it is pressed
    this.renderer.domElement.addEventListener('pointerdown', (event) =>
      this.prepareControls(event, this.controls),
    );
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.zoomToCursor = true;
    this.controls.minZoom = 0.05;
    this.controls.maxZoom = 500;
    this.controls.addEventListener('change', () => this.onCameraChange());
    this.controls.addEventListener('start', () => {
      cancelAnimationFrame(this.animationId);
      this.goal = undefined;
    });
    this.controls.addEventListener('end', () => {
      this.controls.zoomSpeed = 1;
    });

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.setSketchPlane(undefined);
  }

  dispose(): void {
    // Cancels the render that may be pending
    this.isRenderRequested = true;
    cancelAnimationFrame(this.animationId);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.scene.environment?.dispose();
    // Also frees the geometries, materials and textures
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  /** Frames what is visible, from the current direction unless another one is given. */
  fit(normal?: Point3, plane?: Plane): void {
    this.scene.updateMatrixWorld();
    const box = new Box3().setFromObject(this.sketches);

    if (box.isEmpty() && this.shownBodies.length === 0) {
      const origin = new Vector3(...(plane?.origin ?? [0, 0, 0]));
      box.setFromCenterAndSize(
        origin,
        new Vector3().setScalar(EMPTY_VIEW_SIZE),
      );
    }

    const { clientHeight, clientWidth } = this.container;
    // A sketch also needs room for its sizes
    const heightMargin = this.isSketching ? FIT_MARGIN : FIT_MARGIN_HEIGHT;

    this.setView(
      this.frame(
        box,
        normal ? getViewAngles(normal) : this.getView().angles,
        {
          height: clientHeight / heightMargin,
          width: clientWidth / FIT_MARGIN,
        },
        this.shownBodies,
      ),
    );
  }

  /** Frames a box around the origin, from the current direction. The margins are in pixels. */
  fitBox(size: Point3, [marginX, marginY]: Point2): void {
    this.setView(
      this.frame(
        new Box3().setFromCenterAndSize(new Vector3(), new Vector3(...size)),
        this.getView().angles,
        {
          height: this.container.clientHeight - 2 * marginY,
          width: this.container.clientWidth - 2 * marginX,
        },
      ),
    );
  }

  getBodiesCenter(): Point3 {
    return this.getBodiesBox().getCenter(new Vector3()).toArray();
  }

  /** Transform of a cube that shows the orientation of the camera, for CSS. */
  getCubeTransform(): string {
    const { elements } = new Matrix4()
      .makeScale(1, -1, 1)
      .multiply(new Matrix4().extractRotation(this.camera.matrixWorldInverse));
    return `matrix3d(${elements.map((value) => value.toFixed(5)).join(',')})`;
  }

  /** 1 or -1 when a direction is seen from its end, 0 from its side. */
  getFacing(direction: Point3): number {
    return this.camera
      .getWorldDirection(new Vector3())
      .dot(new Vector3(...direction));
  }

  getPlanePoint(event: MouseEvent, plane: Plane): Point2 | undefined {
    const point = this.castRay(event).ray.intersectPlane(
      toMathPlane(plane),
      new Vector3(),
    );
    return point ? worldToPlane(plane, point.toArray()) : undefined;
  }

  /** Goes from the pointer to the first face. */
  getRay(event: MouseEvent): PointerRay {
    const raycaster = this.castRay(event);
    const { direction, origin } = raycaster.ray;

    return {
      direction: direction.toArray(),
      length: this.hitFace(raycaster)?.distance ?? Infinity,
      origin: origin.toArray(),
    };
  }

  /** The view once the camera has stopped moving. */
  getView(): CameraView {
    return (
      this.goal ?? {
        angles: this.getAngles(),
        target: this.controls.target.clone(),
        zoom: this.camera.zoom,
      }
    );
  }

  /** Faces the plane of a sketch when there is one. */
  goHome(plane?: Plane): void {
    this.fit(plane?.normal ?? getViewDirection(HOME_VIEW), plane);
  }

  hideGrid(): void {
    this.grid.visible = false;
    this.requestRender();
  }

  /** Turns to a part of the bodies, a little from the side when it faces the ground or the sky. */
  lookAt({ normal, point }: PrintProblem): void {
    const { angles, zoom } = this.frame(
      this.getBodiesBox(),
      getViewAngles(normal),
      {
        height: this.container.clientHeight,
        width: this.container.clientWidth,
      },
    );
    const isVertical = Math.hypot(normal[0], normal[1]) < 0.1;

    this.setView({
      angles: {
        azimuth: isVertical ? this.getView().angles.azimuth : angles.azimuth,
        polar: Math.min(Math.max(angles.polar, MIN_POLAR), MAX_POLAR),
      },
      target: new Vector3(...point),
      zoom: (zoom * PROBLEM_ZOOM) / FIT_MARGIN,
    });
  }

  /** The sketches are the ones whose profiles can be picked. */
  pick(
    event: MouseEvent,
    filter: PickFilter,
    sketches: SketchView[] = [],
  ): PickResult | undefined {
    const profile = sketches
      .flatMap((sketch) => this.pickProfile(event, sketch) ?? [])
      .sort((a, b) => a.distance - b.distance)
      .at(0);

    if (filter === 'profile') {
      return profile?.item;
    }
    const raycaster = this.castRay(event);
    const { children } = this.getPickedGroup();
    const faceHit = this.hitFace(raycaster);
    // Where a body is cut, the first face behind is seen from the inside
    const isFilled =
      this.sectionPlane !== undefined &&
      faceHit !== undefined &&
      faceHit.face!.normal.dot(raycaster.ray.direction) > 0;
    const faceDistance = isFilled
      ? raycaster.ray.distanceToPlane(toMathPlane(this.sectionPlane!))!
      : (faceHit?.distance ?? Infinity);

    if (filter === 'plane') {
      const planeHit = raycaster.intersectObjects(this.basePlaneObjects).at(0);

      if (planeHit && planeHit.distance < faceDistance) {
        return {
          kind: 'plane',
          plane:
            BASE_PLANES[
              this.basePlaneObjects.findIndex(
                (object) => object === planeHit.object,
              )
            ],
        };
      }
    }

    // What is on the surface is not always in front of it
    const margin =
      2 * getTolerance(event, EDGE_TOLERANCE_PX) * this.unitsPerPixel;

    if (['all', 'axis', 'edge', 'end', 'measure', 'seat'].includes(filter)) {
      const edgeHit = raycaster
        .intersectObjects<BodyEdges>(
          children.filter((object) => object instanceof BodyEdges),
        )
        .filter(({ point }) => !this.isCut(point))
        .map(({ distance, faceIndex, object: { body } }) => ({
          body,
          distance,
          index: findGroup(body.edges, faceIndex! * 2),
        }))
        .find(
          ({ body, index }) =>
            filter !== 'seat' || isClosedEdge(body, body.edges[index]),
        );

      if (edgeHit && edgeHit.distance < faceDistance + margin) {
        const { body, index } = edgeHit;
        const point =
          filter === 'measure' || filter === 'end'
            ? this.pickEnd(event, body, body.edges[index])
            : undefined;

        if (point) {
          return { kind: 'point', point };
        }
        if (filter !== 'end') {
          return { bodyId: body.id, index, kind: 'edge' };
        }
      }
    }

    if (profile && profile.distance < faceDistance + margin) {
      return profile.item;
    }

    if (faceHit && filter !== 'edge' && (!isFilled || filter === 'body')) {
      const { body } = faceHit.object;

      if (filter === 'body') {
        return { bodyId: body.id, kind: 'body' };
      }
      const index = findGroup(body.faces, faceHit.faceIndex! * 3);

      const isFlat = body.faces[index].normal !== undefined;

      if (filter === 'axis' ? !isFlat : filter !== 'face' || isFlat) {
        return { bodyId: body.id, index, kind: 'face' };
      }
    }
  }

  /**
   * Edge of a body under the pointer once on the plane of a sketch, or the edges
   * around the face that is there. Undefined when there is none.
   */
  pickProjections(
    event: MouseEvent,
    plane: Plane,
    filter: 'all' | 'edge',
  ): Projections | undefined {
    const item = this.pick(event, filter);

    if (item?.kind !== 'edge' && item?.kind !== 'face') {
      return;
    }
    const body = this.bodies.children
      .filter((object) => object instanceof BodyEdges)
      .find(({ body: { id } }) => id === item.bodyId)?.body;

    if (!body) {
      return;
    }
    const key = JSON.stringify([item, plane]);

    // The pointer often moves over the same item
    if (this.projections?.body !== body || this.projections.key !== key) {
      const sources = createEdgeRefs([item], [body]);
      const shapes = sources.flatMap((source) => {
        const shape = projectEdge(body, body.edges[source.index], plane);
        return shape ? [{ ...shape, source }] : [];
      });
      const pointCount = sources.filter(({ index }) =>
        isProjectedToPoint(body, body.edges[index], plane),
      ).length;

      this.projections = {
        areAllDrawn:
          shapes.length > 0 && shapes.length + pointCount === sources.length,
        body,
        key,
        shapes,
      };
    }
    return this.projections;
  }

  /** Gives the pressed button its action. */
  prepareControls(event: PointerEvent, controls: OrbitControls): void {
    if (isTouch(event)) {
      return;
    }
    const action = getOrbitAction(
      event,
      getMouseButtons(this.mouseSettings, this.isSketching),
    );
    controls.mouseButtons = { LEFT: action, MIDDLE: action, RIGHT: action };
    controls.zoomSpeed = action === MOUSE.DOLLY ? DRAG_ZOOM_SPEED : 1;
  }

  /** Position in the viewport of a point of a plane. */
  project(plane: Plane, point: Point2): Point2 {
    return this.projectPoint(planeToWorld(plane, point));
  }

  projectPoint(point: Point3): Point2 {
    const { x, y } = new Vector3(...point).project(this.camera);
    const { clientHeight, clientWidth } = this.container;

    return [((x + 1) / 2) * clientWidth, ((1 - y) / 2) * clientHeight];
  }

  setBasePlanesVisible(isVisible: boolean): void {
    this.basePlanes.visible = isVisible;
    this.requestRender();
  }

  setBodies(
    allBodies: ShownBody[],
    allPickableBodies: Body[],
    isWireframe: boolean,
  ): void {
    const bodies = this.printView ? [this.printView.shownBody] : allBodies;
    const pickableBodies = this.printView ? [] : allPickableBodies;
    this.usualBodies = [allBodies, allPickableBodies, isWireframe];

    clear(this.bodies);
    clear(this.pickableBodies);
    this.bodyMaterials.freeUnused();
    this.shownBodies = bodies;

    for (const { body, look } of bodies) {
      if (!isWireframe) {
        const faces = new BodyFaces(body, this.bodyMaterials.get(look));
        // The other transparent objects are drawn on the transparent bodies
        faces.renderOrder = -1;
        this.bodies.add(faces);
      }
      this.bodies.add(
        new BodyEdges(
          body,
          !isWireframe && isFaceted(body)
            ? this.facetEdgeMaterial
            : this.edgeMaterial,
        ),
      );
    }
    for (const body of pickableBodies) {
      this.pickableBodies.add(
        new BodyFaces(body, this.pickableMaterial),
        new BodyEdges(body, this.edgeMaterial),
      );
    }
    this.colorEdges();
    this.setSection(this.usualSectionPlane);
  }

  /** Shows a plane around the bodies. */
  setGuide(plane: Plane | undefined): void {
    clear(this.guide);

    if (plane) {
      this.guide.add(createGuide(plane, this.getBodiesBox()));
    }
    this.requestRender();
  }

  setHighlights(
    highlights: Highlight[],
    bodies: Body[],
    hoveredPlane?: BasePlane,
  ): void {
    clear(this.highlights);

    for (const { isHovered, item } of highlights) {
      const body = bodies.find(({ id }) => id === item.bodyId);

      if (!body) {
        continue;
      }
      const { face, hoveredFace, hoveredLine, line } = this.highlightMaterials;

      if (item.kind === 'edge') {
        this.highlights.add(
          new BodyEdges(
            body,
            isHovered ? hoveredLine : line,
            body.edges[item.index],
          ),
        );
      } else {
        this.highlights.add(
          new BodyFaces(
            body,
            isHovered ? hoveredFace : face,
            item.kind === 'face' ? body.faces[item.index] : undefined,
          ),
        );
      }
    }
    this.basePlaneObjects.forEach(({ material }, index) => {
      material.opacity = BASE_PLANES[index] === hoveredPlane ? 0.5 : 0.2;
    });
    this.requestRender();
  }

  setMouseSettings(settings: MouseSettings): void {
    this.mouseSettings = settings;
  }

  /** Replaces the bodies by the one to print, on its bed. */
  setPrintView(printView: PrintView | undefined): void {
    clear(this.print);

    if (printView) {
      this.print.add(...createPrintObjects(printView));
    }
    this.grid.visible = !printView;
    this.printView = printView;
    this.setBodies(...this.usualBodies);
  }

  /** Hides what is on the side that the normal of the plane points to. */
  setSection(usualPlane: Plane | undefined): void {
    const plane =
      usualPlane && this.printView
        ? this.printView.layPlane(usualPlane)
        : usualPlane;
    const clippingPlanes = plane ? [toMathPlane(plane).negate()] : null;
    this.sectionPlane = plane;
    this.usualSectionPlane = usualPlane;
    this.stencils.clear();
    clear(this.section);

    this.bodyMaterials.setClippingPlanes(clippingPlanes);
    [
      ...this.stencilMaterials,
      ...Object.values(this.highlightMaterials),
      ...Object.values(printMaterials),
      this.edgeMaterial,
      this.facetEdgeMaterial,
    ].forEach((material) => {
      material.clippingPlanes = clippingPlanes;
    });

    if (plane) {
      const size =
        2 *
        this.getBodiesBox()
          .expandByPoint(new Vector3(...plane.origin))
          .getSize(new Vector3())
          .length();

      this.bodies.children
        .filter((object) => object instanceof BodyFaces)
        .forEach(({ body, geometry }, index) => {
          const shownBody = this.shownBodies.find(
            (other) => other.body === body,
          )!;
          const cap = createCap(
            plane,
            size,
            this.bodyMaterials.getCap(shownBody.look, shownBody.index % 2 > 0),
          );
          const stencils = this.stencilMaterials.map(
            (stencilMaterial) => new Mesh(geometry, stencilMaterial),
          );
          // Each body is filled before the next one is marked
          [...stencils, cap].forEach((object, position) => {
            object.renderOrder = 3 * index + position + 1;
          });
          this.stencils.add(...stencils);
          this.section.add(
            cap,
            new LineSegments2(
              new LineSegmentsGeometry().setPositions(getOutline(body, plane)),
              this.sectionLineMaterial,
            ),
          );
        });
    }
    this.requestRender();
  }

  /** Bodies hide the sketches unless they are on top. */
  setSketches(sketches: SketchView[], areOnTop: boolean): void {
    const { default: material, hovered, selected } = this.sketchFillMaterials;
    clear(this.sketches);

    for (const {
      getLook,
      hoveredProfiles = [],
      plane,
      selectedProfiles = [],
      ...sketch
    } of sketches) {
      this.sketches.add(
        createSketchObject(
          plane,
          sketch,
          [
            { material },
            { material: selected, profiles: selectedProfiles },
            { material: hovered, profiles: hoveredProfiles },
          ],
          (part) => {
            const entity = 'size' in part ? part.lines[0] : part;
            const shape = sketch.shapes[entity.shape];
            const isFrame = shape.type === 'picture' && entity.kind === 'edge';

            // Only the sketch being edited has a look, and shows what changes it
            return isFrame && !getLook
              ? undefined
              : (isUsed(shape) && !isFrame
                  ? this.sketchLineMaterials
                  : this.dashedLineMaterials)[getLook?.(part) ?? 'default'];
          },
        ),
      );
    }
    [
      ...Object.values(this.sketchFillMaterials),
      ...Object.values(this.sketchLineMaterials),
      ...Object.values(this.dashedLineMaterials),
    ].forEach((sketchMaterial) => {
      sketchMaterial.depthTest = !areOnTop;
    });
    this.requestRender();
  }

  /** Lets the pointer draw instead of rotating the view when a plane is given. */
  setSketchPlane(plane: Plane | undefined): void {
    this.isSketching = plane !== undefined;
    this.grid.matrixAutoUpdate = false;
    this.grid.matrix.copy(getPlaneMatrix(plane ?? createPlane('XY')));
    this.controls.touches = {
      ONE: plane ? null : TOUCH.ROTATE,
      TWO: TOUCH.DOLLY_PAN,
    };
    this.updateLight();
    this.requestRender();
  }

  setTheme(theme: Theme): void {
    const { hoveredLine, hoveredProfile, sketch } = THEMES[theme];
    this.theme = theme;

    this.colorEdges();
    this.grid.material.uniforms.isOnLight.value = theme === 'light';
    this.highlightMaterials.hoveredLine.color.set(hoveredLine);
    this.sketchFillMaterials.default.color.set(sketch.default);
    this.sketchFillMaterials.hovered.color.set(hoveredProfile);
    Object.entries(sketch).forEach(([look, color]) => {
      this.dashedLineMaterials[look as SketchLook].color.set(color);
      this.sketchLineMaterials[look as SketchLook].color.set(color);
    });
    this.updateLight();
    this.requestRender();
  }

  /** Moves the camera there. */
  setView(view: CameraView): void {
    const { angles: to, target, zoom } = view;
    const from = this.getAngles();
    const fromTarget = this.controls.target.clone();
    const fromZoom = this.camera.zoom;
    const start = performance.now();
    const duration = window.matchMedia('(prefers-reduced-motion: reduce)')
      .matches
      ? 1
      : ANIMATION_MS;

    const animate = () => {
      const progress = Math.min((performance.now() - start) / duration, 1);
      const ratio = 1 - (1 - progress) ** 3;
      const direction = getViewDirection(interpolateAngles(from, to, ratio));

      this.camera.zoom = fromZoom * (zoom / fromZoom) ** ratio;
      this.controls.target.lerpVectors(fromTarget, target, ratio);
      this.camera.position
        .set(...direction)
        .multiplyScalar(CAMERA_DISTANCE)
        .add(this.controls.target);
      this.camera.updateProjectionMatrix();
      this.controls.update();
      this.onCameraChange();

      if (progress < 1) {
        this.animationId = requestAnimationFrame(animate);
      } else {
        this.goal = undefined;
      }
    };
    cancelAnimationFrame(this.animationId);
    this.goal = view;
    animate();
  }

  /** Calls the listener each time the camera moves. Returns how to stop. */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    listener();

    return () => this.listeners.delete(listener);
  }

  /** The bodies alone, or the sketches when there is none, always from the same side. */
  async takePicture(): Promise<Blob | undefined> {
    const { printView, theme } = this;

    if (printView) {
      this.setPrintView(undefined);
      const picture = this.takePicture();
      this.setPrintView(printView);

      return picture;
    }
    const { height, width } = PICTURE_SIZE;
    const subject =
      this.bodies.children.length > 0 ? this.bodies : this.sketches;
    const box = new Box3().setFromObject(subject);
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');

    if (box.isEmpty() || !context) {
      return;
    }
    const hiddenObjects = [
      this.grid,
      this.basePlanes,
      this.guide,
      this.highlights,
      ...(subject === this.bodies ? [this.sketches] : []),
    ].filter(({ visible }) => visible);
    const { angles, target, zoom } = this.frame(
      subject === this.bodies ? new Box3() : box,
      HOME_VIEW,
      PICTURE_SIZE,
      this.shownBodies,
    );
    const camera = new OrthographicCamera().copy(this.camera, false);

    camera.left = -width / 2;
    camera.right = width / 2;
    camera.top = height / 2;
    camera.bottom = -height / 2;
    camera.zoom = zoom / PICTURE_MARGIN;
    camera.position
      .set(...getViewDirection(angles))
      .multiplyScalar(CAMERA_DISTANCE)
      .add(target);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    // The light comes from the camera
    camera.add(this.light, this.light.target);
    this.scene.add(camera);

    // The view is back before the browser displays anything
    hiddenObjects.forEach((object) => (object.visible = false));
    this.setTheme('dark');
    this.setLight(LIGHT);
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(width, height, false);
    this.renderer.render(this.scene, camera);

    canvas.height = height;
    canvas.width = width;
    context.drawImage(this.renderer.domElement, 0, 0);

    hiddenObjects.forEach((object) => (object.visible = true));
    this.scene.remove(camera);
    this.camera.add(this.light, this.light.target);
    this.setTheme(theme);
    this.renderer.setPixelRatio(getPixelRatio());
    this.renderer.setSize(
      this.container.clientWidth,
      this.container.clientHeight,
    );
    this.renderer.render(this.scene, this.camera);

    return new Promise((resolve) =>
      canvas.toBlob((blob) => resolve(blob ?? undefined), 'image/webp'),
    );
  }

  private castRay(event: MouseEvent): Raycaster {
    const { height, left, top, width } = this.container.getBoundingClientRect();

    this.raycaster.setFromCamera(
      new Vector2(
        ((event.clientX - left) / width) * 2 - 1,
        1 - ((event.clientY - top) / height) * 2,
      ),
      this.camera,
    );
    this.raycaster.params.Line2 = {
      threshold: getTolerance(event, EDGE_TOLERANCE_PX),
    };

    return this.raycaster;
  }

  private colorEdges(): void {
    const isWireframe = this.usualBodies[2];
    this.edgeMaterial.color.set(
      isWireframe ? THEMES[this.theme].wireframe : '#18202a',
    );
  }

  /**
   * View filled by a box and by bodies, whose own box often has corners far
   * from them.
   */
  private frame(
    box: Box3,
    angles: ViewAngles,
    { height, width }: { height: number; width: number },
    bodies: ShownBody[] = [],
  ): CameraView {
    const view = new Matrix4().lookAt(
      new Vector3(...getViewDirection(angles)),
      new Vector3(),
      this.camera.up,
    );
    const inverseView = view.clone().invert();
    const seenBox = box.clone().applyMatrix4(inverseView);
    const point = new Vector3();

    for (const { body } of bodies) {
      for (let index = 0; index < body.vertices.length; index += 3) {
        seenBox.expandByPoint(
          point.fromArray(body.vertices, index).applyMatrix4(inverseView),
        );
      }
    }
    const target = seenBox.getCenter(new Vector3()).applyMatrix4(view);
    const size = seenBox.getSize(new Vector3());

    return {
      angles,
      target,
      zoom: Math.min(width / size.x, height / size.y),
    };
  }

  private getAngles(): ViewAngles {
    const { x, y, z } = this.camera.position
      .clone()
      .sub(this.controls.target)
      .normalize();
    return { azimuth: Math.atan2(x, -y), polar: Math.acos(z) };
  }

  private getBodiesBox(): Box3 {
    return new Box3().setFromObject(this.bodies);
  }

  private getPickedGroup(): Group {
    return this.pickableBodies.children.length > 0
      ? this.pickableBodies
      : this.bodies;
  }

  private hitFace(raycaster: Raycaster) {
    return raycaster
      .intersectObjects<BodyFaces>(
        this.getPickedGroup().children.filter(
          (object) => object instanceof BodyFaces,
        ),
      )
      .find(({ point }) => !this.isCut(point));
  }

  private isCut(point: Vector3): boolean {
    return (
      this.sectionPlane !== undefined &&
      toMathPlane(this.sectionPlane).distanceToPoint(point) > CUT_TOLERANCE
    );
  }

  private onCameraChange(): void {
    this.basePlanes.children.forEach((object) =>
      object.scale.setScalar(BASE_PLANE_SIZE_PX * this.unitsPerPixel),
    );
    this.grid.material.uniforms.size.value = this.gridStep;
    this.camera.updateMatrixWorld();
    this.listeners.forEach((listener) => listener());
    this.requestRender();
  }

  /** End of an edge under the pointer. A closed edge has none. */
  private pickEnd(
    event: MouseEvent,
    body: Body,
    edge: MeshEdge,
  ): Point3 | undefined {
    if (isClosedEdge(body, edge)) {
      return;
    }
    const { count, start } = edge;
    const { left, top } = this.container.getBoundingClientRect();
    const ends = [start, start + count - 1].map(
      (index) => [...body.lines.subarray(index * 3, index * 3 + 3)] as Point3,
    );

    return ends.find((end) => {
      const [x, y] = this.projectPoint(end);

      return (
        Math.hypot(event.clientX - left - x, event.clientY - top - y) <
        getTolerance(event, POINT_TOLERANCE_PX)
      );
    });
  }

  private pickProfile(
    event: MouseEvent,
    { id, plane, ...sketch }: SketchView,
  ): { distance: number; item: ProfileSelection } | undefined {
    const point = this.getPlanePoint(event, plane);
    const index = point ? findShapeAt(getClosedShapes(sketch), point) : -1;

    if (index >= 0) {
      return {
        distance: this.raycaster.ray.distanceToPlane(toMathPlane(plane))!,
        item: { index, kind: 'profile', sketchId: id },
      };
    }
  }

  private requestRender(): void {
    if (!this.isRenderRequested) {
      this.isRenderRequested = true;
      requestAnimationFrame(() => {
        this.isRenderRequested = false;
        // The dashes keep the same size on the screen
        Object.values(this.dashedLineMaterials).forEach((material) => {
          material.dashScale = this.camera.zoom;
        });
        this.renderer.render(this.scene, this.camera);
      });
    }
  }

  private resize(): void {
    const { clientHeight, clientWidth } = this.container;

    this.camera.left = -clientWidth / 2;
    this.camera.right = clientWidth / 2;
    this.camera.top = clientHeight / 2;
    this.camera.bottom = -clientHeight / 2;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(clientWidth, clientHeight);
    this.onCameraChange();
  }

  private setLight({ bodies, environment }: typeof LIGHT): void {
    this.light.intensity = bodies;
    this.scene.environmentIntensity = environment;
  }

  private updateLight(): void {
    this.setLight(this.isSketching ? THEMES[this.theme].sketchLight : LIGHT);
  }
}

function clear(group: Group): void {
  group.traverse((object) => {
    if (object instanceof Mesh) {
      (object as Mesh).geometry.dispose();
    }
  });
  group.clear();
}

/** Unit square, scaled so that its size stays the same on the screen. */
function createBasePlaneObject(
  basePlane: BasePlane,
): Mesh<PlaneGeometry, MeshBasicMaterial> {
  const object = new Mesh(
    new PlaneGeometry(1, 1).translate(0.5, 0.5, 0),
    new MeshBasicMaterial({
      color: '#4fb3ff',
      depthWrite: false,
      side: DoubleSide,
      transparent: true,
    }),
  );
  object.quaternion.setFromRotationMatrix(
    getPlaneMatrix(createPlane(basePlane)),
  );
  return object;
}

function createSketchFillMaterial(
  color: string,
  opacity: number,
): MeshBasicMaterial {
  return new MeshBasicMaterial({
    color,
    depthWrite: false,
    opacity,
    side: DoubleSide,
    transparent: true,
  });
}

/** Transparent so that it is drawn after the bodies. */
function createSketchLineMaterials(
  dashed = false,
): Record<SketchLook, LineMaterial> {
  const create = (color: string, linewidth: number) =>
    new LineMaterial({
      color,
      dashed,
      dashSize: 7,
      gapSize: 5,
      linewidth,
      transparent: true,
    });

  return {
    default: create(THEMES.dark.sketch.default, 2),
    defined: create(THEMES.dark.sketch.defined, 2),
    hovered: create(THEMES.dark.sketch.hovered, 2.5),
    projected: create(THEMES.dark.sketch.projected, 2),
    removed: create(THEMES.dark.sketch.removed, 3.5),
    selected: create(THEMES.dark.sketch.selected, 2.5),
  };
}

/** Index of the edge or of the face that contains a point of the mesh. */
function findGroup(groups: MeshGroup[], position: number): number {
  return groups.findIndex(
    ({ count, start }) => position >= start && position < start + count,
  );
}

function getPixelRatio(): number {
  return Math.min(window.devicePixelRatio, 2);
}

function isFaceted({ faces }: Body): boolean {
  const facets = faces.filter(
    ({ edges, normal }) => normal && edges.length <= 4,
  );
  return facets.length > FACETS_MIN;
}

function toMathPlane({ normal, origin }: Plane): MathPlane {
  return new MathPlane().setFromNormalAndCoplanarPoint(
    new Vector3(...normal),
    new Vector3(...origin),
  );
}
