const KIND_NONE = 0;
const KIND_BONE = 1;
const KIND_SKIN = 2;
const KIND_MUSCLE = 3;
const KIND_BLOOD = 4;
const KIND_SLICE = 5; // The voxels of the cut plane
const KIND_SECTION = 6; // The flesh where a layer or the scan ends

const LAYER_BORDERS = vec2f(0.4, 0.62);
const SKIN_THICKNESS = 4.5;

struct Field { value: f32, kind: i32 }

fn getBoneField(p: vec3f, value: f32) -> Field {
  let label = getLabels(p).x;
  // Spongy bone is hardly denser than the blood: a lower threshold where the
  // label is certain
  let threshold = mix(215.0, 140.0, smoothstep(0.55, 0.95, label));
  return Field(min(value - threshold, (label - 0.3) * 1500.0), KIND_BONE);
}

fn getSkinField(value: f32) -> Field {
  return Field(value + 250.0, KIND_SKIN);
}

fn getMuscleField(p: vec3f, value: f32, depth: f32) -> Field {
  return Field(min(value, (getDepth(p) - depth) * 60.0), KIND_MUSCLE);
}

fn getBloodField(p: vec3f) -> Field {
  let labels = getLabels(p);
  let density = getHU(p, U.bloodLevel) - U.bloodHU;
  return Field(
    min(min(density, (labels.y - 0.3) * 250.0), (0.5 - labels.x) * 400.0), KIND_BLOOD,
  );
}

fn join(a: Field, b: Field) -> Field {
  if (b.value > a.value) {
    return b;
  }
  return a;
}

// The borders between the layers are slightly tilted
fn getLayerHeight(p: vec3f) -> f32 {
  return getHeight(p) + 0.0004 * (p.x - 0.5 * U.dimensions.x * U.spacing.x);
}

fn getPeelField(p: vec3f, value: f32) -> Field {
  let bone = getBoneField(p, value);
  let blood = getBloodField(p);
  // 0: skin, 1: muscles, 2: vessels and organs, 3: bones
  let step = U.depth * 3.0;

  if (step <= 1.0) {
    // Through the skin then the fat
    let toMuscle = smoothstep(0.55, 1.0, step);
    let surface = min(
      mix(getHU(p, 1.0), value, toMuscle) - mix(-250.0, 0.0, toMuscle),
      (getDepth(p) - step * SKIN_THICKNESS) * 60.0,
    );
    let kind = select(KIND_MUSCLE, KIND_SKIN, step < 0.12);
    return join(join(bone, blood), Field(surface, kind));
  }
  if (step <= 2.0) {
    // Deeper and deeper into the muscles
    let depth = SKIN_THICKNESS + 58.0 * pow(step - 1.0, 1.4);
    return join(join(bone, blood), getMuscleField(p, value, depth));
  }
  return join(bone, Field(blood.value - (step - 2.0) * 200.0, KIND_BLOOD));
}

// The surface at a point, its value is positive inside
fn getField(p: vec3f, value: f32) -> Field {
  switch (i32(U.mode)) {
    case MODE_SKIN, MODE_CUT: { return getSkinField(value); }
    case MODE_VESSELS: { return join(getBoneField(p, value), getBloodField(p)); }
    case MODE_LAYERS: {
      let height = getLayerHeight(p);
      if (height < LAYER_BORDERS.x) {
        return getSkinField(value);
      }
      let inner = join(getBoneField(p, value), getBloodField(p));
      if (height < LAYER_BORDERS.y) {
        return join(inner, getMuscleField(p, value, SKIN_THICKNESS));
      }
      return inner;
    }
    case MODE_PEEL: { return getPeelField(p, value); }
    default: { return getBoneField(p, value); }
  }
}

fn isBrickEmpty(p: vec3f) -> bool {
  let brick = getBrick(p);
  switch (i32(U.mode)) {
    case MODE_BONES: { return brick.y < 140.0 || brick.z < 0.28; }
    case MODE_VESSELS: { return brick.y < 100.0 || max(brick.z, brick.w) < 0.28; }
    default: { return brick.y < -260.0; }
  }
}

struct Hit { p: vec3f, kind: i32 }

