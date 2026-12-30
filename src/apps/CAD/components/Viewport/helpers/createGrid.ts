import { DoubleSide, Mesh, PlaneGeometry, ShaderMaterial } from 'three';

const MIN_STEP_PX = 5;
const SIZE = 100_000;

export type Grid = Mesh<PlaneGeometry, ShaderMaterial>;

/** Endless grid, with a major line every ten steps. */
export function createGrid(): Grid {
  const material = new ShaderMaterial({
    depthWrite: false,
    fragmentShader: `
      uniform bool isOnLight;
      uniform float size;
      varying vec2 point;

      float getLine(float spacing) {
        vec2 width = fwidth(point) / spacing;
        vec2 distance = abs(fract(point / spacing - 0.5) - 0.5) / width;
        // Too dense lines are faded out
        vec2 visibility = 1.0 - smoothstep(0.1, 0.5, width);
        vec2 lines = (1.0 - min(distance, 1.0)) * visibility;
        return max(lines.x, lines.y);
      }

      void main() {
        vec2 axes = 1.0 - min(abs(point) / fwidth(point) / 1.2, 1.0);
        vec3 color = isOnLight ? vec3(0.2, 0.27, 0.35) : vec3(0.72, 0.8, 0.9);
        vec3 xColor = isOnLight ? vec3(0.85, 0.2, 0.2) : vec3(0.93, 0.36, 0.36);
        vec3 yColor = isOnLight ? vec3(0.2, 0.6, 0.2) : vec3(0.45, 0.8, 0.42);
        float alpha = max(getLine(size) * 0.1, getLine(size * 10.0) * 0.24);

        color = mix(color, xColor, axes.y);
        color = mix(color, yColor, axes.x);
        gl_FragColor = vec4(color, max(alpha, max(axes.x, axes.y) * 0.85));
      }
    `,
    side: DoubleSide,
    transparent: true,
    uniforms: { isOnLight: { value: false }, size: { value: 1 } },
    vertexShader: `
      varying vec2 point;

      void main() {
        point = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
  });

  return new Mesh(new PlaneGeometry(SIZE, SIZE), material);
}

/** Smallest round step that stays readable. */
export function getGridStep(unitsPerPixel: number): number {
  const minStep = unitsPerPixel * MIN_STEP_PX;
  const decade = 10 ** Math.floor(Math.log10(minStep));

  return [decade, decade * 5, decade * 10].find((step) => step >= minStep)!;
}
