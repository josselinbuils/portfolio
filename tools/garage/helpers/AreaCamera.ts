import { Camera, Matrix4, Vector3, Vector4 } from 'three';
import { rayStruct, wgslTagFn } from 'three-mesh-bvh/webgpu';
import { uniform } from 'three/tsl';

import { type Area } from '@/apps/Garage/utils/getView';

/** Sees a part of what is all around. */
export class AreaCamera extends Camera {
  constructor(private readonly area: Area) {
    super();
  }

  /** Where the path tracer sends its rays. */
  getCameraRayFn() {
    const { height, width, x, y } = this.area;
    const area = uniform(new Vector4(x, y, width, height));
    const toWorld = uniform(new Matrix4());

    return {
      fn: wgslTagFn /* wgsl */ `
        fn getCameraRay(pixel: vec2u, sample: vec2f, resolution: vec2f, ray: ptr<function, ${rayStruct}>) -> bool {
          let place = ${area}.xy + ${area}.zw * (vec2f(pixel) + sample) / resolution;
          let angles = (place - 0.5) * vec2f(6.2831853, 3.1415927);
          let direction = vec3f(cos(angles.y) * cos(angles.x), sin(angles.y), cos(angles.y) * sin(angles.x));

          ray.origin = (${toWorld} * vec4f(0.0, 0.0, 0.0, 1.0)).xyz;
          ray.direction = (${toWorld} * vec4f(direction, 0.0)).xyz;
          ray.maxDist = 0.0;
          return true;
        }
      `,
      getRayOriginBounds: (
        target: { set: (min: Vector3, max: Vector3) => unknown },
        toBounds: Matrix4,
      ) => {
        toBounds.copy(this.matrixWorld);
        return target.set(new Vector3(), new Vector3());
      },
      update: () => {
        toWorld.value.copy(this.matrixWorld);
        return false;
      },
    };
  }
}
