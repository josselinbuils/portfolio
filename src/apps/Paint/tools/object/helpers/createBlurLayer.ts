import fragmentShader from './createBlurLayer.frag?raw';
import { type DepthMap } from './vision/helpers/depth';

const FOCUS_MARGIN = 0.05; // of the object, too close or too far to be trusted
const MIN_RANGE = 0.25; // of the depths of the image
const OBJECT_MARGIN = 3; // in pixels of the depth map
const OUTPUT_SIZE = 2048;
const STRENGTH = 0.015; // largest radius, relative to the image

const VERTEX_SHADER = `#version 300 es
void main() {
  gl_Position = vec4(ivec2(gl_VertexID & 1, gl_VertexID >> 1) * 4 - 1, 0, 1);
}`;

/**
 * Returns what to draw over the whole image to blur what is not at the depth of
 * the object.
 */
export function createBlurLayer(
  image: HTMLCanvasElement,
  object: Path2D,
  depth: DepthMap,
): OffscreenCanvas {
  const scale = OUTPUT_SIZE / Math.max(image.height, image.width);
  const height = Math.max(1, Math.round(image.height * scale));
  const width = Math.max(1, Math.round(image.width * scale));
  const gl = new OffscreenCanvas(width, height).getContext('webgl2');

  if (!gl) {
    throw new Error(
      'The blur needs WebGL 2, which this browser does not provide.',
    );
  }

  const program = createProgram(gl);
  const textures = {
    blurMap: toBlurMap(image, object, depth),
    image: draw(width, height, (context) =>
      context.drawImage(image, 0, 0, width, height),
    ).canvas,
    mask: draw(width, height, (context) => {
      context.scale(width / image.width, height / image.height);
      context.fill(object);
    }).canvas,
  };

  gl.useProgram(program);
  gl.uniform1f(
    gl.getUniformLocation(program, 'radius'),
    STRENGTH * OUTPUT_SIZE,
  );

  Object.entries(textures).forEach(([name, source], unit) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      name === 'image' ? gl.SRGB8_ALPHA8 : gl.RGBA8,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      source,
    );
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      gl.LINEAR_MIPMAP_LINEAR,
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(gl.getUniformLocation(program, name), unit);
  });

  gl.drawArrays(gl.TRIANGLES, 0, 3);

  // A copy, as losing the context empties its canvas
  const { canvas } = draw(width, height, (context) =>
    context.drawImage(gl.canvas, 0, 0),
  );

  gl.getExtension('WEBGL_lose_context')?.loseContext();

  return canvas;
}

function createProgram(gl: WebGL2RenderingContext): WebGLProgram {
  const program = gl.createProgram();

  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX_SHADER],
    [gl.FRAGMENT_SHADER, fragmentShader],
  ] as const) {
    const shader = gl.createShader(type)!;

    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error('This device could not blur the image.');
  }
  return program;
}

function draw(
  width: number,
  height: number,
  callback: (context: OffscreenCanvasRenderingContext2D) => void,
): OffscreenCanvasRenderingContext2D {
  const context = new OffscreenCanvas(width, height).getContext('2d')!;

  context.imageSmoothingQuality = 'high';
  callback(context);

  return context;
}

/** Turns the depths into amounts of blur, none at those of the object. */
function toBlurMap(
  image: HTMLCanvasElement,
  object: Path2D,
  { data, height, width }: DepthMap,
): ImageData {
  const blurMap = draw(width, height, (context) => {
    context.scale(width / image.width, height / image.height);
    context.lineJoin = 'round';
    context.lineWidth = (OBJECT_MARGIN * 2 * image.width) / width;
    context.strokeStyle = 'rgb(0 0 0 / 50%)';
    context.stroke(object);
    context.fill(object);
  }).getImageData(0, 0, width, height);
  const pixels = blurMap.data;
  const inside = data.filter((_, i) => pixels[i * 4 + 3] > 191).sort();
  const [far, near] = [FOCUS_MARGIN, 1 - FOCUS_MARGIN].map(
    (ratio) => inside[Math.floor(ratio * inside.length)] ?? 0,
  );
  const min = data.reduce((a, b) => Math.min(a, b));
  const max = data.reduce((a, b) => Math.max(a, b));
  const range = Math.max(far - min, (max - min) * MIN_RANGE) || 1;

  data.forEach((depth, i) => {
    pixels[i * 4] = ((far - depth) / range) * 255;
    pixels[i * 4 + 1] = ((depth - near) / range) * 255;
    pixels[i * 4 + 2] = pixels[i * 4 + 3];
    pixels[i * 4 + 3] = 255;
  });
  return blurMap;
}
