import {
  type BufferGeometry,
  Color,
  Group,
  type Material,
  Mesh,
  MeshPhysicalMaterial,
  PerspectiveCamera,
  Scene,
  Vector3,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import { type Scene3D } from '../../Viewport/helpers/Scene3D';
import { getViewDirection, HOME_VIEW } from '../../Viewport/helpers/viewAngles';
import { createEnvironment } from './createEnvironment';
import { createFloor } from './createFloor';
import { createModel } from './createModel';
import { type Engine, PICTURE_SIZE, type Stage } from './Engine';
import { frameCamera } from './frameCamera';
import { getLamps, type StudioId, STUDIOS } from './studios';

const FIELD_OF_VIEW = 20;
/** Just above the floor. */
const MAX_POLAR = 1.54;
const UP = new Vector3(0, 1, 0);

export type RenderListeners = {
  /** Another one has to be opened, a basic one. */
  onFail: () => void;
  /** Undefined once it does not show the view anymore. */
  onPicture: (picture: Blob | undefined) => void;
  /** From 0 to 1. */
  onProgress: (progress: number) => void;
};

/** Takes a realistic picture of the visible bodies, that can be turned with the pointer. */
export class Render {
  /** Tells whether a picture is still the one of the view. */
  private changeCount = 0;
  private readonly controls: OrbitControls;
  private frameId = 0;
  private isClosed = false;
  private isMoved = false;
  private stage?: Stage;
  /** Turns in front of the camera, so that the light always comes from the same side of the picture. */
  private readonly turntable = new Group();
  /** Turns around the model instead. */
  private readonly view = new PerspectiveCamera(
    FIELD_OF_VIEW,
    PICTURE_SIZE.width / PICTURE_SIZE.height,
    1,
    2000,
  );

  private constructor(
    private readonly engine: Engine,
    container: HTMLElement,
    scene3D: Scene3D,
    private readonly listeners: RenderListeners,
  ) {
    const { canvas } = engine;
    const bodies = scene3D.visibleBodies;
    const { azimuth, polar } = scene3D.getView().angles;
    const [x, y, z] = getViewDirection({
      azimuth,
      polar: Math.min(polar, MAX_POLAR),
    });

    const model = createModel(bodies);
    this.turntable.add(model);
    this.view.position.set(x, z, -y);
    this.view.lookAt(0, 0, 0);
    container.append(canvas);

    // Before the controls, which look at the button once it is pressed
    canvas.addEventListener('pointerdown', (event) =>
      scene3D.prepareControls(event, this.controls),
    );
    this.controls = new OrbitControls(this.view, canvas);
    this.controls.target.copy(
      frameCamera(
        this.view,
        bodies.map(({ body }) => body.vertices),
        model.matrixWorld,
      ),
    );
    this.controls.minDistance = 5;
    this.controls.maxDistance = 350;
    this.controls.update();
    this.controls.addEventListener('change', () => {
      this.changeCount++;
      this.isMoved = true;
      this.requestFrame();
    });
    this.controls.addEventListener('end', () => {
      this.controls.zoomSpeed = 1;
    });
  }

  /** A basic one works in all the browsers. Fails when the other one does not. */
  static async open(
    container: HTMLElement,
    scene3D: Scene3D,
    isBasic: boolean,
    listeners: RenderListeners,
  ): Promise<Render> {
    const engine = isBasic
      ? (await import('./createRasterizer')).createRasterizer()
      : await (await import('./createTracer')).createTracer(listeners.onFail);

    return new Render(engine, container, scene3D, listeners);
  }

  dispose(): void {
    this.isClosed = true;
    cancelAnimationFrame(this.frameId);
    this.controls.dispose();
    this.engine.canvas.remove();
    this.engine.dispose();
    freeStage(this.stage);
  }

  async setStudio(id: StudioId): Promise<void> {
    const studio = STUDIOS[id];
    const oldStage = this.stage;
    const scene = new Scene();
    const camera = this.view.clone();

    if (studio.floor) {
      scene.add(createFloor(studio.floor));
      scene.background = new Color(studio.floor.color);
    }
    scene.add(this.turntable);
    this.controls.maxPolarAngle = studio.floor ? MAX_POLAR : Math.PI;
    this.controls.update();
    this.stage = {
      camera,
      environment: createEnvironment(studio.ambient, getLamps(studio)),
      scene,
      studio,
    };
    this.changeCount++;
    this.isMoved = false;
    this.placeCamera(this.stage);
    this.listeners.onPicture(undefined);
    this.listeners.onProgress(0);

    try {
      await this.engine.setStage(this.stage);
    } catch {
      this.listeners.onFail();
    }
    freeStage(oldStage);

    if (!this.isClosed) {
      this.requestFrame();
    }
  }

  private readonly drawFrame = (): void => {
    this.frameId = 0;

    if (this.isMoved && this.stage) {
      this.isMoved = false;
      this.placeCamera(this.stage);
      this.engine.update();
      this.listeners.onPicture(undefined);
    }
    const progress = this.engine.drawFrame();
    this.listeners.onProgress(progress);

    if (progress < 1) {
      this.requestFrame();
      return;
    }
    const { changeCount } = this;

    // In the same task as the drawing, that the canvas does not keep
    this.engine.canvas.toBlob((blob) => {
      if (blob && changeCount === this.changeCount && !this.isClosed) {
        this.listeners.onPicture(blob);
      }
    });
  };

  private placeCamera({ camera }: Stage): void {
    const turn = HOME_VIEW.azimuth - this.controls.getAzimuthalAngle();

    this.turntable.rotation.y = turn;
    this.turntable.updateMatrixWorld();
    camera.position.copy(this.view.position).applyAxisAngle(UP, turn);
    camera.quaternion.copy(this.view.quaternion);
    camera.rotateOnWorldAxis(UP, turn);
    camera.updateMatrixWorld();
  }

  private requestFrame(): void {
    this.frameId ||= requestAnimationFrame(this.drawFrame);
  }
}

function freeMeshes(parent: Group | Scene): void {
  parent.traverse((object) => {
    if (object instanceof Mesh) {
      const { geometry, material } = object as Mesh<BufferGeometry, Material>;
      geometry.dispose();

      if (material instanceof MeshPhysicalMaterial) {
        material.map?.dispose();
      }
      material.dispose();
    }
  });
}

function freeStage(stage: Stage | undefined): void {
  if (stage) {
    stage.environment.dispose();
    freeMeshes(stage.scene);
  }
}
