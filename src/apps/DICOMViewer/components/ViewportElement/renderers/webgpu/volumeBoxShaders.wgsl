@group(0) @binding(0) var<uniform> viewportSize: vec2<f32>;
@group(0) @binding(1) var<storage, read> shapes: array<Shape>;

// Line between two points of the viewport, or disc they are at the ends of
struct Shape {
  start: vec2<f32>,
  end: vec2<f32>,
  color: vec4<f32>,
  halfWidth: f32,
  isDisc: f32,
}

struct VertexOutput {
  @builtin(position) position: vec4<f32>,
  // Distance in pixels to the center of the shape, along its axes
  @location(0) offset: vec2<f32>,
  @location(1) @interpolate(flat) shapeIndex: u32,
}

@vertex
fn vertex(
  @builtin(vertex_index) vertexIndex: u32,
  @builtin(instance_index) shapeIndex: u32,
) -> VertexOutput {
  let corners = array<vec2<f32>, 4>(
    vec2(-1, -1),
    vec2(1, -1),
    vec2(-1, 1),
    vec2(1, 1),
  );
  let shape = shapes[shapeIndex];
  // Leaves room for the antialiased edges
  let offset = corners[vertexIndex] * (getHalfSize(shape) + 1);
  let direction = shape.end - shape.start;
  let xAxis = direction / max(length(direction), 0.0001);
  let yAxis = vec2(-xAxis.y, xAxis.x);
  let point = (shape.start + shape.end) / 2 + xAxis * offset.x +
    yAxis * offset.y;

  return VertexOutput(
    vec4(point / viewportSize * vec2(2, -2) + vec2(-1, 1), 0, 1),
    offset,
    shapeIndex,
  );
}

@fragment
fn fragment(input: VertexOutput) -> @location(0) vec4<f32> {
  let shape = shapes[input.shapeIndex];
  // Part of the pixel covered by the shape along each of its axes
  let coverage = saturate(getHalfSize(shape) - abs(input.offset) + 0.5);
  var alpha = coverage.x * coverage.y;

  if (shape.isDisc == 1) {
    alpha = saturate(shape.halfWidth - length(input.offset) + 0.5);
  }

  return vec4(shape.color.rgb, shape.color.a * alpha);
}

fn getHalfSize(shape: Shape) -> vec2<f32> {
  return vec2(distance(shape.start, shape.end) / 2, shape.halfWidth);
}
