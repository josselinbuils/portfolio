import {
  type Box3,
  DoubleSide,
  EdgesGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Vector3,
} from 'three';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';

import { type Plane } from '../../../types/Model';
import { getPlaneMatrix } from './getPlaneMatrix';

const COLOR = '#ffb02e';
const MARGIN = 1.1;

const fillMaterial = new MeshBasicMaterial({
  color: COLOR,
  depthWrite: false,
  opacity: 0.12,
  side: DoubleSide,
  transparent: true,
});
const lineMaterial = new LineMaterial({
  color: COLOR,
  linewidth: 1.4,
  transparent: true,
});

/** Shows a plane, large enough to go through a box. */
export function createGuide(plane: Plane, box: Box3): Group {
  const matrix = getPlaneMatrix(plane);
  const flatBox = box.clone().applyMatrix4(matrix.clone().invert());
  const center = flatBox.getCenter(new Vector3());
  const size = flatBox.getSize(new Vector3()).multiplyScalar(MARGIN);
  const geometry = new PlaneGeometry(size.x, size.y).translate(
    center.x,
    center.y,
    0,
  );

  const guide = new Group().add(
    new Mesh(geometry, fillMaterial),
    new LineSegments2(
      new LineSegmentsGeometry().fromEdgesGeometry(new EdgesGeometry(geometry)),
      lineMaterial,
    ),
  );
  guide.applyMatrix4(matrix);

  return guide;
}
