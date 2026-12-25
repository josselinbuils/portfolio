const LIGHT_COLOR = vec3f(1.25, 1.1625, 1.0375);

struct Basis { x: vec3f, y: vec3f }

fn createBasis(n: vec3f) -> Basis {
  let other = select(vec3f(1.0, 0.0, 0.0), vec3f(0.0, 1.0, 0.0), abs(n.x) > 0.7);
  let x = normalize(cross(other, n));
  return Basis(x, cross(n, x));
}

// Studio: a large soft box above, a dim warm floor, a cool light behind
fn getEnvironment(direction: vec3f) -> vec3f {
  let up = -dot(direction, U.down);
  let back = dot(direction, U.direction);
  let side = dot(direction, U.right);
  let sky = mix(vec3f(0.075, 0.053, 0.045), vec3f(0.315, 0.353, 0.42), smoothstep(-0.7, 0.9, up));
  let rim = vec3f(0.605, 0.792, 1.1) * smoothstep(0.35, 0.95, back * 0.8 + side * 0.55);
  let fill = vec3f(0.16, 0.138, 0.115) * max(-back, 0.0);
  return sky + rim + fill;
}

// Another one for each pixel and each sample, hides the grid of the opacity texture
var<private> coneJitter = 0.5;

fn setConeJitter(position: vec4f) {
  // The triangle wave avoids a jump from the end to the start of the sequence
  let sequence = f32(reverseBits(u32(sampleIndex))) / 4294967296.0;
  let offset = dot(floor(position.yx), vec2f(0.7548777, 0.5698403));
  coneJitter = abs(2.0 * fract(offset + sequence) - 1.0);
}

// Free fraction of a cone, from the mip levels of the opacity texture
fn getConeVisibility(
  p: vec3f, direction: vec3f, tangent: f32, reach: f32, offset: f32,
) -> f32 {
  let voxelSize = U.spacing.x * 2.0;
  // The skin is smooth and often grazing: starts further from it
  let start = offset + select(0.0, 5.0, isMode(MODE_SKIN) || isMode(MODE_CUT));
  var visibility = 1.0;
  var t = start * (0.65 + 0.7 * coneJitter);
  for (var i = 0; i < 12 && t < reach && visibility > 0.03; i++) {
    let width = max(voxelSize, 2.0 * t * tangent);
    let opacity = getOpacity(p + direction * t, log2(width / voxelSize));
    visibility *= 1.0 - clamp(opacity * 1.15, 0.0, 1.0);
    t += width * (0.6 + 0.4 * coneJitter);
  }
  return visibility;
}

fn getAmbientLight(p: vec3f, n: vec3f) -> vec3f {
  let basis = createBasis(n);
  var light = getEnvironment(n) * getConeVisibility(p, n, 0.55, 90.0, 3.5) * 0.28;
  for (var i = 0; i < 5; i++) {
    let angle = 2.0 * PI * (f32(i) + 0.3) / 5.0;
    let direction = normalize(
      n * 0.55 + (basis.x * cos(angle) + basis.y * sin(angle)) * 0.84
    );
    light += getEnvironment(direction) * getConeVisibility(p, direction, 0.55, 90.0, 3.5) * 0.144;
  }
  return light;
}

// GGX distribution, with the approximations of Schlick
fn getSpecular(n: vec3f, v: vec3f, l: vec3f, roughness: f32) -> f32 {
  let h = normalize(l + v);
  let nh = max(dot(n, h), 0.0);
  let nl = max(dot(n, l), 0.0);
  let nv = max(dot(n, v), 0.05);
  let a = roughness * roughness;
  let k = a * 0.5;
  let d = nh * nh * (a * a - 1.0) + 1.0;
  let visibility = 0.25 / ((nl * (1.0 - k) + k) * (nv * (1.0 - k) + k));
  let fresnel = 0.04 + 0.96 * pow(1.0 - max(dot(h, v), 0.0), 5.0);
  return a * a / (PI * d * d) * visibility * fresnel * nl;
}
