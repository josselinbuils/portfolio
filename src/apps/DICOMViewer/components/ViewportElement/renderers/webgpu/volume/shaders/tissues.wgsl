struct Tissue { albedo: vec3f, extinction: f32, roughness: f32 } // Extinction per mm

// Told apart by density, but also by the labels and the depth under the skin
fn getTissue(p: vec3f, value: f32) -> Tissue {
  if (value < -300.0) {
    let lung = smoothstep(-880.0, -500.0, value) * step(6.0, getDepth(p));
    return Tissue(vec3f(0.78, 0.44, 0.42), 0.055 * lung, 0.5);
  }
  if (value < -20.0) {
    return Tissue(vec3f(0.86, 0.60, 0.30), 0.0008, 0.5);
  }
  let depth = getDepth(p);
  if (value < 115.0) {
    let organ = smoothstep(70.0, 115.0, value) * smoothstep(8.0, 20.0, depth);
    return Tissue(
      mix(vec3f(0.60, 0.13, 0.10), vec3f(0.52, 0.09, 0.05), organ),
      mix(0.0006, 0.0030, smoothstep(-20.0, 60.0, value)) + 0.010 * organ, 0.4,
    );
  }
  let labels = getLabels(p);
  let bone = smoothstep(0.15, 0.45, labels.x);
  let blood = smoothstep(0.2, 0.5, labels.y);
  // Neither bone nor blood: cartilage near the skin, gut further
  let gut = smoothstep(16.0, 24.0, depth);
  let boneAlbedo = mix(
    vec3f(0.74, 0.50, 0.34), vec3f(0.92, 0.85, 0.72), smoothstep(180.0, 850.0, value),
  );
  let albedo = mix(
    mix(vec3f(0.70, 0.74, 0.78), vec3f(0.85, 0.52, 0.22), gut), vec3f(0.60, 0.035, 0.025),
    blood,
  );
  let extinction = mix(
    smoothstep(115.0, 220.0, value) * mix(0.05, 0.035, gut),
    smoothstep(115.0, 165.0, value) * 0.5, blood,
  );
  return Tissue(
    mix(albedo, boneAlbedo, bone),
    mix(extinction, smoothstep(150.0, 300.0, value) * 2.2, bone), mix(0.3, 0.45, bone),
  );
}

@fragment
fn tissues(input: VertexOutput) -> @location(0) vec4f {
  let ray = createPrimaryRay(input.position);
  let step = U.spacing.x * select(1.0, 1.8, U.isMoving > 0.0);
  let blur = U.spacing * select(1.0, 0.0, U.isMoving > 0.0);
  let v = -U.direction;
  var state = createRandomState(input.position);
  var transmittance = 1.0;
  var color = vec3f(0.0);
  var t = ray.near + step * getDither(input.position);

  for (var i = 0; i < 1500 && t < ray.far && transmittance > 0.02; i++) {
    let p = ray.origin + ray.direction * t;
    if (getBrick(p).y < -720.0) {
      t += ceil(getBrickExit(p, ray.direction) / step) * step;
      continue;
    }
    t += step;

    let tissue = getTissue(p, getHU(p + getRandomOffset(&state) * blur, 0.0));
    if (tissue.extinction <= 0.0004) {
      continue;
    }
    let alpha = 1.0 - exp(-tissue.extinction * step);
    let around = 1.0 - getOpacity(p + v * 6.0, 2.0) * 0.75;
    let shadow = 1.0 - getOpacity(p + U.lightDirection * 11.0, 2.5) * 0.85;
    var light = getEnvironment(v) * around * 0.8 + LIGHT_COLOR * 0.25 * shadow;
    var gloss = 0.0;

    if (tissue.extinction > 0.006) {
      let gradient = getGradient(p);
      let strength = length(gradient);
      let n = -gradient / max(strength, 1e-3);
      let surface = smoothstep(6.0, 60.0, strength);
      let diffuse = clamp(dot(n, U.lightDirection) * 0.62 + 0.38, 0.0, 1.0);
      light = mix(
        light,
        getEnvironment(n) * around + LIGHT_COLOR * 0.95 * diffuse * diffuse * shadow,
        surface,
      );
      gloss = getSpecular(n, v, U.lightDirection, tissue.roughness) * surface * shadow;
    }
    color += transmittance * alpha * (tissue.albedo * light + gloss * LIGHT_COLOR * 0.8);
    transmittance *= 1.0 - alpha;
  }
  return accumulate(input.position, color);
}

@fragment
fn xray(input: VertexOutput) -> @location(0) vec4f {
  let ray = createPrimaryRay(input.position);
  let step = U.spacing.x * select(1.5, 3.0, U.isMoving > 0.0);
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
  let ray = createPrimaryRay(input.position);
  let step = U.spacing.x * select(1.2, 2.2, U.isMoving > 0.0);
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

    let gradient = getGradient(p);
    let strength = length(gradient);
    if (strength <= 12.0) {
      continue;
    }
    let value = getHU(p, 0.0);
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
