// Path tracing in the volume, with the hybrid scattering of Exposure Render:
// surfaces reflect the light, the rest diffuses it in all directions

// Steeper than in the tissues view: the surfaces must hold the light
fn getCinematicTissue(p: vec3f, value: f32) -> Tissue {
  var hasMuscles = false;

  if (isMode(MODE_CINEMATIC_LAYERS)) {
    let height = getLayerHeight(p);
    if (height < LAYER_BORDERS.x) {
      return getOuterTissue(p, value);
    }
    hasMuscles = height <= LAYER_BORDERS.y;
  }
  if (value <= 115.0) {
    let muscle = smoothstep(-10.0, 45.0, value) * smoothstep(3.5, 5.5, getDepth(p));
    let albedo = mix(
      vec3f(0.36, 0.055, 0.042), vec3f(0.50, 0.12, 0.085), getValueNoise(p / 9.0),
    );
    return Tissue(albedo, select(0.0, muscle * MAX_EXTINCTION, hasMuscles), 0.34);
  }

  var tissue = getTissue(p, value);
  let labels = getLabels(p);
  if (labels.x >= 0.25) {
    tissue.extinction *= 0.7;
  } else if (labels.y > 0.25) {
    // Same surface as getBloodField, without the noise
    tissue.extinction = 1.3 *
      smoothstep(U.bloodHU - 8.0, U.bloodHU + 8.0, getHU(p, U.bloodLevel));
  } else {
    tissue.extinction *= select(0.0, 18.0, hasMuscles);
  }
  return tissue;
}

// The skin, and what a section shows under it
fn getOuterTissue(p: vec3f, value: f32) -> Tissue {
  if (getDepth(p) > SKIN_THICKNESS) {
    return Tissue(
      shadeSection(p) * 2.0, MAX_EXTINCTION * smoothstep(-300.0, -200.0, value), 0.5,
    );
  }
  let muscle = smoothstep(-110.0, 70.0, getHU(p, 2.5));
  return Tissue(
    mix(vec3f(0.71, 0.445, 0.335), vec3f(0.67, 0.38, 0.285), muscle),
    MAX_EXTINCTION * smoothstep(-420.0, -200.0, value), 0.42,
  );
}

const MAX_EXTINCTION = 1.6;

fn getMaxExtinction(p: vec3f) -> f32 {
  let brick = getBrick(p);
  if (isMode(MODE_CINEMATIC_LAYERS)) {
    return select(MAX_EXTINCTION, 0.0, brick.y < -880.0);
  }
  return select(MAX_EXTINCTION, 0.0, brick.y < 100.0 || max(brick.z, brick.w) <= 0.1);
}

struct Collision { hasHit: bool, p: vec3f, tissue: Tissue }

// Delta tracking, with one maximum per brick
fn track(ray: Ray, state: ptr<function, u32>) -> Collision {
  var t = ray.near;
  for (var i = 0; i < 700 && t < ray.far; i++) {
    let start = ray.origin + ray.direction * t;
    let maxExtinction = getMaxExtinction(start);
    let exit = getBrickExit(start, ray.direction);
    let distance = -log(1.0 - random(state)) / max(maxExtinction, 1e-6);
    if (distance > exit) {
      t += exit;
      continue;
    }
    t += distance;
    if (t >= ray.far) {
      break;
    }
    let p = ray.origin + ray.direction * t;
    let tissue = getCinematicTissue(p, getHU(p + getRandomOffset(state) * U.spacing, 0.0));
    if (random(state) * maxExtinction < tissue.extinction) {
      return Collision(true, p, tissue);
    }
  }
  return Collision(false, vec3f(0.0), Tissue(vec3f(0.0), 0.0, 1.0));
}

fn getDiscPoint(basis: Basis, state: ptr<function, u32>) -> vec3f {
  let radius = sqrt(random(state));
  let angle = 2.0 * PI * random(state);
  return (basis.x * cos(angle) + basis.y * sin(angle)) * radius;
}