fn findSurface(ray: Ray, dither: f32) -> Hit {
  if (ray.near >= ray.far) {
    return Hit(ray.origin, KIND_NONE);
  }
  let start = ray.origin + ray.direction * (ray.near + 0.05);
  let startValue = getHU(start, 0.0);

  if (isMode(MODE_CUT) && abs(getHeight(start) - getCutHeight()) < 0.001) {
    if (getDepth(start) > 2.0 || startValue > -250.0) {
      return Hit(start, KIND_SLICE);
    }
  } else if (getField(start, startValue).value > 0.0) {
    return Hit(start, KIND_SECTION);
  }

  let step = min(U.spacing.x, U.spacing.y) * select(1.0, 1.4, U.isMoving > 0.0);
  var t = ray.near + step * dither;
  var previous = t;

  for (var i = 0; i < 2000 && t < ray.far; i++) {
    let p = ray.origin + ray.direction * t;
    if (isBrickEmpty(p)) {
      previous = t;
      t += getBrickExit(p, ray.direction);
      continue;
    }
    if (getField(p, getHU(p, 0.0)).value > 0.0) {
      return refineSurface(ray, previous, t);
    }
    previous = t;
    t += step;
  }
  return Hit(ray.origin, KIND_NONE);
}

// Bisection on the smooth field
fn refineSurface(ray: Ray, outside: f32, inside: f32) -> Hit {
  var near = outside;
  var far = inside;
  for (var i = 0; i < 6; i++) {
    let middle = (near + far) * 0.5;
    let p = ray.origin + ray.direction * middle;
    if (getField(p, getSmoothHU(p)).value > 0.0) {
      far = middle;
    } else {
      near = middle;
    }
  }
  let p = ray.origin + ray.direction * far;
  let field = getField(p, getSmoothHU(p) + 40.0);
  // Far above the threshold: the border of a layer, not of a tissue
  if (isMode(MODE_LAYERS) && field.value > 160.0 && field.kind != KIND_BONE) {
    return Hit(p, KIND_SECTION);
  }
  return Hit(p, field.kind);
}

fn getSurfaceNormal(hit: Hit) -> vec3f {
  let p = hit.p;
  var gradient: vec3f;
  switch (hit.kind) {
    case KIND_SKIN: { gradient = getSmoothGradient(p, 2.0); }
    case KIND_BLOOD: { gradient = getSmoothGradient(p, min(U.bloodLevel, 1.0)); }
    case KIND_MUSCLE: {
      // Its border is sometimes a depth under the skin, not a density
      for (var axis = 0; axis < 3; axis++) {
        var offset = vec3f(0.0);
        offset[axis] = 1.8;
        gradient[axis] =
          min(getField(p + offset, getSmoothHU(p + offset)).value, 300.0) -
          min(getField(p - offset, getSmoothHU(p - offset)).value, 300.0);
      }
    }
    default: { gradient = getSmoothGradient(p, 0.0); }
  }
  return -normalize(gradient + vec3f(1e-5));
}

struct Material { albedo: vec3f, roughness: f32, softness: f32 }

fn getMaterial(p: vec3f, n: vec3f, kind: i32) -> Material {
  let under = getHU(p - n * 1.8, 0.0);
  let grain = getValueNoise(p / 1.7);
  let mottle = getValueNoise(p / 9.0);

  switch (kind) {
    case KIND_SKIN: {
      // Redder where it lies on muscle, paler on fat
      let muscle = smoothstep(-110.0, 70.0, getHU(p - n * 8.0, 2.5));
      let albedo = mix(vec3f(0.79, 0.545, 0.43), vec3f(0.75, 0.46, 0.365), muscle);
      return Material(
        albedo * (0.94 + 0.07 * mottle + 0.05 * grain), 0.44 + 0.12 * grain, 1.0,
      );
    }
    case KIND_MUSCLE: {
      let fat = 1.0 - smoothstep(-45.0, 45.0, under);
      let red = mix(vec3f(0.37, 0.058, 0.045), vec3f(0.50, 0.115, 0.08), mottle);
      return Material(
        mix(red, vec3f(0.76, 0.55, 0.29), fat * 0.85), 0.36 + 0.1 * grain, 0.35,
      );
    }
    case KIND_BLOOD: {
      let red = mix(vec3f(0.36, 0.022, 0.02), vec3f(0.47, 0.045, 0.032), mottle);
      return Material(red, 0.26 + 0.08 * grain, 0.3);
    }
    default: {
      let cortical = smoothstep(180.0, 850.0, under);
      let albedo = mix(vec3f(0.70, 0.47, 0.31), vec3f(0.90, 0.82, 0.68), cortical);
      return Material(
        albedo * (0.90 + 0.08 * mottle + 0.06 * grain), 0.42 + 0.12 * grain, 0.12,
      );
    }
  }
}

