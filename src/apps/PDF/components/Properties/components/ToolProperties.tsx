import { type FunctionComponent } from 'preact';

import { type PDFState, usePDFApp, usePDFState } from '../../../store/PDFApp';
import { changeTextStyle } from '../../../store/textStyleActions';
import { isMarkTool } from '../../../store/toolActions';
import { type LookTool } from '../../../utils/getLook';
import { ColorField } from '../../ColorField/ColorField';
import { COLORS, MARK_COLORS } from '../colors';
import { DrawingProperties } from './DrawingProperties';
import { Section } from './Section';
import { TextProperties } from './TextProperties';

export type ToolPropertiesProps = { tool: 'text' | LookTool };

/** What the next text, mark or drawing will look like. */
export const ToolProperties: FunctionComponent<ToolPropertiesProps> = ({
  tool,
}) => {
  const app = usePDFApp();
  const { drawing, marks, note, text } = usePDFState((state) => state.styles);

  function change(styles: Partial<PDFState['styles']>): void {
    app.setState((state) => ({ styles: { ...state.styles, ...styles } }));
  }

  if (tool === 'text') {
    return (
      <TextProperties
        hasOriginalFont={false}
        onChange={(style) => void changeTextStyle(app, style)}
        style={text}
      />
    );
  }
  if (tool === 'note' || isMarkTool(tool)) {
    return (
      <Section label="Color">
        <ColorField
          colors={
            tool === 'note' || tool === 'highlight' ? MARK_COLORS : COLORS
          }
          label="Color"
          onChange={(color) =>
            change(
              tool === 'note'
                ? { note: color }
                : { marks: { ...marks, [tool]: color } },
            )
          }
          value={tool === 'note' ? note : marks[tool]}
        />
      </Section>
    );
  }
  return (
    <DrawingProperties
      isFillable={tool === 'ellipse' || tool === 'rectangle'}
      look={drawing}
      onChange={(changes) => change({ drawing: { ...drawing, ...changes } })}
    />
  );
};
