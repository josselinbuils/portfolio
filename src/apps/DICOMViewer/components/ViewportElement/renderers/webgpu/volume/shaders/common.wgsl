// Positions are in mm along the axes of the scan, from the center of the first
// voxel. The volume is scaled to the size of a torso, whatever was scanned.

struct Uniforms {
  origin: vec3f, pixelSize: f32,
  right: vec3f, frame: f32,
  down: vec3f, mode: f32,
  direction: vec3f, isMoving: f32,
  dimensions: vec3f, scale: f32,
  spacing: vec3f, exposure: f32,
  up: vec3f, top: f32, // Vertical axis of the body and height of its ends
  lightDirection: vec3f, bottom: f32,
  outputSize: vec2f, depth: f32, aperture: f32,
  focus: f32, bloodHU: f32, bloodLevel: f32, unitMm: f32, // Real size of a unit
}

@group(0) @binding(0) var<uniform> U: Uniforms;
@group(0) @binding(1) var linearSampler: sampler;
@group(0) @binding(2) var volumeTexture: texture_3d<f32>;
@group(0) @binding(3) var brickTexture: texture_3d<f32>;
@group(0) @binding(4) var labelTexture: texture_3d<f32>;
@group(0) @binding(5) var depthTexture: texture_3d<f32>;
@group(0) @binding(6) var opacityTexture: texture_3d<f32>;
@group(0) @binding(7) var previousTexture: texture_2d<f32>;

// Same values as in constants.ts
const MODE_BONES = 0;
const MODE_SKIN = 1;
const MODE_VESSELS = 2;
const MODE_LAYERS = 3;
const MODE_PEEL = 4;
const MODE_CUT = 5;
const MODE_TISSUES = 6;

const BRICK_SIZE = 8.0;
const MAX_DEPTH_MM = 64.0; // Same value as in constants.ts
const PI = 3.14159265;

struct VertexOutput {
  @builtin(position) position: vec4f,
  @location(0) @interpolate(flat) slice: u32,
}

@vertex
fn fullscreen(
  @builtin(vertex_index) vertex: u32,
  @builtin(instance_index) slice: u32,
) -> VertexOutput {
  let corner = vec2f(f32((vertex << 1u) & 2u), f32(vertex & 2u));
  return VertexOutput(vec4f(corner * 2.0 - 1.0, 0.0, 1.0), slice);
}

fn isMode(mode: i32) -> bool {
  return i32(U.mode) == mode;
}

// ------------------------------------------------------------------- Sampling

fn toUV(p: vec3f) -> vec3f {
  return (p / U.spacing + 0.5) / U.dimensions;
}

fn getHU(p: vec3f, level: f32) -> f32 {
  return textureSampleLevel(volumeTexture, linearSampler, toUV(p), level).r;
}

// Likelihoods of bone then blood
fn getLabels(p: vec3f) -> vec2f {
  return textureSampleLevel(labelTexture, linearSampler, toUV(p), 0.0).rg;
}

// Distance to the outside of the body
fn getDepth(p: vec3f) -> f32 {
  return textureSampleLevel(depthTexture, linearSampler, toUV(p), 0.0).r *
    MAX_DEPTH_MM;
}

fn getOpacity(p: vec3f, level: f32) -> f32 {
  return textureSampleLevel(opacityTexture, linearSampler, toUV(p), level).r;
}

struct CubicWeights { h0: vec3f, h1: vec3f, g0: vec3f, g1: vec3f }

// Cubic B-spline from linear fetches, see GPU Gems 2, chapter 20
fn getCubicWeights(coordinates: vec3f, size: vec3f) -> CubicWeights {
  let i = floor(coordinates);
  let f = coordinates - i;
  let f2 = f * f;
  let f3 = f2 * f;
  let w0 = (1.0 - 3.0 * f + 3.0 * f2 - f3) / 6.0;
  let w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0;
  let w3 = f3 / 6.0;
  let w2 = 1.0 - w0 - w1 - w3;
  return pairWeights(i, size, w0, w1, w2, w3);
}

