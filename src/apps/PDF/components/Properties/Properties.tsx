import { type ComponentChildren, type FunctionComponent } from 'preact';

import { type PDFState, usePDFApp, usePDFState } from '../../store/PDFApp';
import { changeTextStyle } from '../../store/textStyleActions';
import { setWrapping } from '../../store/typingActions';
import { getLookTool, getStyledAnnotations } from '../../utils/getLook';
import { getRedactions } from '../../utils/getRedactions';
import { getSelectedItems } from '../../utils/selection';
import { AnnotationLook } from './components/AnnotationLook';
import { AnnotationProperties } from './components/AnnotationProperties';
import { FieldProperties } from './components/FieldProperties/FieldProperties';
import { NewFieldProperties } from './components/FieldProperties/NewFieldProperties';
import { ObjectProperties } from './components/ObjectProperties';
import { RedactionProperties } from './components/RedactionProperties';
import { SelectedTextProperties } from './components/SelectedTextProperties';
import { TextProperties } from './components/TextProperties';
import { ToolProperties } from './components/ToolProperties';
import classes from './Properties.module.css';

export type PropertiesProps = {
  /** `look` is for the drawings and the marks, and `more` for all that is not a style. */
  part: 'look' | 'more' | 'text';
};

/** Of what is selected or typed, otherwise of the next things that are added. */
export const Properties: FunctionComponent<PropertiesProps> = ({ part }) => {
  const app = usePDFApp();
  const content = usePDFState(getSelectedContent);
  const hasRedactions = usePDFState((state) => getRedactions(state).length > 0);
  const selection = usePDFState((state) => state.selection);
  const lookTool = usePDFState(getLookTool);
  const styledAnnotations = getStyledAnnotations({ content, selection });
  const textLook = usePDFState((state) => state.textLook);
  const tool = usePDFState((state) => state.tool);
  const typing = usePDFState((state) => state.typing);
  const items = getSelectedItems(content, selection);
  const annotations = items.flatMap((item) =>
    item.type === 'annotations' ? [item.annotation] : [],
  );
  const fields = items.flatMap((item) =>
    item.type === 'fields' ? [item.field] : [],
  );

  function getContent(): ComponentChildren {
    if (part === 'look') {
      return styledAnnotations.length > 0 ? (
        <AnnotationLook annotations={styledAnnotations} />
      ) : (
        <ToolProperties tool={lookTool} />
      );
    }
    if (typing) {
      return (
        <TextProperties
          fontName={typing.edit.fontName}
          hasOriginalFont={!typing.edit.canBreak}
          isWrapped={typing.edit.isWrapped}
          onChange={(style) => void changeTextStyle(app, style)}
          onWrap={(isWrapped) => void setWrapping(app, isWrapped)}
          style={typing.edit.style}
        />
      );
    }
    if (part === 'text') {
      return textLook ? (
        <SelectedTextProperties textLook={textLook} />
      ) : (
        <ToolProperties tool="text" />
      );
    }
    if (annotations.length > 0) {
      return <AnnotationProperties annotations={annotations} />;
    }
    if (fields.length > 0) {
      return (
        <FieldProperties
          fields={fields}
          key={fields.map(({ widgetId }) => widgetId).join()}
        />
      );
    }
    if (items.length > 0) {
      return <ObjectProperties items={items} />;
    }
    if (selection) {
      return null;
    }
    if (hasRedactions) {
      return <RedactionProperties />;
    }
    return tool === 'field' ? <NewFieldProperties /> : null;
  }

  const shownContent = getContent();

  return shownContent ? (
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- Its buttons are
    <div
      className={classes.properties}
      // The text being edited keeps the focus, but not the fields of the popover
      onMouseDown={(event) => {
        event.stopPropagation();

        if (
          fields.length === 0 &&
          (event.target as Element).closest('button, [data-keeps-focus]')
        ) {
          event.preventDefault();
        }
      }}
    >
      {shownContent}
    </div>
  ) : null;
};

function getSelectedContent({ contents, selection }: PDFState) {
  return selection && contents[selection.pageId];
}
