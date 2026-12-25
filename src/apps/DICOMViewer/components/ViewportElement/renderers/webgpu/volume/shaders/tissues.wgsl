// Color on the screen and opacity of a voxel: the flesh glows, and lets the bones
// and the organs show through
fn getGlow(value: f32) -> vec4f {
  if (value < -600.0) { // Lungs
    return vec4f(0.42, 0.52, 0.68, 0.010 * smoothstep(-980.0, -600.0, value));
  }
  if (value < -30.0) { // Fat
    return vec4f(0.94, 0.82, 0.46, mix(0.004, 0.018, smoothstep(-200.0, -40.0, value)));
  }
  if (value < 90.0) { // Muscles and organs
    return vec4f(0.84, 0.34, 0.30, 0.028);
  }
  if (value < 300.0) { // Blood with a contrast product
    return vec4f(0.93, 0.46, 0.34, mix(0.045, 0.085, smoothstep(90.0, 300.0, value)));
  }
  return vec4f(0.98, 0.95, 0.88, mix(0.32, 0.85, smoothstep(300.0, 1400.0, value)));
}

@fragment
fn tissues(input: VertexOutput) -> @location(0) vec4f {
  sampleIndex = f32(input.index);
  let ray = createPrimaryRay(input.position);
  // The opacities are those of a voxel
  let step = length(U.spacing * ray.direction);
  let blur = U.spacing * 0.5;
  var state = createRandomState(input.position);
  var transmittance = 1.0;
  var color = vec3f(0.0);
  var t = ray.near + step * getDither(input.position);

  for (var i = 0; i < 1500 && t < ray.far && transmittance > 0.03; i++) {
    let p = ray.origin + ray.direction * t;
    if (getBrick(p).y < -980.0) {
      t += ceil(getBrickExit(p, ray.direction) / step) * step;
      continue;
    }
    t += step;

    let glow = getGlow(getHU(p + getRandomOffset(&state) * blur, 0.0));
    color += transmittance * glow.a * glow.rgb;
    transmittance *= 1.0 - glow.a;
  }
  return accumulate(input.position, pow(color, vec3f(2.2)));
}

@fragment
fn xray(input: VertexOutput) -> @location(0) vec4f {
  sampleIndex = f32(input.index);
  let ray = createPrimaryRay(input.position);
  let step = U.spacing.x * 1.5;
  var soft = 0.0;
  var bone = 0.0;
  var t = ray.near + step * getDither(input.position);

  for (var i = 0; i < 1000 && t < ray.far; i++) {
    let p = ray.origin + ray.direction * t;
    if (getBrick(p).y < -950.0) {
      t += ceil(getBrickExit(p, ray.direction) / step) * step;
      continue;
    }
    let value = getHU(p, 0.0);
    soft += clamp(1.0 + value / 1000.0, 0.0, 1.1) * step * U.unitMm;
    bone += max(value - 120.0, 0.0) / 1000.0 * step * U.unitMm;
    t += step;
  }
  // Bones weigh more than in reality, as with dual energy
  let density = soft * 0.0042 + bone * 0.05;
  let tone = pow(1.0 - exp(-max(density - 0.12, 0.0) * 0.85), 2.0);
  return accumulate(input.position, vec3f(1.215, 1.296, 1.35) * tone);
}

@fragment
fn hologram(input: VertexOutput) -> @location(0) vec4f {
  sampleIndex = f32(input.index);
  let ray = createPrimaryRay(input.position);
  let step = U.spacing.x * 1.2;
  var color = vec3f(0.0);
  var transmittance = 1.0;
  var t = ray.near + step * getDither(input.position);

  for (var i = 0; i < 1200 && t < ray.far && transmittance > 0.02; i++) {
    let p = ray.origin + ray.direction * t;
    let brick = getBrick(p);
    // Only the borders glow, a uniform brick has none
    if (brick.y < -500.0 || brick.y - brick.x < 90.0) {
      t += ceil(getBrickExit(p, ray.direction) / step) * step;
      continue;
    }
    t += step;

    // Neither skin, nor bone, nor blood
    let value = getHU(p, 0.0);
    if (value <= -500.0 || abs(value - 50.0) <= 50.0) {
      continue;
    }
    let gradient = getGradient(p);
    let strength = length(gradient);
    if (strength <= 12.0) {
      continue;
    }
    let labels = smoothstep(vec2f(0.2), vec2f(0.5), getLabels(p));
    let bone = smoothstep(150.0, 420.0, value) * labels.x;
    let blood = smoothstep(100.0, 150.0, value) * labels.y * (1.0 - bone);
    let skin = smoothstep(-500.0, -200.0, value) * (1.0 - smoothstep(-150.0, 0.0, value));
    let grazing = 1.0 - abs(dot(gradient / strength, ray.direction));
    let rim = pow(grazing, 3.0);
    let glow = vec3f(0.10, 0.75, 1.0) * bone * (0.012 + 0.16 * rim) +
      vec3f(1.0, 0.16, 0.08) * blood * (0.03 + 0.22 * rim) +
      vec3f(0.009, 0.066, 0.143) * skin * pow(grazing, 7.0);
    color += transmittance * glow * smoothstep(12.0, 160.0, strength) * step;
    transmittance *= exp(-bone * 0.10 * step);
  }
  return accumulate(input.position, color);
}