fn getCubicDerivativeWeights(coordinates: vec3f, size: vec3f) -> CubicWeights {
  let i = floor(coordinates);
  let f = coordinates - i;
  let f2 = f * f;
  let w0 = -0.5 + f - 0.5 * f2;
  let w1 = -2.0 * f + 1.5 * f2;
  let w3 = 0.5 * f2;
  let w2 = -w0 - w1 - w3;
  return pairWeights(i, size, w0, w1, w2, w3);
}

fn pairWeights(
  i: vec3f, size: vec3f, w0: vec3f, w1: vec3f, w2: vec3f, w3: vec3f,
) -> CubicWeights {
  let g0 = w0 + w1;
  let g1 = w2 + w3;
  return CubicWeights((i - 0.5 + w1 / g0) / size, (i + 1.5 + w3 / g1) / size, g0, g1);
}

fn fetchCubic(x: CubicWeights, y: CubicWeights, z: CubicWeights, level: f32) -> f32 {
  var sum = 0.0;
  for (var k = 0; k < 4; k++) {
    let isFirstY = (k & 1) == 0;
    let isFirstZ = k < 2;
    let v = select(y.h1.y, y.h0.y, isFirstY);
    let w = select(z.h1.z, z.h0.z, isFirstZ);
    let g = select(y.g1.y, y.g0.y, isFirstY) * select(z.g1.z, z.g0.z, isFirstZ);
    sum += g * (
      x.g0.x * textureSampleLevel(volumeTexture, linearSampler, vec3f(x.h0.x, v, w), level).r +
      x.g1.x * textureSampleLevel(volumeTexture, linearSampler, vec3f(x.h1.x, v, w), level).r
    );
  }
  return sum;
}

fn getSmoothHU(p: vec3f) -> f32 {
  let w = getCubicWeights(p / U.spacing, U.dimensions);
  return fetchCubic(w, w, w, 0.0);
}

// HU per mm
fn getSmoothGradient(p: vec3f, level: f32) -> vec3f {
  let size = floor(U.dimensions / exp2(level));
  let coordinates = toUV(p) * size - 0.5;
  let w = getCubicWeights(coordinates, size);
  let d = getCubicDerivativeWeights(coordinates, size);
  return vec3f(
    fetchCubic(d, w, w, level),
    fetchCubic(w, d, w, level),
    fetchCubic(w, w, d, level),
  ) * size / (U.dimensions * U.spacing);
}

// The step follows the spacing: the same one everywhere would show the slices
fn getGradient(p: vec3f) -> vec3f {
  let h = U.spacing * 1.2;
  return vec3f(
    getHU(p + vec3f(h.x, 0, 0), 0.0) - getHU(p - vec3f(h.x, 0, 0), 0.0),
    getHU(p + vec3f(0, h.y, 0), 0.0) - getHU(p - vec3f(0, h.y, 0), 0.0),
    getHU(p + vec3f(0, 0, h.z), 0.0) - getHU(p - vec3f(0, 0, h.z), 0.0),
  ) / (2.0 * h);
}

// --------------------------------------------------------------------- Random

// PCG RXS-M-XS 32, by Melissa O'Neill (https://github.com/imneme/pcg-c)
// Copyright 2014-2019 Melissa O'Neill and the PCG Project contributors
// Licensed under the Apache License, Version 2.0
fn random(state: ptr<function, u32>) -> f32 {
  let s = *state;
  *state = s * 747796405u + 2891336453u;
  let word = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u;
  return f32((word >> 22u) ^ word) / 4294967296.0;
}

// Another sequence for each pixel and each frame
fn createRandomState(position: vec4f) -> u32 {
  var state = u32(position.x) + u32(position.y) * 65536u;
  _ = random(&state);
  state += u32(U.frame) * 26699u;
  _ = random(&state);
  return state;
}

