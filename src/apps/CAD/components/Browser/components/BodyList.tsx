import { type FunctionComponent } from 'preact';

import { useCADStore } from '../../../store/useCADStore';
import { type getBodyGroups } from '../../../utils/bodyGroups';
import { BrowserItem, type BrowserItemProps } from './BrowserItem';
import { GroupItem } from './GroupItem';

export type BodyListProps = {
  /** Number of groups that the list is in. */
  depth?: number;
  groups: ReturnType<typeof getBodyGroups>;
  isEditing: boolean;
  items: BrowserItemProps[];
};

/** Shows each group as a line that can be unfolded. */
export const BodyList: FunctionComponent<BodyListProps> = ({
  depth = 0,
  groups,
  isEditing,
  items,
}) => {
  const newGroupId = useCADStore((state) => state.newGroupId);
  const getGroup = ({ id }: BrowserItemProps) => groups.get(id)?.at(depth);

  return (
    <>
      {[
        ...Map.groupBy(
          items,
          (item) => getGroup(item)?.id ?? `body ${item.id}`,
        ),
      ].map(([key, members]) => {
        const group = getGroup(members[0]);

        return group ? (
          <GroupItem
            hasNewGroup={members.some(({ id }) =>
              groups
                .get(id)!
                .slice(depth + 1)
                .some((other) => other.id === newGroupId),
            )}
            id={group.id}
            isEditing={isEditing}
            isNew={group.id === newGroupId}
            items={members}
            key={key}
            name={group.name}
          >
            <BodyList
              depth={depth + 1}
              groups={groups}
              isEditing={isEditing}
              items={members}
            />
          </GroupItem>
        ) : (
          <BrowserItem key={key} {...members[0]} />
        );
      })}
    </>
  );
};
