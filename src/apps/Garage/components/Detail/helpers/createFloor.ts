import {
  CircleGeometry,
  type ShaderMaterial,
  type Texture,
  Vector2,
} from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

/** What the textures of the shades show, in metres. */
const SHADE_SIZE = new Vector2(3.4, 5.6);

const vertexShader = `
  uniform mat4 textureMatrix;
  varying vec2 vFloor;
  varying vec4 vMirror;

  void main() {
    vFloor = position.xy;
    vMirror = textureMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/** The floor itself is on the picture behind: only darkens it, and adds the reflection of the vehicle. */
const fragmentShader = `
  #include <common>

  const float REFLECTIVITY = 0.15;
  const int SAMPLES = 64;

  uniform sampler2D shade;
  uniform vec2 shadeSize;
  uniform sampler2D tDiffuse;
  varying vec2 vFloor;
  varying vec4 vMirror;

  void main() {
    vec2 at = vMirror.xy / vMirror.w;
    float turn = PI2 * rand(gl_FragCoord.xy);
    // The further from the vehicle, the more the floor blurs it
    float blur = 0.006 + 0.05 * smoothstep(0.3, 3.0, length(vFloor));
    vec4 mirror = vec4(0.0);

    for (int i = 0; i < SAMPLES; i++) {
      float angle = turn + 2.39996 * float(i);
      float radius = blur * sqrt((float(i) + 0.5) / float(SAMPLES));
      mirror += texture2D(tDiffuse, at + radius * vec2(cos(angle), 1.6 * sin(angle)));
    }
    mirror *= REFLECTIVITY / float(SAMPLES);

    float light = texture2D(shade, vFloor / shadeSize + 0.5).r;
    gl_FragColor = vec4(mirror.rgb, 1.0 - light * (1.0 - mirror.a));

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createFloor() {
  const floor = new Reflector(new CircleGeometry(7, 48), {
    shader: {
      fragmentShader,
      uniforms: {
        color: { value: null },
        shade: { value: null },
        shadeSize: { value: SHADE_SIZE },
        tDiffuse: { value: null },
        textureMatrix: { value: null },
      },
      vertexShader,
    },
    textureHeight: 1024,
    textureWidth: 1024,
  });
  const material = floor.material as ShaderMaterial;

  material.premultipliedAlpha = true;
  material.transparent = true;
  floor.renderOrder = -1;
  floor.rotation.x = -Math.PI / 2;

  return {
    mesh: floor,
    setShade(shade: Texture) {
      material.uniforms.shade.value = shade;
    },
  };
}