fn shadeSurface(hit: Hit) -> vec3f {
  let p = hit.p;
  let v = -U.direction;
  var n = getSurfaceNormal(hit);
  let facing = dot(n, v);
  if (facing < 0.0) {
    // Seen from the inside
    n = normalize(n - v * facing * 1.02);
  }
  let material = getMaterial(p, n, hit.kind);
  let albedo = material.albedo;
  let shadow = getConeVisibility(p + n * 1.5, U.lightDirection, 0.13, 260.0, 2.5);

  // The light goes further in the red, as it does under the skin
  let wrap = vec3f(0.34, 0.20, 0.14) * material.softness;
  let diffuse = max(
    (dot(n, U.lightDirection) + wrap) / ((1.0 + wrap) * (1.0 + wrap)), vec3f(0.0),
  );
  let softShadow = pow(
    vec3f(shadow), mix(vec3f(1.0), vec3f(0.62, 0.88, 1.0), material.softness),
  );

  var color = albedo * diffuse * softShadow * LIGHT_COLOR;
  // The light bounces between close surfaces
  color += albedo * getAmbientLight(p, n) * mix(vec3f(1.0), albedo * 1.35 + 0.25, 0.35);
  // The light that went through the skin
  color += albedo * albedo * 0.085 * material.softness * LIGHT_COLOR;
  color += getSpecular(n, v, U.lightDirection, material.roughness) * shadow * LIGHT_COLOR;

  let mirror = reflect(-v, n);
  let fresnel = 0.03 + 0.5 * pow(1.0 - max(facing, 0.0), 5.0);
  color += getEnvironment(mirror) * getConeVisibility(p + n, mirror, 0.45, 80.0, 3.0) *
    fresnel * 0.7;
  return color;
}

// The grey levels of the slices, with a window of 40/400
fn shadeSlice(p: vec3f) -> vec3f {
  let grey = clamp((getSmoothHU(p) + 160.0) / 400.0, 0.0, 1.0);
  return pow(grey, 2.2) * vec3f(0.90, 0.93, 0.95) + vec3f(0.004, 0.005, 0.007);
}

// The colours of an anatomical section
fn shadeSection(p: vec3f) -> vec3f {
  let value = getSmoothHU(p);
  var color = mix(vec3f(0.02), vec3f(0.80, 0.60, 0.33), smoothstep(-500.0, -130.0, value));
  color = mix(color, vec3f(0.42, 0.075, 0.055), smoothstep(-70.0, 30.0, value));
  color = mix(color, vec3f(0.62, 0.20, 0.13), smoothstep(50.0, 160.0, value));
  color = mix(color, vec3f(0.86, 0.76, 0.60), smoothstep(170.0, 420.0, value));
  return color * 0.5;
}

@fragment
fn surfaces(input: VertexOutput) -> @location(0) vec4f {
  let hit = findSurface(createPrimaryRay(input.position), getDither(input.position));
  setConeJitter(input.position);
  var color = vec3f(0.0);
  switch (hit.kind) {
    case KIND_NONE: {}
    case KIND_SLICE: { color = shadeSlice(hit.p); }
    case KIND_SECTION: { color = shadeSection(hit.p); }
    default: { color = shadeSurface(hit); }
  }
  return accumulate(input.position, color);
}

@fragment
fn engraving(input: VertexOutput) -> @location(0) vec4f {
  let paper = vec3f(0.93, 0.88, 0.78);
  let hit = findSurface(createPrimaryRay(input.position), getDither(input.position));
  if (hit.kind == KIND_NONE) {
    return accumulate(input.position, paper);
  }
  setConeJitter(input.position);
  let p = hit.p;
  let n = getSurfaceNormal(hit);
  let light = max(dot(n, U.lightDirection), 0.0) *
    getConeVisibility(p + n * 1.5, U.lightDirection, 0.12, 200.0, 2.5);
  let ambient = dot(getAmbientLight(p, n), vec3f(0.45));
  let tone = clamp((light + ambient) * 0.75, 0.0, 1.0);

  // The lines are tilted slices of the volume, wider in the shadows
  let lines = getHatching(p, vec3f(0.25, 0.35, 1.0), 0.95 - tone * 1.15);
  let crossedLines = getHatching(p, vec3f(1.0, 0.4, -0.5), 0.55 - tone * 1.5);
  let outline = 1.0 - smoothstep(0.16, 0.34, max(dot(n, -U.direction), 0.0));
  let ink = max(max(lines, crossedLines), outline);
  return accumulate(input.position, mix(paper * 1.03, vec3f(0.10, 0.07, 0.06), ink));
}

fn getHatching(p: vec3f, axis: vec3f, width: f32) -> f32 {
  let wave = abs(fract(dot(p, normalize(axis)) / 2.6) - 0.5) * 2.0;
  return 1.0 - smoothstep(-0.18, 0.18, wave - width);
}