// Density proportional to the cosine with the normal
fn getHemisphereDirection(n: vec3f, state: ptr<function, u32>) -> vec3f {
  let point = getDiscPoint(createBasis(n), state);
  return normalize(point + n * sqrt(max(1.0 - dot(point, point), 0.0)));
}

fn getSphereDirection(state: ptr<function, u32>) -> vec3f {
  let z = 1.0 - 2.0 * random(state);
  let angle = 2.0 * PI * random(state);
  return vec3f(sqrt(max(1.0 - z * z, 0.0)) * vec2f(cos(angle), sin(angle)), z);
}

// Starts a bit further, not to hit the same point again
fn createSecondaryRay(p: vec3f, direction: vec3f) -> Ray {
  let ray = createRay(p + direction * 0.7, direction);
  return Ray(ray.origin, ray.direction, 0.0, ray.far);
}

fn tracePath(primaryRay: Ray, state: ptr<function, u32>) -> vec3f {
  var ray = primaryRay;
  var throughput = vec3f(1.0);
  var light = vec3f(0.0);

  for (var bounce = 0; bounce < 4; bounce++) {
    let collision = track(ray, state);
    if (!collision.hasHit) {
      if (bounce > 0) {
        light += throughput * getEnvironment(ray.direction);
      }
      break;
    }
    let p = collision.p;
    let tissue = collision.tissue;
    let v = -ray.direction;
    let gradient = getSmoothGradient(p, 0.0);
    let strength = length(gradient);
    var n = -gradient / max(strength, 1e-3);
    let facing = dot(n, v);
    let isSurface = random(state) < 1.0 - exp(-strength / 45.0) && facing > -0.2;
    if (facing < 0.0) {
      n = normalize(n - v * facing * 1.05);
    }

    // The light is a disc of 13 degrees
    let l = normalize(
      U.lightDirection + getDiscPoint(createBasis(U.lightDirection), state) * 0.23,
    );
    var direct = tissue.albedo * 0.25;
    if (isSurface) {
      direct = tissue.albedo * max(dot(n, l), 0.0) + getSpecular(n, v, l, tissue.roughness);
    }
    if (any(direct > vec3f(0.001)) && !track(createSecondaryRay(p, l), state).hasHit) {
      light += throughput * direct * LIGHT_COLOR * 1.15;
    }

    var next: vec3f;
    if (!isSurface) {
      next = getSphereDirection(state);
      throughput *= tissue.albedo;
    } else if (random(state) < 0.04 + 0.5 * pow(1.0 - max(dot(n, v), 0.0), 5.0)) {
      next = normalize(reflect(-v, n) + getSphereDirection(state) * tissue.roughness * 0.5);
      if (dot(next, n) <= 0.0) {
        break;
      }
    } else {
      next = getHemisphereDirection(n, state);
      throughput *= tissue.albedo;
    }

    // Russian roulette
    let survival = clamp(max(throughput.x, max(throughput.y, throughput.z)), 0.05, 1.0);
    if (random(state) > survival) {
      break;
    }
    throughput /= survival;
    ray = createSecondaryRay(p, next);
  }
  // Without a limit, rare bright paths would leave dots
  return min(light, vec3f(6.0));
}

@fragment
fn cinematic(input: VertexOutput) -> @location(0) vec4f {
  var state = createRandomState(input.position);
  let offset = vec2f(random(&state), random(&state)) - 0.5;
  let screenPoint = getScreenPoint(input.position.xy + offset);
  let lensPoint = getDiscPoint(Basis(U.right, U.down), &state) * U.aperture;
  let direction = normalize(U.direction * U.focus - lensPoint);
  let ray = createRay(screenPoint + lensPoint, direction);

  if (ray.near >= ray.far) {
    return accumulate(input.position, vec3f(0.0));
  }
  return accumulate(input.position, tracePath(ray, &state));
}
