import {
  type CornerRef,
  type EdgeRef,
  type Feature,
  type SeatRef,
} from '../../../types/Feature';
import { type BodyMesh } from '../../../types/Model';
import {
  createCornerRef,
  resolveCorner,
  resolveEdge,
  resolveFace,
  resolveSameFace,
} from '../../../utils/topologyRefs';
import { type KernelState } from '../applyFeature';
import { meshShape } from '../meshShape';

type AnyRef = EdgeRef & Partial<Pick<SeatRef, 'normal'>> & { kind?: string };

/** No body has as many items: they are only looked for by their place. */
const ANY_COUNT = -1;

/**
 * Makes what a feature uses on the bodies only depend on its place, so that it is
 * still found once other features are removed.
 */
export function pinRefs(feature: Feature, state: KernelState): Feature {
  return replaceRefs(feature, (ref) => {
    const { count, index, ...place } = locate(ref, state) ?? ref;

    return { ...place, count: ANY_COUNT, index: ANY_COUNT };
  });
}

/** The other way around, with the bodies the feature is now applied to. */
export function unpinRefs(feature: Feature, state: KernelState): Feature {
  return replaceRefs(feature, (ref) => locate(ref, state) ?? ref);
}

function findFace(ref: AnyRef, mesh: BodyMesh) {
  const seat: SeatRef = { ...ref, kind: 'face' };
  const { normal } = ref;

  // Another face of the same plane is as good for most of the features
  return (
    resolveSameFace(seat, mesh) ??
    (normal && resolveFace({ ...ref, normal }, mesh))
  );
}

function isRef(value: object): value is AnyRef {
  return 'bodyId' in value && 'center' in value && 'count' in value;
}

/** The same reference as if it was just picked. */
function locate(ref: AnyRef, { bodies }: KernelState): AnyRef | undefined {
  const body = bodies.get(ref.bodyId);

  if (!body) {
    return;
  }
  const mesh = meshShape(body);

  if (ref.kind === 'corner') {
    const point = resolveCorner(ref as CornerRef, mesh);

    return point && createCornerRef(point, [{ ...mesh, id: ref.bodyId }]);
  }
  const isFace = ref.kind === 'face' || (!ref.kind && ref.normal);
  const items = isFace ? mesh.faces : mesh.edges;
  const item = isFace ? findFace(ref, mesh) : resolveEdge(ref, mesh);

  return (
    item && {
      ...ref,
      center: item.center,
      count: items.length,
      index: items.findIndex(({ hashCode }) => hashCode === item.hashCode),
    }
  );
}

function replaceRefs<Value>(
  value: Value,
  replace: (ref: AnyRef) => AnyRef,
): Value {
  if (typeof value !== 'object' || value === null) {
    return value;
  }
  if (isRef(value)) {
    return replace(value) as Value;
  }
  if (Array.isArray(value)) {
    return value.map((item: unknown) => replaceRefs(item, replace)) as Value;
  }
  return Object.fromEntries(
    Object.entries(value).map(([key, item]: [string, unknown]) => [
      key,
      // Faces of the finished bodies, not of what the feature is applied to
      key === 'printFaces' ? item : replaceRefs(item, replace),
    ]),
  ) as Value;
}
