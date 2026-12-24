@group(0) @binding(0)  var pixelDataTexture: texture_3d<i32>;
@group(0) @binding(1)  var renderingTexture: texture_2d<f32>;
@group(0) @binding(2)  var<storage, read> frames: array<Frame>;
@group(0) @binding(3)  var<storage, read> lut: array<f32>;
@group(0) @binding(4)  var<uniform> camera: Camera;
@group(0) @binding(5)  var<uniform> image: Image;
@group(0) @binding(6)  var<uniform> properties: RenderingProperties;
@group(0) @binding(7)  var<uniform> viewport: Viewport;
@group(0) @binding(8)  var<uniform> volume: Volume;
@group(0) @binding(9)  var keepTexture: texture_3d<u32>;

const BONES_TARGET_RATIO = 1.1;
const MIN_FLOAT_VALUE = -2e31;

// The keep mask cleans up the 3D views, slices show all the voxels
var<private> isMaskEnabled = true;

struct Camera {
  eyePoint: vec3<f32>,
  direction: vec3<f32>,
}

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
  depthVoxels: f32,
  firstVoxelCenter: vec3<f32>,
  orientationZ: vec3<f32>,
  voxelSpacing: vec3<f32>,
}

struct RenderingProperties {
  clipHeight: f32,
  clipWidth: f32,
  clipX: f32,
  clipY: f32,
  draft: f32,
  leftLimit: f32,
  lightPoint: vec3<f32>,
  peeling: f32,
  rightLimit: f32,
  targetRatio: f32,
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
fn fragmentMPR(@builtin(position) position: vec4<f32>) -> @location(0) vec4<f32> {
  isMaskEnabled = false;

  let pointLPS = getPointLPS(
    viewport.worldOrigin,
    image.xAxis,
    image.yAxis,
    position[0],
    position[1],
  );

  // Leaves the surroundings of the slice to the volume box
  if (!isInVolume(pointLPS)) {
    discard;
  }

  let rawValue = max(getLPSPixelValue(pointLPS), properties.leftLimit);

  return applyLUT(rawValue, 1);
}

@fragment
fn fragment3D(@builtin(position) position: vec4<f32>) -> @location(0) vec4<f32> {
  var pointLPS = getPointLPS(
    viewport.worldOrigin,
    image.xAxis,
    image.yAxis,
    position[0],
    position[1],
  );

  let directionScaled = camera.direction *
    length(volume.voxelSpacing * camera.direction);

    var targetValue = properties.leftLimit +
      (properties.rightLimit - properties.leftLimit) / properties.targetRatio;

    // Mode discriminator (targetRatio set in WebGPUVolumeRenderer):
    // bones 1.1, skin 100, tissues 1000. Skin takes the original
    // alpha-compositing path; the gradient-lit, AO-shaded path below is
    // bones-only.

    // Tissues: HU transfer-function direct volume rendering. Rather than a
    // single iso-surface, march the whole ray and composite each voxel's
    // tissue class (air/lung, fat, soft tissue, contrast, bone)
    // front-to-back, so internal structures show through the
    // semi-transparent outer tissue. The end of the peeling fades the result
    // into the lit bones of the loop below.
    let isTissues = properties.targetRatio > 500.0;
    let isSkin = properties.targetRatio > 10.0 && !isTissues;

    var bonesWeight = 1.0;
    var tissuesColor = vec3<f32>(0.0);

    if (isTissues) {
      var accumAlpha = 0.0;
      var samplePoint = pointLPS;

      for (var i: f32 = 0; i < volume.depthVoxels; i += 1) {
        let hu = getLPSPixelValue(samplePoint);

        if (hu > MIN_FLOAT_VALUE) {
          let s = tissueTransfer(hu);
          var opacity = s.w;

          // Peeling fades everything but the bones
          if (hu < 300.0) {
            opacity *= pow(1.0 - properties.peeling, 2.0);
          }

          let a = opacity * (1.0 - accumAlpha);
          tissuesColor += a * s.xyz;
          accumAlpha += a;

          if (accumAlpha > 0.97) {
            break;
          }
        }
        samplePoint += directionScaled;
      }

      bonesWeight = smoothstep(0.3, 1.0, properties.peeling);

      if (bonesWeight == 0.0) {
        return vec4<f32>(tissuesColor, 1.0);
      }
      targetValue = properties.leftLimit +
        (properties.rightLimit - properties.leftLimit) / BONES_TARGET_RATIO;
    }

  for (var i: f32 = 0; i < volume.depthVoxels; i += 1) {
    let rawPixelValue = getLPSPixelValue(pointLPS);

    if (rawPixelValue > targetValue) {
      let textureSize = textureDimensions(renderingTexture);
      let textureValue = textureLoad(
        renderingTexture, vec2<u32>(u32(position[0]) % (textureSize[0] - 1),
        u32(position[1]) % (textureSize[1] - 1)), 0
      );

      // Skin: original a2c6bce alpha-compositing look, restored. None of the
      // surface refinement / gradient normals / AO below applies to skin —
      // that is the bones-only path.
      if (isSkin) {
        let dist = distance(properties.lightPoint, pointLPS);
        let maxValue = properties.rightLimit - properties.leftLimit - 1;
        let value = floor(clamp(
          rawPixelValue - properties.leftLimit, 0, maxValue
        ));
        let alpha = value / maxValue * 0.8 + min(20000 / pow(i, 2), 0.5) +
          min(140000 / pow(dist, 2), 0.4);

        return vec4<f32>(
          textureValue[0] * alpha, textureValue[1] * alpha,
          textureValue[2] * alpha, 1
        );
      }

      let albedo = vec3<f32>(
        textureValue[0], textureValue[1], textureValue[2]
      );

      // Surface normal from the density gradient (central differences).
      // Air / removed voxels read MIN_FLOAT_VALUE, so clamp each sample to the
      // window floor first — that yields a clean outward normal at the
      // bone/air boundary instead of a garbage spike.
      let h = length(volume.voxelSpacing);
      let floorV = properties.leftLimit;

      let gx =
        max(getLPSPixelValue(pointLPS + vec3<f32>(h, 0, 0)), floorV) -
        max(getLPSPixelValue(pointLPS - vec3<f32>(h, 0, 0)), floorV);

      let gy =
        max(getLPSPixelValue(pointLPS + vec3<f32>(0, h, 0)), floorV) -
        max(getLPSPixelValue(pointLPS - vec3<f32>(0, h, 0)), floorV);

      let gz =
        max(getLPSPixelValue(pointLPS + vec3<f32>(0, 0, h)), floorV) -
        max(getLPSPixelValue(pointLPS - vec3<f32>(0, 0, h)), floorV);

      let grad = vec3<f32>(gx, gy, gz);
      let gradLen = length(grad);

      var normal = -camera.direction;

      if (gradLen > 0.0001) {
        normal = -grad / gradLen;
      }

      let lightDir = normalize(properties.lightPoint - pointLPS);
      let viewDir = normalize(camera.eyePoint - pointLPS);
      let halfDir = normalize(lightDir + viewDir);

      // Ambient occlusion (hemispherical vicinity shading): probe a small
      // neighbourhood in the outward hemisphere; concavities — between ribs,
      // around vertebrae, inside the pelvic ring — are enclosed by bone and
      // come out darker, which is what reads as solid 3D. Skipped in draft so
      // interaction stays responsive.
      var ao = 1.0;
      let aoDirs = array<vec3<f32>, 14>(
        vec3<f32>(1, 0, 0), vec3<f32>(-1, 0, 0),
        vec3<f32>(0, 1, 0), vec3<f32>(0, -1, 0),
        vec3<f32>(0, 0, 1), vec3<f32>(0, 0, -1),
        vec3<f32>(0.5773, 0.5773, 0.5773),
        vec3<f32>(-0.5773, 0.5773, 0.5773),
        vec3<f32>(0.5773, -0.5773, 0.5773),
        vec3<f32>(0.5773, 0.5773, -0.5773),
        vec3<f32>(-0.5773, -0.5773, 0.5773),
        vec3<f32>(-0.5773, 0.5773, -0.5773),
        vec3<f32>(0.5773, -0.5773, -0.5773),
        vec3<f32>(-0.5773, -0.5773, -0.5773),
      );
      let aoRadius = h * 4.0;
      let aoOrigin = pointLPS + normal * h;
      var occ = 0.0;
      var cnt = 0.0;

      for (var s = 0; s < 14; s++) {
        let d = aoDirs[s];

        if (dot(d, normal) > 0.0) {
          cnt += 1.0;

          if (getLPSPixelValue(aoOrigin + d * aoRadius) > targetValue) {
            occ += 1.0;
          }
        }
      }

      if (cnt > 0.0) {
        ao = clamp(1.0 - 0.9 * (occ / cnt), 0.15, 1.0);
      }

      // Warm CT-angio bone: a single warm cream hue at varying
      // brightness (high-key and fairly even, like the reference),
      // rather than mixing toward a desaturated dark which read muddy
      // grey and too dark. A view-facing fill keeps camera-facing bone
      // bright regardless of key direction; AO only gently deepens
      // crevices; no distance falloff (it was crushing the midtones).
      let warm = vec3<f32>(0.98, 0.83, 0.64);
      let facing = max(dot(normal, viewDir), 0.0);
      let key = max(dot(normal, lightDir), 0.0);
      let bright = clamp(0.62 + 0.30 * facing + 0.22 * key, 0.0, 1.15);
      var bone = warm * bright * (0.45 + 0.55 * ao);

      // Subtle organic variation from the bone texture.
      bone *= 0.94 + 0.12 * albedo.r;

      let gloss = pow(max(dot(normal, halfDir), 0.0), 28.0);
      bone += vec3<f32>(0.95, 0.88, 0.72) * gloss * 0.16 * ao;

      let rim = pow(1.0 - facing, 3.0);
      bone += vec3<f32>(0.55, 0.24, 0.16) * rim * 0.14;

      let color = mix(
        tissuesColor, clamp(bone, vec3<f32>(0.0), vec3<f32>(1.0)), bonesWeight
      );

      return vec4<f32>(color, 1);
    }
    pointLPS += directionScaled;
  }
  return vec4<f32>(tissuesColor * (1.0 - bonesWeight), 1.0);
}

// Maps a Hounsfield value to an emissive colour + per-sample opacity for
// the 3D Tissues view. Bands follow standard CT densities; soft tissue and
// fat are kept low-opacity so the skeleton and contrast-filled vessels read
// through, bone near-opaque so it stays solid.
fn tissueTransfer(hu: f32) -> vec4<f32> {
  // Air & lung: almost transparent, cool grey-blue.
  if (hu < -600.0) {
    let t = smoothstep(-980.0, -600.0, hu);
    return vec4<f32>(0.42, 0.52, 0.68, t * 0.010);
  }
  // Fat: pale yellow, very low opacity.
  if (hu < -30.0) {
    let t = smoothstep(-200.0, -40.0, hu);
    return vec4<f32>(0.94, 0.82, 0.46, mix(0.004, 0.018, t));
  }
  // Soft tissue / muscle / organs: warm red, low opacity so deeper
  // structures stay visible.
  if (hu < 90.0) {
    return vec4<f32>(0.84, 0.34, 0.30, 0.028);
  }
  // Contrast-enhanced blood & dense soft tissue: brighter orange-red.
  if (hu < 300.0) {
    let t = smoothstep(90.0, 300.0, hu);
    return vec4<f32>(0.93, 0.46, 0.34, mix(0.045, 0.085, t));
  }
  // Bone: near-opaque warm cream.
  let t = smoothstep(300.0, 1400.0, hu);
  return vec4<f32>(0.98, 0.95, 0.88, mix(0.32, 0.85, t));
}

// 0 < baseAlpha < 1
fn applyLUT(rawValue: f32, baseAlpha: f32) -> vec4<f32> {
  let lutIndex = u32(floor(clamp(
    rawValue - properties.leftLimit, 0,
    properties.rightLimit - properties.leftLimit - 1
  )) * 3);

  var alpha: f32 = 0;

  if (rawValue > MIN_FLOAT_VALUE) {
    alpha = baseAlpha;
  }
  return vec4(
    lut[lutIndex] / 255 * alpha, lut[lutIndex + 1] / 255 * alpha,
    lut[lutIndex + 2] / 255 * alpha, 1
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

  if (properties.draft == 1) {
    return getRawValue(pointLPS, round(frameIndex));
  }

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
    if (isMaskEnabled && textureLoad(
      keepTexture,
      vec3<u32>(u32(round(x)), u32(round(y)), frameIndexUnsigned),
      0
    )[0] == 0u) {
      return MIN_FLOAT_VALUE;
    }

    if (properties.draft == 1) {
      return getPixelValue(round(x), round(y), frameIndex) *
        frame.rescaleSlope + frame.rescaleIntercept;
    }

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
