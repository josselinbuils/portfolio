import { faChevronRight } from '@fortawesome/free-solid-svg-icons/faChevronRight';
import { faObjectGroup } from '@fortawesome/free-solid-svg-icons/faObjectGroup';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import {
  deleteBodies,
  editFeature,
  groupSelected,
  selectBodies,
  selectItem,
} from '../../store/actions';
import { getSelectedBodyIds } from '../../store/getSelectedBodyIds';
import { getShownBodies } from '../../store/getShownBodies';
import { useCADStore } from '../../store/useCADStore';
import {
  getBodyGroups,
  groupBodies,
  sortByGroup,
} from '../../utils/bodyGroups';
import {
  applyDraft,
  getBodyLook,
  getBodyName,
  hasCreator,
  isVisible,
  nameScrews,
} from '../../utils/features';
import { isAdding } from '../../utils/isAdding';
import classes from './Browser.module.css';
import { BodyList } from './components/BodyList';
import { BrowserItem } from './components/BrowserItem';

/** Until it is made. */
const NEW_GROUP = { id: '', name: '' };
/** As in the styles, where the lists would cover the view. */
const SMALL_SCREEN_QUERY = '(max-width: 599px), (max-height: 500px)';

/** Lists the bodies and the sketches of the document. */
export const Browser: FunctionComponent = () => {
  const {
    draft,
    history,
    isPickingPlane,
    isSectionOpen,
    isSelectingBodies,
    paintedBodyId,
    printedBodyId,
    selection,
    toggledIds,
  } = useCADStore();
  const bodies = useCADStore(getShownBodies) ?? [];
  const [isOpen] = useState(() => !matchMedia(SMALL_SCREEN_QUERY).matches);
  const importedLabels = useCADStore((state) => state.model?.importedLabels);
  const features = nameScrews(
    applyDraft(history.present, draft?.present),
    importedLabels,
  );
  const isEditing = draft !== undefined || isPickingPlane || isSectionOpen;
  const sketches = features.filter(({ type }) => type === 'sketch');

  const bodyIds = bodies
    .map(({ id }) => id)
    .filter((id) => hasCreator(features, id));
  const groups = getBodyGroups(features, bodyIds);
  const selectedIds = getSelectedBodyIds(selection);
  const grouping = isEditing
    ? undefined
    : groupBodies(groups, selectedIds, NEW_GROUP);

  const bodyItems = bodies
    .map(({ id }, index) => ({
      color: getBodyLook(features, id, index).color,
      id,
      isBody: true,
      // Also when a part of it is selected in the 3D view
      isSelected:
        paintedBodyId === id ||
        printedBodyId === id ||
        selectedIds.includes(id),
      isVisible: isVisible(features, toggledIds, id),
      name: getBodyName(features, id),
      onClick: (event: MouseEvent) => selectBody(event, id),
      onDelete: isEditing ? undefined : () => deleteBodies([id]),
      title: 'Select the body',
    }))
    .filter(({ id }) => bodyIds.includes(id));
  const sketchItems = sketches.map(({ id, name }) => ({
    color: 'var(--cad-sketch)',
    id,
    isBody: false,
    isSelected: false,
    isVisible: isVisible(features, toggledIds, id),
    name,
    onClick: () => editFeature(id),
    title: 'Edit the sketch',
  }));

  function selectBody(event: MouseEvent, bodyId: string): void {
    const lastId = selectedIds.at(-1);

    if (event.shiftKey && lastId !== undefined && !isEditing) {
      const ids = sortByGroup(groups, bodyIds);
      const [from, to] = [lastId, bodyId]
        .map((id) => ids.indexOf(id))
        .sort((first, second) => first - second);
      const newIds = ids
        .slice(from, to + 1)
        .filter((id) => !selectedIds.includes(id));

      if (newIds.length > 0) {
        selectBodies(newIds);
        return;
      }
    }
    selectItem(
      { bodyId, kind: 'body' },
      isAdding(event) ||
        // A finger has no key to hold
        (isSelectingBodies &&
          !isEditing &&
          matchMedia('(pointer: coarse)').matches),
    );
  }

  return (
    <nav
      aria-label="Browser"
      className={cn(classes.browser, {
        [classes.editing]: isEditing,
      })}
    >
      {[
        {
          button: grouping && (
            <button
              className={classes.group}
              onClick={({ currentTarget }) => {
                groupSelected();
                // To type the name
                currentTarget.closest('details')!.open = true;
              }}
              type="button"
            >
              <FontAwesomeIcon icon={faObjectGroup} />
              <span className={classes.text}>
                {grouping.group === NEW_GROUP
                  ? `Group ${selectedIds.length}`
                  : `Add to ${grouping.group.name}`}
              </span>
            </button>
          ),
          content: (
            <BodyList groups={groups} isEditing={isEditing} items={bodyItems} />
          ),
          count: bodyItems.length,
          title: 'Bodies',
        },
        {
          content: sketchItems.map((item) => (
            <BrowserItem key={item.id} {...item} />
          )),
          count: sketchItems.length,
          title: 'Sketches',
        },
      ].map(({ button, content, count, title: listTitle }) => (
        <details key={listTitle} open={isOpen}>
          <summary>
            <h2 className={classes.title}>
              <FontAwesomeIcon
                className={classes.chevron}
                icon={faChevronRight}
              />
              {listTitle}
              {button ?? <span className={classes.count}>{count}</span>}
            </h2>
          </summary>
          <ul className={classes.list}>{content}</ul>
        </details>
      ))}
    </nav>
  );
};
