import { type FunctionComponent } from 'preact';

import { type PDFState, usePDFState } from '../../../store/PDFApp';
import { getRedactions } from '../../../utils/getRedactions';
import { getSelectedItems } from '../../../utils/selection';
import { Properties } from '../../Properties/Properties';
import { PopoverButton } from './PopoverButton';
import classes from './PropertiesButton.module.css';

/** For all that is not a style, when there is some. */
export const PropertiesButton: FunctionComponent = () => {
  const label = usePDFState(getLabel);
  const redactionCount = usePDFState((state) =>
    state.selection ? 0 : getRedactions(state).length,
  );

  return label ? (
    <PopoverButton
      className={redactionCount > 0 ? classes.redact : undefined}
      content={<Properties part="more" />}
      icon={redactionCount > 0 ? undefined : 'settings'}
      label={label}
      name="more"
    >
      {redactionCount > 0 && `Redact ${redactionCount}…`}
    </PopoverButton>
  ) : null;
};

function getLabel(state: PDFState): string | undefined {
  const { contents, selection, styles, tool, typing } = state;

  if (typing) {
    return undefined;
  }
  if (selection?.type === 'fields') {
    return 'Settings of the field';
  }
  if (selection) {
    const items = getSelectedItems(contents[selection.pageId], selection);
    const [item] = items;

    return items.length === 1 &&
      item.type === 'annotations' &&
      item.annotation.type === 'note'
      ? 'Text of the note'
      : 'Position and more';
  }
  if (getRedactions(state).length > 0) {
    return 'Areas to redact';
  }
  return tool === 'field' && styles.field.type === 'radio'
    ? 'Group of the choice buttons'
    : undefined;
}
