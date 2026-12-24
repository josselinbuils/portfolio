import { faEye } from '@fortawesome/free-regular-svg-icons/faEye';
import { faEyeSlash } from '@fortawesome/free-regular-svg-icons/faEyeSlash';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import { BODY_COLORS } from '../../constants';
import { editFeature, selectItem, toggleVisibility } from '../../store/actions';
import { useCADStore } from '../../store/useCADStore';
import { applyDraft, getBodyName, isVisible } from '../../utils/features';
import classes from './Browser.module.css';

/** Lists the bodies and the sketches of the document. */
export const Browser: FunctionComponent = () => {
  const { draft, history, model, selection, toggledIds } = useCADStore();
  const features = applyDraft(history.present, draft?.present);
  const sketches = features.filter(({ type }) => type === 'sketch');

  const bodyItems = (model?.bodies ?? []).map(({ id }, index) => ({
    color: BODY_COLORS[index % BODY_COLORS.length],
    id,
    isSelected: selection.some(
      ({ bodyId, kind }) => bodyId === id && kind === 'body',
    ),
    name: getBodyName(features, id),
    onClick: () => selectItem({ bodyId: id, kind: 'body' }, false),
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
            {items.map(({ color, id, isSelected, name, onClick, title }) => {
              const visible = isVisible(features, toggledIds, id);

              return (
                <li
                  className={cn(classes.item, {
                    [classes.hidden]: !visible,
                    [classes.selected]: isSelected,
                  })}
                  key={id}
                >
                  <button
                    className={classes.name}
                    onClick={onClick}
                    title={title}
                    type="button"
                  >
                    <span
                      className={classes.swatch}
                      style={{ background: color }}
                    />
                    <span className={classes.text}>{name}</span>
                  </button>
                  <button
                    aria-label={`${visible ? 'Hide' : 'Show'} ${name}`}
                    className={classes.visibility}
                    onClick={() => toggleVisibility(id)}
                    title={visible ? 'Hide' : 'Show'}
                    type="button"
                  >
                    <FontAwesomeIcon icon={visible ? faEye : faEyeSlash} />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </nav>
  );
};
