import { type FunctionComponent } from 'preact';

import { usePDFApp, usePDFState } from '../../../store/PDFApp';
import { select } from '../../../store/selectionActions';
import {
  type Annotation,
  type AnnotationType,
} from '../../../types/Annotation';
import classes from '../SidePanel.module.css';

export type AnnotationListProps = { annotations: Annotation[] };

const NAMES: Record<AnnotationType, string> = {
  arrow: 'Arrow',
  ellipse: 'Ellipse',
  highlight: 'Highlight',
  ink: 'Drawing',
  line: 'Line',
  note: 'Note',
  other: 'Annotation',
  rectangle: 'Rectangle',
  signature: 'Signature',
  strikeout: 'Strikeout',
  underline: 'Underline',
};

/** While reading, they only show their text. */
export const AnnotationList: FunctionComponent<AnnotationListProps> = ({
  annotations,
}) => {
  const app = usePDFApp();
  const pages = usePDFState((state) => state.pages);
  const selection = usePDFState((state) => state.selection);
  const pageIndexes = new Map(pages.map(({ id }, index) => [id, index]));

  return (
    <ul className={classes.list}>
      {annotations
        .toSorted(
          (a, b) =>
            (pageIndexes.get(a.pageId) ?? 0) - (pageIndexes.get(b.pageId) ?? 0),
        )
        .map(({ author, box, color, id, pageId, text, type }) => (
          <li key={`${pageId} ${id}`}>
            <button
              aria-current={
                selection?.type === 'annotations' &&
                selection.pageId === pageId &&
                selection.ids.includes(id)
              }
              className={classes.annotation}
              onClick={() => {
                app.setState({ scrollRequest: { box, pageId } });

                if (app.getState().tool !== 'read') {
                  select(app, { ids: [id], pageId, type: 'annotations' });
                } else if (text) {
                  app.setState({ openNote: { id, pageId } });
                }
              }}
              type="button"
            >
              <span className={classes.color} style={{ background: color }} />
              <span>
                {NAMES[type]} <small>{author}</small>
              </span>
              <small>p. {(pageIndexes.get(pageId) ?? 0) + 1}</small>
              {text && <span>{text}</span>}
            </button>
          </li>
        ))}
    </ul>
  );
};
