import {
  BackSide,
  Color,
  Mesh,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from 'three';

/** To the sun, at the end of the afternoon. */
export const SUN_DIRECTION = new Vector3(-0.72, 0.5, 0.42).normalize();
export const SUN_COLOR = '#ffdcae';
export const SUN_INTENSITY = 3.4;
/** Of the sky just above the hills. */
export const HAZE = new Color('#e3d3b8');

const vertexShader = `
  varying vec3 vDirection;

  void main() {
    vDirection = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = `
  uniform vec3 haze;
  uniform float light;
  uniform vec3 sun;
  varying vec3 vDirection;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float noise(vec2 p) {
    vec2 cell = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(cell), hash(cell + vec2(1.0, 0.0)), f.x),
      mix(hash(cell + vec2(0.0, 1.0)), hash(cell + vec2(1.0)), f.x),
      f.y
    );
  }

  float clouds(vec2 p) {
    float sum = 0.0;
    float weight = 0.5;
    for (int i = 0; i < 5; i++) {
      sum += weight * noise(p);
      p = mat2(1.6, 1.2, -1.2, 1.6) * p;
      weight *= 0.5;
    }
    return sum;
  }

  void main() {
    vec3 direction = normalize(vDirection);
    float height = max(direction.y, 0.0);
    float toSun = max(dot(direction, sun), 0.0);
    vec3 color = mix(haze, vec3(0.33, 0.52, 0.74), smoothstep(0.0, 0.42, height));
    color = mix(color, vec3(0.13, 0.28, 0.53), smoothstep(0.3, 1.0, height));

    vec2 at = direction.xz / (height + 0.16);
    float cover = smoothstep(0.5, 0.78, clouds(at * 1.1 + 3.0));
    vec3 cloud = mix(vec3(0.72, 0.7, 0.72), vec3(1.25, 1.12, 0.94), 0.35 + 0.65 * toSun);
    color = mix(color, cloud, cover * 0.75 * smoothstep(0.03, 0.2, height));

    // What the vehicles reflect of the ground
    color = mix(color, vec3(0.13, 0.13, 0.08), smoothstep(0.0, -0.06, direction.y));
    color += vec3(1.0, 0.74, 0.42) * (0.35 * pow(toSun, 6.0) + 3.0 * pow(toSun, 420.0));
    gl_FragColor = vec4(light * color, 1.0);

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** Without any sun when it has no direction. Its light is one as it is seen. */
export function createSky(sun = SUN_DIRECTION, light = 1): Mesh {
  return new Mesh(
    new SphereGeometry(900, 48, 24),
    new ShaderMaterial({
      depthWrite: false,
      fragmentShader,
      side: BackSide,
      uniforms: {
        haze: { value: HAZE },
        light: { value: light },
        sun: { value: sun },
      },
      vertexShader,
    }),
  );
}
