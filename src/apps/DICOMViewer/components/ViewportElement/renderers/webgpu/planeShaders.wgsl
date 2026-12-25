@group(0) @binding(0) var pixelDataTexture: texture_3d<i32>;
@group(0) @binding(1) var<storage, read> frames: array<Frame>;
@group(0) @binding(2) var<storage, read> lut: array<f32>;
@group(0) @binding(3) var<uniform> image: Image;
@group(0) @binding(4) var<uniform> properties: RenderingProperties;
@group(0) @binding(5) var<uniform> viewport: Viewport;
@group(0) @binding(6) var<uniform> volume: Volume;

const MIN_FLOAT_VALUE = -2e31;

struct Frame {
  columns: f32,
  imageOrientationX: vec3<f32>,
  imageOrientationY: vec3<f32>,
  imagePosition: vec3<f32>,
  rescaleIntercept: f32,
  rescaleSlope: f32,
  rows: f32,
}

struct Image {
  xAxis: vec3<f32>,
  yAxis: vec3<f32>,
}

struct Viewport {
  worldOrigin: vec3<f32>,
}

struct Volume {
  firstVoxelCenter: vec3<f32>,
  orientationZ: vec3<f32>,
  voxelSpacing: vec3<f32>,
}

struct RenderingProperties {
  clipHeight: f32,
  clipWidth: f32,
  clipX: f32,
  clipY: f32,
  leftLimit: f32,
  rightLimit: f32,
}

@vertex
fn vertex(@builtin(vertex_index) vertexIndex: u32) -> @builtin(position) vec4<f32> {
  let pos = array<vec2<f32>, 6>(
    vec2(0, 0),
    vec2(1, 0),
    vec2(0, 1),
    vec2(0, 1),
    vec2(1, 0),
    vec2(1, 1),
  );
  let imageAreaMat = mat3x3(
    properties.clipWidth, 0, 0, 0, properties.clipHeight, 0, properties.clipX,
    properties.clipY, 1
  );

  return vec4<f32>(imageAreaMat * vec3<f32>(pos[vertexIndex], 1), 1);
}

@fragment
fn fragment(@builtin(position) position: vec4<f32>) -> @location(0) vec4<f32> {
  let pointLPS = getPointLPS(
    viewport.worldOrigin,
    image.xAxis,
    image.yAxis,
    position[0],
    position[1],
  );

  // The surroundings of the volume stay black, whatever the colors
  if (!isInVolume(pointLPS)) {
    discard;
  }

  let rawValue = max(getLPSPixelValue(pointLPS), properties.leftLimit);

  return applyLUT(rawValue);
}

fn applyLUT(rawValue: f32) -> vec4<f32> {
  let lutIndex = u32(floor(clamp(
    rawValue - properties.leftLimit, 0,
    properties.rightLimit - properties.leftLimit - 1
  )) * 3);

  return vec4(
    lut[lutIndex] / 255, lut[lutIndex + 1] / 255, lut[lutIndex + 2] / 255, 1
  );
}

// See https://helloacm.com/cc-function-to-compute-the-bilinear-interpolation/
fn bilinearInterpolate(
  c00: f32, c01: f32, c10: f32, c11: f32,x0: f32, x1: f32, y0: f32, y1: f32,
  x: f32, y: f32
) -> f32 {
  return (
    c00 * (x1 - x) * (y1 - y) +
    c10 * (x - x0) * (y1 - y) +
    c01 * (x1 - x) * (y - y0) +
    c11 * (x - x0) * (y - y0)
  ) / ((x1 - x0) * (y1 - y0));
}

fn getLPSPixelValue(pointLPS: vec3<f32>) -> f32 {
  let frameIndexVector = (pointLPS - volume.firstVoxelCenter) /
    volume.voxelSpacing * volume.orientationZ;

  let frameIndex = frameIndexVector[0] + frameIndexVector[1] +
    frameIndexVector[2];

  let frameIndex0 = floor(frameIndex);
  let frameIndex1 = ceil(frameIndex);

  if (frameIndex0 == frameIndex1) {
    return getRawValue(pointLPS, frameIndex);
  }

  let rawValue1 = getRawValue(pointLPS, frameIndex0);
  let rawValue2 = getRawValue(pointLPS, frameIndex1);

  if (rawValue1 == MIN_FLOAT_VALUE) {
    return rawValue2;
  }
  if (rawValue2 == MIN_FLOAT_VALUE) {
    return rawValue1;
  }
  return linearInterpolate(rawValue1, rawValue2, frameIndex % 1);
}

fn getPixelValue(x: f32, y: f32, z:f32) -> f32 {
  return f32(textureLoad(pixelDataTexture, vec3(u32(x), u32(y), u32(z)), 0)[0]);
}

fn getPointLPS(
  worldOrigin: vec3<f32>, xAxis: vec3<f32>, yAxis: vec3<f32>, x: f32,
  y: f32,
) -> vec3<f32> {
  return worldOrigin + xAxis * x + yAxis * y;
}

fn getRawValue(pointLPS: vec3<f32>, frameIndex: f32) -> f32 {
  let frameIndexUnsigned = u32(frameIndex);

  if (frameIndex < 0 || frameIndexUnsigned >= arrayLength(&frames)) {
    return MIN_FLOAT_VALUE;
  }

  let frame = frames[frameIndexUnsigned];

  let imagePositionToPoint = (pointLPS - frame.imagePosition) /
    volume.voxelSpacing;

  let xVector = imagePositionToPoint * frame.imageOrientationX;
  let x = xVector[0] + xVector[1] + xVector[2];

  let yVector = imagePositionToPoint * frame.imageOrientationY;
  let y = yVector[0] + yVector[1] + yVector[2];

  let x0 = floor(x);
  let y0 = floor(y);

  let x1 = ceil(x);
  let y1 = ceil(y);

  if (
    x0 >= 0 && x0 < frame.columns &&
    x1 >= 0 && x1 < frame.columns &&
    y0 >= 0 && y0 < frame.rows &&
    y1 >= 0 && y1 < frame.rows
  ) {
    if (x1 == x0 || y1 == y0) {
      let c0 = getPixelValue(x0, y0, frameIndex);
      let c1 = getPixelValue(x1, y1, frameIndex);

      return linearInterpolate(c0, c1, x % 1 + y % 1) * frame.rescaleSlope +
        frame.rescaleIntercept;
    }

    let c00 = getPixelValue(x0, y0, frameIndex);
    let c10 = getPixelValue(x1, y0, frameIndex);
    let c01 = getPixelValue(x0, y1, frameIndex);
    let c11 = getPixelValue(x1, y1, frameIndex);

    return bilinearInterpolate(c00, c01, c10, c11, x0, x1, y0, y1, x, y) *
      frame.rescaleSlope + frame.rescaleIntercept;
  }
  return MIN_FLOAT_VALUE;
}

fn isInVolume(pointLPS: vec3<f32>) -> bool {
  let frame = frames[0];
  let position = (pointLPS - volume.firstVoxelCenter) / volume.voxelSpacing;
  let voxel = vec3(
    dot(position, frame.imageOrientationX),
    dot(position, frame.imageOrientationY),
    dot(position, volume.orientationZ),
  );
  let size = vec3(frame.columns, frame.rows, f32(arrayLength(&frames)));

  return all(voxel >= vec3(-0.5)) && all(voxel < size - 0.5);
}

fn linearInterpolate(c0: f32, c1: f32, dist: f32) -> f32 {
  return c0 + (c1 - c0) * dist;
}
