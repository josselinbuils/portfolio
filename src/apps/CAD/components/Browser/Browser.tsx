import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import { editFeature, selectItem } from '../../store/actions';
import { getShownBodies } from '../../store/getShownBodies';
import { useCADStore } from '../../store/useCADStore';
import {
  applyDraft,
  getBodyLook,
  getBodyName,
  isVisible,
} from '../../utils/features';
import classes from './Browser.module.css';
import { BrowserItem } from './components/BrowserItem';

/** Lists the bodies and the sketches of the document. */
export const Browser: FunctionComponent = () => {
  const {
    draft,
    history,
    isPickingPlane,
    isSectionOpen,
    paintedBodyId,
    selection,
    toggledIds,
  } = useCADStore();
  const bodies = useCADStore(getShownBodies) ?? [];
  const features = applyDraft(history.present, draft?.present);
  const sketches = features.filter(({ type }) => type === 'sketch');

  const bodyItems = bodies.map(({ id }, index) => ({
    color: getBodyLook(features, id, index).color,
    id,
    isBody: true,
    // Also when a part of it is selected in the 3D view
    isSelected:
      paintedBodyId === id ||
      selection.some((item) => item.kind !== 'profile' && item.bodyId === id),
    name: getBodyName(features, id),
    onClick: () => selectItem({ bodyId: id, kind: 'body' }, false),
    title: 'Select the body',
  }));
  const sketchItems = sketches.map(({ id, name }) => ({
    color: 'var(--cad-sketch)',
    id,
    isBody: false,
    isSelected: false,
    name,
    onClick: () => editFeature(id),
    title: 'Edit the sketch',
  }));

  return (
    <nav
      aria-label="Browser"
      className={cn(classes.browser, {
        [classes.editing]: draft || isPickingPlane || isSectionOpen,
      })}
    >
      {[
        { items: bodyItems, title: 'Bodies' },
        { items: sketchItems, title: 'Sketches' },
      ].map(({ items, title: listTitle }) => (
        <section key={listTitle}>
          <h2 className={classes.title}>
            {listTitle}
            <span>{items.length}</span>
          </h2>
          <ul className={classes.list}>
            {items.map((item) => (
              <BrowserItem
                isVisible={isVisible(features, toggledIds, item.id)}
                key={item.id}
                {...item}
              />
            ))}
          </ul>
        </section>
      ))}
    </nav>
  );
};
