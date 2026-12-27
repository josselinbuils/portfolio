import { type Engine } from '../../core/Engine';
import { type AnnotationHandle } from '../../core/handles';
import { openAnnotation } from '../annotations/openAnnotation';
import { type Field } from './readForm';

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
