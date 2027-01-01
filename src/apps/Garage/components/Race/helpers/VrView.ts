import {
  Euler,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  type PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  Scene,
  Vector3,
  type WebGLRenderer,
} from 'three';

import { type Vehicle } from '../../../vehicles';
import { drawPlate, PLATE_SIZE } from './drawPlate';
import { drawTexture } from './drawTexture';
import { type RaceView } from './RaceSession';

/** Close enough for a steering wheel, in metres. */
const NEAR = 0.05;
/** Where the plate is, from the eyes: on the road ahead, or next to the steering wheel. */
const PLATES = {
  ahead: { place: new Vector3(0, -0.1, -3.6), width: 1.5 },
  aside: { place: new Vector3(0.29, -0.165, -0.5), width: 0.17 },
};

/** What a headset shows on a seat. */
export class VrView {
  private readonly holder = new Object3D();
  private isCentered = false;
  private readonly plate: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly plateScene = new Scene();
  private readonly screenNear: number;

  constructor(
    private readonly renderer: WebGLRenderer,
    private readonly camera: PerspectiveCamera,
    private readonly seat: Object3D,
    private readonly vehicle: Vehicle,
  ) {
    this.plate = new Mesh(
      new PlaneGeometry(1, PLATE_SIZE.height / PLATE_SIZE.width),
      new MeshBasicMaterial({
        map: drawTexture(PLATE_SIZE.width, PLATE_SIZE.height, (context) =>
          drawPlate(context, vehicle),
        ),
        toneMapped: false,
        transparent: true,
      }),
    );
    this.holder.matrixAutoUpdate = false;
    this.holder.add(this.plate);
    this.plateScene.add(this.holder);
    this.screenNear = camera.near;
    camera.near = NEAR;
    seat.add(camera);
  }

  /** What is in front of the visitor becomes the front of the vehicle. */
  center(): void {
    this.isCentered = false;
  }

  /** Gives the camera back to the screen. */
  dispose(): void {
    this.camera.near = this.screenNear;
    this.camera.removeFromParent();
    this.plate.material.map!.dispose();
  }

  /** To call before the picture is drawn. */
  prepare(): void {
    const { xr } = this.renderer;
    const space = xr.getReferenceSpace();
    const pose = space && xr.getFrame().getViewerPose(space);

    if (this.isCentered || !pose) {
      return;
    }
    const { orientation, position } = pose.transform;
    const { w, x, y, z } = orientation;
    const { y: turn } = new Euler().setFromQuaternion(
      new Quaternion(x, y, z, w),
      'YXZ',
    );
    xr.setReferenceSpace(
      space.getOffsetReferenceSpace(
        new XRRigidTransform(
          position,
          new Quaternion().setFromEuler(new Euler(0, turn, 0)),
        ),
      ),
    );
    this.isCentered = true;
  }

  /** Draws the plate over the picture. */
  render(): void {
    const { camera, holder, plateScene, renderer, seat } = this;

    holder.matrix.copy(seat.matrixWorld);
    renderer.autoClear = false;
    renderer.render(plateScene, camera);
    renderer.autoClear = true;
  }

  /** Writes it on the plate, without a view until the start. */
  show(view?: RaceView): void {
    const { holder, plate, vehicle } = this;
    const map = plate.material.map!;
    const isRacing =
      view !== undefined &&
      view.time >= 0 &&
      view.ranking.every(
        (racer) => racer.vehicle !== vehicle || racer.finishTime === undefined,
      );
    const { place, width } = PLATES[isRacing ? 'aside' : 'ahead'];

    drawPlate(
      (map.image as HTMLCanvasElement).getContext('2d')!,
      vehicle,
      view,
    );
    map.needsUpdate = true;
    plate.position.copy(place);
    plate.scale.setScalar(width);
    // Towards the eyes
    plate.lookAt(new Vector3().setFromMatrixPosition(holder.matrix));
  }
}
