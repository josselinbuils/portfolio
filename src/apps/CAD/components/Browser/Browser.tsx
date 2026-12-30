import { faChevronRight } from '@fortawesome/free-solid-svg-icons/faChevronRight';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import {
  deleteBodies,
  deleteFeature,
  editFeature,
  selectItem,
} from '../../store/actions';
import { getShownBodies } from '../../store/getShownBodies';
import { useCADStore } from '../../store/useCADStore';
import { type Feature } from '../../types/Feature';
import {
  applyDraft,
  getBodyLook,
  getBodyName,
  getCreatorId,
  hasCreator,
  haveSameImport,
  isVisible,
  nameScrews,
} from '../../utils/features';
import classes from './Browser.module.css';
import { BrowserItem, type BrowserItemProps } from './components/BrowserItem';
import { ImportItem } from './components/ImportItem';

/** As in the styles, where the lists would cover the view. */
const SMALL_SCREEN_QUERY = '(max-width: 599px), (max-height: 500px)';

/** Lists the bodies and the sketches of the document. */
export const Browser: FunctionComponent = () => {
  const {
    draft,
    history,
    isPickingPlane,
    isSectionOpen,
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

  const bodyItems = bodies
    .map(({ id }, index) => ({
      color: getBodyLook(features, id, index).color,
      id,
      isBody: true,
      // Also when a part of it is selected in the 3D view
      isSelected:
        paintedBodyId === id ||
        printedBodyId === id ||
        selection.some((item) => item.kind !== 'profile' && item.bodyId === id),
      isVisible: isVisible(features, toggledIds, id),
      name: getBodyName(features, id),
      onClick: () => selectItem({ bodyId: id, kind: 'body' }, false),
      onDelete: isEditing ? undefined : () => deleteBodies([id]),
      title: 'Select the body',
    }))
    .filter(({ id }) => hasCreator(features, id));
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

  return (
    <nav
      aria-label="Browser"
      className={cn(classes.browser, {
        [classes.editing]: isEditing,
      })}
    >
      {[
        { items: bodyItems, title: 'Bodies' },
        { items: sketchItems, title: 'Sketches' },
      ].map(({ items, title: listTitle }) => (
        <details key={listTitle} open={isOpen}>
          <summary>
            <h2 className={classes.title}>
              <FontAwesomeIcon
                className={classes.chevron}
                icon={faChevronRight}
              />
              {listTitle}
              <span className={classes.count}>{items.length}</span>
            </h2>
          </summary>
          <ul className={classes.list}>
            {groupImports(items, features).map(([id, group]) =>
              group.length > 1 ? (
                <ImportItem
                  id={id}
                  items={group}
                  key={id}
                  name={features.find((feature) => feature.id === id)!.name}
                  onDelete={isEditing ? undefined : () => deleteFeature(id)}
                />
              ) : (
                <BrowserItem key={id} {...group[0]} />
              ),
            )}
          </ul>
        </details>
      ))}
    </nav>
  );
};

/** Gives the bodies of a same file under the id of its import. */
function groupImports(
  items: BrowserItemProps[],
  features: Feature[],
): [string, BrowserItemProps[]][] {
  return [
    ...Map.groupBy(items, ({ id }) =>
      haveSameImport(features, id, id) ? getCreatorId(id) : id,
    ),
  ];
}
