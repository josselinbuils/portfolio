import { type PageId } from '../../../types/Page';
import { type Engine } from '../../core/Engine';
import { type AnnotationHandle } from '../../core/handles';
import { openAnnotation } from '../annotations/openAnnotation';
import { type Field } from './readForm';

/** The pages where some fields are. */
export function getFieldPages(fields: Field[]): PageId[] {
  const pages = fields.flatMap(({ widgets }) =>
    widgets.flatMap(({ pageId }) => (pageId === undefined ? [] : [pageId])),
  );
  return [...new Set(pages)];
}

/** Goes through the places of a field that are in the document. */
export function mapWidgets<Result>(
  engine: Engine,
  { widgets }: Field,
  callback: (annotation: AnnotationHandle) => Result,
): Result[] {
  return widgets.flatMap(({ number, pageId }) =>
    pageId === undefined
      ? []
      : [openAnnotation(engine, pageId, number, callback)],
  );
}
