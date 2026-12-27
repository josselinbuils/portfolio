import cn from 'classnames';
import { type ComponentChildren, type FunctionComponent } from 'preact';

import { type PDFState, usePDFApp, usePDFState } from '../../store/PDFApp';
import { changeTextStyle } from '../../store/textStyleActions';
import { setWrapping } from '../../store/typingActions';
import { getRedactions } from '../../utils/getRedactions';
import { getSelectedItems } from '../../utils/selection';
import { AnnotationProperties } from './components/AnnotationProperties';
import { FieldProperties } from './components/FieldProperties/FieldProperties';
import { ObjectProperties } from './components/ObjectProperties';
import { RedactionProperties } from './components/RedactionProperties';
import { TextProperties } from './components/TextProperties';
import { ToolProperties } from './components/ToolProperties';
import classes from './Properties.module.css';

/** Of what is selected or typed, otherwise of the tool. */
export const Properties: FunctionComponent = () => {
  const app = usePDFApp();
  const content = usePDFState(getSelectedContent);
  const hasFields = usePDFState(
    ({ contents, currentIndex, pages }) =>
      (contents[pages[currentIndex]?.id]?.fields.length ?? 0) > 0,
  );
  const hasRedactions = usePDFState((state) => getRedactions(state).length > 0);
  const selection = usePDFState((state) => state.selection);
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
    if (typing) {
      return (
        <TextProperties
          hasOriginalFont={!typing.edit.canBreak}
          isWrapped={typing.edit.isWrapped}
          onChange={(style) => void changeTextStyle(app, style)}
          onWrap={(isWrapped) => void setWrapping(app, isWrapped)}
          style={typing.edit.style}
        />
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
    if (tool === 'redact' || hasRedactions) {
      return <RedactionProperties />;
    }
    return tool === 'select' ? (
      <>
        <p>
          Click a text or a picture to change it. Double-click a text to type in
          it.
        </p>
        {hasFields && (
          <p>Use the Form field tool to move or change the form fields.</p>
        )}
      </>
    ) : (
      <ToolProperties tool={tool} />
    );
  }

  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <aside
      aria-label="Properties"
      className={cn(classes.properties, {
        [classes.empty]:
          tool === 'select' && !selection && !typing && !hasRedactions,
      })}
      // The text being edited keeps the focus
      onMouseDown={(event) => {
        if (
          fields.length === 0 &&
          (event.target as Element).closest('button, [data-keeps-focus]')
        ) {
          event.preventDefault();
        }
      }}
    >
      {getContent()}
    </aside>
  );
};

function getSelectedContent({ contents, selection }: PDFState) {
  return selection && contents[selection.pageId];
}
