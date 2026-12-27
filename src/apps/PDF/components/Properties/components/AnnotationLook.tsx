import { type FunctionComponent } from 'preact';

import { changeAnnotations } from '../../../store/objectActions';
import { usePDFApp } from '../../../store/PDFApp';
import { type Annotation } from '../../../types/Annotation';
import { ColorField } from '../../ColorField/ColorField';
import { COLORS, MARK_COLORS } from '../colors';
import { DrawingProperties } from './DrawingProperties';
import { OpacityField } from './OpacityField';
import { Section } from './Section';

export type AnnotationLookProps = { annotations: Annotation[] };

const FILLED_TYPES = ['ellipse', 'rectangle'];
const LINE_TYPES = ['arrow', 'ellipse', 'ink', 'line', 'rectangle'];
const PALE_TYPES = ['highlight', 'note'];

/** Of notes, marks and drawings. */
export const AnnotationLook: FunctionComponent<AnnotationLookProps> = ({
  annotations,
}) => {
  const app = usePDFApp();
  const [annotation] = annotations;
  const { color, opacity } = annotation;
  const hasType = (types: string[]) =>
    annotations.every(({ type }) => types.includes(type));

  return hasType(LINE_TYPES) ? (
    <DrawingProperties
      isFillable={hasType(FILLED_TYPES)}
      look={annotation}
      onChange={(changes, stepId) =>
        void changeAnnotations(app, changes, stepId)
      }
    />
  ) : (
    <>
      <Section label="Color">
        <ColorField
          colors={hasType(PALE_TYPES) ? MARK_COLORS : COLORS}
          label="Color"
          onChange={(newColor) =>
            void changeAnnotations(app, { color: newColor })
          }
          value={color}
        />
      </Section>
      <OpacityField
        onChange={(newOpacity, stepId) =>
          void changeAnnotations(app, { opacity: newOpacity }, stepId)
        }
        value={opacity}
      />
    </>
  );
};
