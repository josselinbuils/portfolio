import { type BodyGroup, type Feature, type Followers } from '../types/Feature';
import { getCreatorId, haveSameImport } from './features';

/** The groups that each body is in, from the outermost one. */
type BodyGroups = Map<string, BodyGroup[]>;

/** The ones with a single body are left out. */
export function getBodyGroups(
  features: Feature[],
  bodyIds: string[],
): BodyGroups {
  const creators = new Map(features.map((feature) => [feature.id, feature]));
  const allGroups = new Map(
    bodyIds.map((bodyId): [string, BodyGroup[]] => {
      const creator = creators.get(getCreatorId(bodyId));
      const groups =
        creator?.bodyGroups?.[bodyId] ??
        (creator && haveSameImport([creator], bodyId, bodyId) ? [creator] : []);

      return [
        bodyId,
        groups.map(({ id, name }) => ({
          id,
          name: creators.get(id)?.name ?? name,
        })),
      ];
    }),
  );
  const counts = new Map<string, number>();

  for (const { id } of [...allGroups.values()].flat()) {
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return new Map(
    [...allGroups].map(([bodyId, groups]) => [
      bodyId,
      groups.filter(({ id }) => counts.get(id)! > 1),
    ]),
  );
}

/** The bodies that a step is about: the one that was chosen, and the ones that follow it. */
export function getFollowedIds(
  features: Feature[],
  bodyIds: string[],
  bodyId: string,
  { isWhole, otherBodyIds }: Followers,
): string[] {
  if (!isWhole) {
    return [bodyId];
  }
  return otherBodyIds
    ? [bodyId, ...otherBodyIds]
    : bodyIds.filter(
        (id) => id === bodyId || haveSameImport(features, id, bodyId),
      );
}

/** By default, the bodies of the smallest group follow. */
export function getFollowers(
  features: Feature[],
  bodyIds: string[],
  bodyId: string,
  followedIds?: string[],
): Followers {
  const groups = getBodyGroups(features, bodyIds);
  const group = groups.get(bodyId)?.at(-1);
  const ids =
    followedIds ?? (group ? getGroupBodyIds(groups, group.id) : [bodyId]);
  const fileIds = getFollowedIds(features, bodyIds, bodyId, { isWhole: true });
  const isFile =
    ids.length === fileIds.length && fileIds.every((id) => ids.includes(id));

  return {
    isWhole: true,
    otherBodyIds: isFile ? undefined : ids.filter((id) => id !== bodyId),
  };
}

export function getGroupBodyIds(groups: BodyGroups, groupId: string): string[] {
  return [...groups]
    .filter(([, bodyGroups]) => bodyGroups.some(({ id }) => id === groupId))
    .map(([bodyId]) => bodyId);
}

/**
 * Puts bodies in the new group, or in the only group that is selected with them.
 * The other groups that are entirely selected go in the new one as they are.
 * Undefined when the bodies already are a group.
 */
export function groupBodies(
  groups: BodyGroups,
  bodyIds: string[],
  newGroup: BodyGroup,
): { group: BodyGroup; groups: BodyGroups } | undefined {
  const partIds = new Set(
    [...groups]
      .filter(([bodyId]) => !bodyIds.includes(bodyId))
      .flatMap(([, path]) => path.map(({ id }) => id)),
  );
  const paths = bodyIds.map((bodyId) => groups.get(bodyId) ?? []);
  const wholeIndexes = paths.map((path) =>
    path.findIndex(({ id }) => !partIds.has(id)),
  );
  const parents = (paths.at(0) ?? []).filter(({ id }) =>
    paths.every((path) => path.some((group) => group.id === id)),
  );

  if (bodyIds.length < 2 || parents.some(({ id }) => !partIds.has(id))) {
    return;
  }
  const wholePaths = new Map(
    wholeIndexes.flatMap((wholeIndex, index) => {
      const path = paths[index].slice(0, wholeIndex + 1);
      return wholeIndex < 0 ? [] : [[path[wholeIndex].id, path]];
    }),
  );
  const joinedPath =
    wholePaths.size === 1 && wholeIndexes.includes(-1)
      ? [...wholePaths.values()][0]
      : undefined;
  const path = joinedPath ?? [...parents, newGroup];

  return {
    group: path.at(-1)!,
    groups: new Map(
      bodyIds.map((bodyId, index) => {
        const wholeIndex = wholeIndexes[index];

        return [
          bodyId,
          wholeIndex < 0
            ? path
            : [
                ...path,
                ...paths[index].slice(wholeIndex + (joinedPath ? 1 : 0)),
              ],
        ];
      }),
    ),
  };
}

/** In the order of the list, where the bodies of a group follow each other. */
export function sortByGroup(
  groups: BodyGroups,
  bodyIds: string[],
  depth = 0,
): string[] {
  return [
    ...Map.groupBy(
      bodyIds,
      (id) => groups.get(id)?.at(depth)?.id ?? `body ${id}`,
    ).values(),
  ].flatMap((ids) =>
    ids.length > 1 ? sortByGroup(groups, ids, depth + 1) : ids,
  );
}
