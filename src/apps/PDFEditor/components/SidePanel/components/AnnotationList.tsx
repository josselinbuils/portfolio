import { type FunctionComponent } from 'preact';

import { type PDFApp, usePDFApp, usePDFState } from '../../../store/PDFApp';
import { select } from '../../../store/selectionActions';
import { type AnnotationType } from '../../../types/Annotation';
import { useDocumentData } from '../hooks/useDocumentData';
import classes from '../SidePanel.module.css';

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

const readAnnotations = async (engine: PDFApp['engine']) =>
  engine.getAnnotations();

export const AnnotationList: FunctionComponent = () => {
  const app = usePDFApp();
  const annotations = useDocumentData(readAnnotations);
  const pages = usePDFState((state) => state.pages);
  const selection = usePDFState((state) => state.selection);
  const pageIndexes = new Map(pages.map(({ id }, index) => [id, index]));

  if (annotations?.length === 0) {
    return <p className={classes.empty}>This file has no annotation.</p>;
  }
  return (
    <ul className={classes.list}>
      {annotations
        ?.toSorted(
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
                select(app, { ids: [id], pageId, type: 'annotations' });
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
