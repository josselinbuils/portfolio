import { type FunctionComponent } from 'preact';

import { BODY_COLORS } from '../../constants';
import { editFeature, exportDocument, selectItem } from '../../store/actions';
import { getShownBodies } from '../../store/getShownBodies';
import { useCADStore } from '../../store/useCADStore';
import { type FileFormat } from '../../types/Feature';
import { applyDraft, getBodyName, isVisible } from '../../utils/features';
import classes from './Browser.module.css';
import { BrowserItem } from './components/BrowserItem';

/** Lists the bodies and the sketches of the document. */
export const Browser: FunctionComponent = () => {
  const { draft, history, selection, toggledIds } = useCADStore();
  const bodies = useCADStore(getShownBodies) ?? [];
  const features = applyDraft(history.present, draft?.present);
  const sketches = features.filter(({ type }) => type === 'sketch');

  const bodyItems = bodies.map(({ id }, index) => ({
    color: BODY_COLORS[index % BODY_COLORS.length],
    id,
    isSelected: selection.some(
      (item) => item.kind === 'body' && item.bodyId === id,
    ),
    name: getBodyName(features, id),
    onClick: () => selectItem({ bodyId: id, kind: 'body' }, false),
    onExport: (format: FileFormat) => void exportDocument(format, id),
    title: 'Select the body',
  }));
  const sketchItems = sketches.map(({ id, name }) => ({
    color: 'var(--cad-sketch)',
    id,
    isSelected: false,
    name,
    onClick: () => editFeature(id),
    title: 'Edit the sketch',
  }));

  return (
    <nav aria-label="Browser" className={classes.browser}>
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
