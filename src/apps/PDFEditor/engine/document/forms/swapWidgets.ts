import { type StepId } from '../../../types/Document';
import { type PageId } from '../../../types/Page';
import { type Engine } from '../../core/Engine';
import { setAnnotationsDeleted } from '../annotations/setAnnotationsDeleted';
import { getPendingChanges } from '../getPendingChanges';
import { getFieldPages } from './mapWidgets';
import { type Field } from './readForm';
import { readPartialName, renameField } from './renameField';
import { writeField } from './writeField';

type Swap = {
  /** The fields that lose or get places, as they are before and after. */
  changedFields?: { field: Field; newField: Field }[];
  /** Numbers of the places to remove. */
  hidden?: number[];
  /** The ones to give their name to, such as the new ones. */
  namedFields?: Field[];
  /** Numbers of the places to add. */
  shown?: number[];
};

/** Removes places of fields and adds others. The name of a field that has no place left is free again. */
export function swapWidgets(
  engine: Engine,
  pageId: PageId,
  { changedFields = [], hidden = [], namedFields = [], shown = [] }: Swap,
  stepId?: StepId,
): void {
  const pendingChanges = getPendingChanges(engine.document);
  const names = [
    ...changedFields
      .filter(({ newField }) => newField.widgets.length === 0)
      .map(({ field }) => ({ id: field.id, name: crypto.randomUUID() })),
    ...namedFields.map(({ id, name }) => ({
      id,
      name: name.slice(name.lastIndexOf('.') + 1),
    })),
  ].map((item) => ({
    ...item,
    previousName: readPartialName(engine, item.id),
  }));

  engine.document.journal.apply(
    {
      pages: [
        ...new Set([
          pageId,
          ...getFieldPages(changedFields.map(({ field }) => field)),
        ]),
      ],
      redo: () => {
        names.forEach(({ id, name }) => renameField(engine, id, name));
        setAnnotationsDeleted(engine, pageId, hidden, true);
        setAnnotationsDeleted(engine, pageId, shown, false);
        changedFields.forEach(({ field, newField }) =>
          writeField(engine, newField, field),
        );
        pendingChanges.fieldChangeCount++;
      },
      undo: () => {
        pendingChanges.fieldChangeCount--;
        changedFields.forEach(({ field, newField }) =>
          writeField(engine, field, newField),
        );
        setAnnotationsDeleted(engine, pageId, shown, true);
        setAnnotationsDeleted(engine, pageId, hidden, false);
        names
          .toReversed()
          .forEach(({ id, previousName }) =>
            renameField(engine, id, previousName),
          );
      },
    },
    stepId,
  );
}
