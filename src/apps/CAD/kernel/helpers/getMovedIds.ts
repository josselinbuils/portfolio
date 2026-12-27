import { type Feature } from '../../types/Feature';
import { getCreatorId } from '../../utils/features';
import { type KernelState } from './applyFeature';

/** The bodies that a move or an assembly takes with the one it was picked on. */
export function getMovedIds(
  { bodies, importedLabels }: KernelState,
  feature: Feature,
): string[] {
  if (feature.type !== 'assemble' && feature.type !== 'move') {
    return [];
  }
  const bodyId =
    feature.type === 'move' ? feature.bodyId : feature.from?.bodyId;

  if (bodyId === undefined) {
    return [];
  }
  const creatorId = getCreatorId(bodyId);

  return feature.isWhole && importedLabels.has(creatorId)
    ? [...bodies.keys()].filter((id) => getCreatorId(id) === creatorId)
    : [bodyId];
}
