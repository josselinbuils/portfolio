#version 300 es
precision highp float;

const float HIGHLIGHT = 1.1; // the closer to 1, the brighter the bright spots
const int MATTE_STEPS = 8;
const int REACH_SAMPLES = 128;
const float REACH_SIZE = 32.0;
const int SAMPLES = 256;

// red: blur of what is behind, green: in front, blue: object, half its margin
uniform sampler2D blurMap;
uniform sampler2D image;
uniform sampler2D mask;
uniform float radius;
out vec4 color;

vec2 pixel;

float getBlur(vec4 texel) {
  return texel.r + texel.g;
}

vec4 getGuide(vec2 uv, float level) {
  return vec4(
    sqrt(textureLod(image, uv, level).rgb),
    getBlur(textureLod(blurMap, uv, level))
  );
}

// Fits the mask to the colors and depths around the pixel, to follow its edge
float getMatte(vec2 uv) {
  float coarse = textureLod(mask, uv, 4.0).a;

  if (coarse == 0.0 || coarse == 1.0) {
    return coarse;
  }

  mat4 products = mat4(0);
  vec4 mean = vec4(0);
  vec4 masked = vec4(0);
  float area = 0.0;
  float count = 0.0;

  for (int y = -MATTE_STEPS; y <= MATTE_STEPS; y++) {
    for (int x = -MATTE_STEPS; x <= MATTE_STEPS; x++) {
      vec2 position = uv + vec2(x, y) * 2.0 * pixel;
      vec4 guide = getGuide(position, 1.0);
      float inside = textureLod(mask, position, 1.0).a;

      products += outerProduct(guide, guide);
      mean += guide;
      masked += guide * inside;
      area += inside;
      count++;
    }
  }
  mean /= count;
  area /= count;

  mat4 covariance = products / count - outerProduct(mean, mean) + mat4(1e-4);
  vec4 slope = inverse(covariance) * (masked / count - mean * area);

  return smoothstep(0.1, 0.9, dot(slope, getGuide(uv, 0.0) - mean) + area);
}

vec2 getDirection(int i) {
  float angle = float(i) * 2.399963;
  return vec2(cos(angle), sin(angle));
}

// The depth map is coarse and the depths of the object spread over its margin:
// takes the blur of what is around, out of the object and of the same color
float getReach(vec2 uv) {
  vec3 tint = getGuide(uv, 0.0).rgb;
  float blur = 0.0;
  float front = 0.0;
  float total = 0.0;

  for (int i = 0; i < REACH_SAMPLES; i++) {
    float offset = (float(i) + 0.5) / float(REACH_SAMPLES) * REACH_SIZE;
    vec2 position = uv + getDirection(i) * offset * pixel;
    vec4 other = textureLod(blurMap, position, 0.0);
    vec3 difference = getGuide(position, 1.0).rgb - tint;
    float weight = exp(
      -40.0 * other.b -
        offset * offset / 50.0 -
        50.0 * dot(difference, difference)
    );

    blur += getBlur(other) * weight;
    total += weight;
    // What is in front also hides what is around it
    other = textureLod(blurMap, position, 1.0);
    front = max(front, other.g * step(other.b, 0.1) * radius - offset);
  }
  return max(blur / max(total, 1e-30) * radius, front);
}

void main() {
  pixel = 1.0 / vec2(textureSize(image, 0));
  vec2 uv = gl_FragCoord.xy * pixel;
  uv.y = 1.0 - uv.y;

  float reach = getReach(uv);
  float opacity = (1.0 - getMatte(uv)) * smoothstep(0.0, 2.0, reach);

  if (opacity == 0.0) {
    color = vec4(0);
    return;
  }

  float level = log2(max(reach * sqrt(3.14 / float(SAMPLES)), 1.0));
  vec4 sum = vec4(0);

  // A disc of samples, without the object and what is sharper than the pixel
  for (int i = 0; i < SAMPLES; i++) {
    float offset = sqrt((float(i) + 0.5) / float(SAMPLES)) * reach;
    vec2 position = uv + getDirection(i) * offset * pixel;
    vec4 other = textureLod(blurMap, position, 1.0);
    float weight =
      exp(-9.0 * other.b) *
      smoothstep(-1.0, 1.0, getBlur(other) * radius - offset);
    vec4 texel = textureLod(image, position, level);

    sum +=
      vec4(texel.rgb / (HIGHLIGHT - texel.rgb), 1) *
      max(weight, 1e-4) *
      texel.a;
  }

  vec3 light = sum.rgb / max(sum.a, 1e-6);
  light = light * HIGHLIGHT / (1.0 + light);
  color =
    opacity *
    vec4(
      mix(
        light * 12.92,
        1.055 * pow(light, vec3(1.0 / 2.4)) - 0.055,
        step(0.0031, light)
      ),
      1
    );
}
