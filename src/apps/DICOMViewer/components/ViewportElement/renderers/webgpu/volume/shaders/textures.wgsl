@fragment
fn downsample(input: VertexOutput) -> @location(0) vec4f {
  let size = vec3f(textureDimensions(volumeTexture, 0));
  let uv = vec3f(input.position.xy, f32(input.slice) + 0.5) * 2.0 / size;
  return textureSampleLevel(volumeTexture, linearSampler, uv, 0.0);
}

// With the neighbours that the interpolation can reach
@fragment
fn bricks(input: VertexOutput) -> @location(0) vec4f {
  let start = vec3i(vec3f(floor(input.position.xy), f32(input.slice)) * BRICK_SIZE);
  let last = vec3i(textureDimensions(volumeTexture, 0)) - 1;
  let lastLabel = vec3i(textureDimensions(labelTexture, 0)) - 1;
  var minHU = 1e6;
  var maxHU = -1e6;
  var labels = vec2f(0.0);

  for (var z = -1; z < 9; z++) {
    for (var y = -1; y < 9; y++) {
      for (var x = -1; x < 9; x++) {
        let voxel = clamp(start + vec3i(x, y, z), vec3i(0), last);
        let value = textureLoad(volumeTexture, voxel, 0).r;
        minHU = min(minHU, value);
        maxHU = max(maxHU, value);
      }
    }
  }
  for (var z = -1; z < 5; z++) {
    for (var y = -1; y < 5; y++) {
      for (var x = -1; x < 5; x++) {
        let voxel = clamp(start / 2 + vec3i(x, y, z), vec3i(0), lastLabel);
        labels = max(labels, textureLoad(labelTexture, voxel, 0).rg);
      }
    }
  }
  return vec4f(minHU, maxHU, labels);
}

// What stops the light in the current mode
@fragment
fn opacity(input: VertexOutput) -> @location(0) vec4f {
  let size = floor(U.dimensions / 2.0);
  let uv = vec3f(input.position.xy, f32(input.slice) + 0.5) / size;
  let p = (uv * U.dimensions - 0.5) * U.spacing;
  let value = getHU(p, 1.0);

  if (isMode(MODE_CUT) && getHeight(p) < getCutHeight()) {
    return vec4f(0.0);
  }
  if (isMode(MODE_TISSUES)) {
    return vec4f(1.0 - exp(-getTissue(p, value).extinction * 4.0));
  }
  let width = select(60.0, 130.0, isMode(MODE_SKIN) || isMode(MODE_CUT));
  return vec4f(smoothstep(-width, width, getField(p, value).value));
}

@fragment
fn present(input: VertexOutput) -> @location(0) vec4f {
  // 32-bit float textures cannot be filtered everywhere
  let last = floor(U.outputSize * U.scale) - 1.0;
  let coordinates = input.position.xy * U.scale - 0.5;
  let i = floor(coordinates);
  let f = coordinates - i;
  var color = vec3f(0.0);
  for (var k = 0; k < 4; k++) {
    let corner = vec2f(f32(k & 1), f32(k >> 1));
    let w = mix(1.0 - f, f, corner);
    let texel = vec2i(clamp(i + corner, vec2f(0.0), last));
    color += textureLoad(previousTexture, texel, 0).rgb * w.x * w.y;
  }

  if (U.exposure > 0.0) {
    // ACES curve, fitted by Krzysztof Narkowicz
    color *= U.exposure;
    color = color * (2.51 * color + 0.03) / (color * (2.43 * color + 0.59) + 0.14);
  }
  color = pow(clamp(color, vec3f(0.0), vec3f(1.0)), vec3f(1.0 / 2.2));
  return vec4f(color + (getDither(input.position) - 0.5) / 255.0, 1.0);
}
