import { type Feature } from '../../types/Feature';
import { getCreatorId } from '../../utils/features';
import { type KernelState } from './applyFeature';

/** The bodies that a move, a scale or an assembly takes with the one it was picked on. */
export function getMovedIds(
  { bodies, importedLabels }: KernelState,
  feature: Feature,
): string[] {
  if (
    feature.type !== 'assemble' &&
    feature.type !== 'move' &&
    feature.type !== 'scale'
  ) {
    return [];
  }
  if (feature.type === 'move' && feature.isAll) {
    return [...bodies.keys()];
  }
  const bodyId =
    feature.type === 'assemble' ? feature.from?.bodyId : feature.bodyId;

  if (bodyId === undefined) {
    return [];
  }
  if (feature.isWhole && feature.otherBodyIds) {
    return [bodyId, ...feature.otherBodyIds.filter((id) => bodies.has(id))];
  }
  const creatorId = getCreatorId(bodyId);

  return feature.isWhole && importedLabels.has(creatorId)
    ? [...bodies.keys()].filter((id) => getCreatorId(id) === creatorId)
    : [bodyId];
}
