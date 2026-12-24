import { BufferAttribute, BufferGeometry, type Material, Mesh } from 'three';
import { type LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';

import { type Body, type MeshGroup } from '../../../types/Model';

/** Edges of a body, or only the given one. */
export class BodyEdges extends LineSegments2 {
  constructor(
    readonly body: Body,
    material: LineMaterial,
    edge?: MeshGroup,
  ) {
    const lines = edge
      ? body.lines.subarray(edge.start * 3, (edge.start + edge.count) * 3)
      : body.lines;
    super(new LineSegmentsGeometry().setPositions(lines), material);
  }
}

/** Faces of a body, or only the given one. */
export class BodyFaces extends Mesh {
  constructor(
    readonly body: Body,
    material: Material,
    face?: MeshGroup,
  ) {
    const { normals, triangles, vertices } = body;
    const geometry = new BufferGeometry()
      .setAttribute('position', new BufferAttribute(vertices, 3))
      .setAttribute('normal', new BufferAttribute(normals, 3))
      .setIndex(
        new BufferAttribute(
          face
            ? triangles.subarray(face.start, face.start + face.count)
            : triangles,
          1,
        ),
      );
    super(geometry, material);
  }
}
