import { type WidgetId } from '../../../types/FormField';
import { type PageId } from '../../../types/Page';
import { type Engine } from '../../core/Engine';
import { findWidget } from './findWidget';
import { getFieldWithout } from './getFieldWithout';
import { swapWidgets } from './swapWidgets';

/** Removes places of fields: a field goes with the last one. */
export function deleteFields(
  engine: Engine,
  pageId: PageId,
  ids: WidgetId[],
): void {
  const widgets = ids.map((id) => findWidget(engine, pageId, id, () => {}));
  const hidden = widgets.map(({ widget }) => widget.number);

  swapWidgets(engine, pageId, {
    changedFields: [...new Set(widgets.map(({ field }) => field))].map(
      (field) => ({ field, newField: getFieldWithout(field, hidden) }),
    ),
    hidden,
  });
}