// Triangular distribution between -1 and 1. Added to the position of a sample, in
// voxels, it turns the linear interpolation into a smooth one on average.
fn getRandomOffset(state: ptr<function, u32>) -> vec3f {
  let a = vec3f(random(state), random(state), random(state));
  return a + vec3f(random(state), random(state), random(state)) - 1.0;
}

// Even over the pixels, then over the frames
fn getDither(position: vec4f) -> f32 {
  return fract(dot(floor(position.xy), vec2f(0.7548777, 0.5698403)) + U.frame * 0.618034);
}

fn getValueNoise(p: vec3f) -> f32 {
  let i = floor(p);
  let f = p - i;
  let u = f * f * (3.0 - 2.0 * f);
  var sum = 0.0;
  for (var k = 0u; k < 8u; k++) {
    let corner = vec3f(f32(k & 1u), f32((k >> 1u) & 1u), f32(k >> 2u));
    let c = vec3u(vec3i(i + corner) + 4096);
    var state = c.x + c.y * 8192u + c.z * 67108864u;
    _ = random(&state);
    let w = mix(1.0 - u, u, corner);
    sum += random(&state) * w.x * w.y * w.z;
  }
  return sum;
}

// ----------------------------------------------------------------------- Rays

struct Ray { origin: vec3f, direction: vec3f, near: f32, far: f32 }

// From the top (0) to the bottom (1) of the body
fn getHeight(p: vec3f) -> f32 {
  return (U.top - dot(p, U.up)) / (U.top - U.bottom);
}

// Always leaves a part of the body
fn getCutHeight() -> f32 {
  return U.depth * 0.95;
}

fn createRay(origin: vec3f, direction: vec3f) -> Ray {
  // A null component would break the intersections
  let d = select(direction, vec3f(1e-5), abs(direction) < vec3f(1e-5));
  let a = -origin / d;
  let b = ((U.dimensions - 1.0) * U.spacing - origin) / d;
  let first = min(a, b);
  let last = max(a, b);
  var near = max(first.x, max(first.y, first.z));
  var far = min(last.x, min(last.y, last.z));

  if (isMode(MODE_CUT)) {
    let slope = dot(U.up, d);
    let t = (mix(U.top, U.bottom, getCutHeight()) - dot(U.up, origin)) / slope;
    if (slope < 0.0) {
      near = max(near, t);
    } else {
      far = min(far, t);
    }
  }
  return Ray(origin, d, near, far);
}

fn getScreenPoint(position: vec2f) -> vec3f {
  return U.origin + (U.right * position.x + U.down * position.y) * U.pixelSize / U.scale;
}

fn createPrimaryRay(position: vec4f) -> Ray {
  // Another point of the pixel for each frame, for antialiasing
  let offset = fract(U.frame * vec2f(0.7548777, 0.5698403) + 0.5) - 0.5;
  return createRay(getScreenPoint(position.xy + offset), U.direction);
}

// Min and max HU, then max likelihoods of bone and blood
fn getBrick(p: vec3f) -> vec4f {
  return textureLoad(brickTexture, vec3i((p / U.spacing + 0.5) / BRICK_SIZE), 0);
}

fn getBrickExit(p: vec3f, direction: vec3f) -> f32 {
  let brick = floor((p / U.spacing + 0.5) / BRICK_SIZE);
  let next = (brick + step(vec3f(0.0), direction)) * BRICK_SIZE - 0.5;
  let t = (next * U.spacing - p) / direction;
  return max(min(t.x, min(t.y, t.z)), 0.0) + 0.02;
}

fn getLuminance(color: vec3f) -> f32 {
  return dot(color, vec3f(0.2126, 0.7152, 0.0722));
}

// The mean of the frames, and the one of their squared luminance
fn accumulate(position: vec4f, color: vec3f) -> vec4f {
  let current = vec4f(color, pow(getLuminance(color), 2.0));
  if (U.frame < 1.0) {
    return current;
  }
  return mix(
    textureLoad(previousTexture, vec2i(position.xy), 0), current, 1.0 / (U.frame + 1.0),
  );
}
