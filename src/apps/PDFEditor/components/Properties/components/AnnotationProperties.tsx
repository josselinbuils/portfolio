import { type FunctionComponent } from 'preact';

import {
  changeAnnotations,
  deleteSelected,
} from '../../../store/objectActions';
import { usePDFApp } from '../../../store/PDFApp';
import { type Annotation } from '../../../types/Annotation';
import { toFrame } from '../../../utils/frames';
import buttonClasses from '../../button.module.css';
import { ColorField } from '../../ColorField/ColorField';
import { COLORS, MARK_COLORS } from '../colors';
import classes from '../Properties.module.css';
import { DrawingProperties } from './DrawingProperties';
import { FrameProperties } from './FrameProperties';
import { LinesField } from './LinesField';

export type AnnotationPropertiesProps = { annotations: Annotation[] };

const FILLED_TYPES = ['ellipse', 'rectangle'];
const LINE_TYPES = ['arrow', 'ellipse', 'ink', 'line', 'rectangle'];
const PALE_TYPES = ['highlight', 'note'];

/** Of the notes, marks, drawings and signatures. */
export const AnnotationProperties: FunctionComponent<
  AnnotationPropertiesProps
> = ({ annotations }) => {
  const app = usePDFApp();
  const [annotation] = annotations;
  const hasType = (types: string[]) =>
    annotations.every(({ type }) => types.includes(type));

  if (annotations.some(({ isLocked }) => isLocked)) {
    return (
      <p>{annotation.text || 'This annotation is locked by its author.'}</p>
    );
  }
  return (
    <>
      {!hasType(['other', 'signature']) && (
        <ColorField
          colors={hasType(PALE_TYPES) ? MARK_COLORS : COLORS}
          label="Color"
          onChange={(color) => void changeAnnotations(app, { color })}
          value={annotation.color}
        />
      )}
      {hasType(LINE_TYPES) && (
        <DrawingProperties
          fillColor={annotation.fillColor}
          isFillable={hasType(FILLED_TYPES)}
          lineWidth={annotation.lineWidth}
          onChange={(changes) => void changeAnnotations(app, changes)}
        />
      )}
      {annotations.length === 1 && annotation.type !== 'signature' && (
        <LinesField
          isFocused={annotation.type === 'note' && annotation.text === ''}
          key={annotation.id}
          label={annotation.author ? `Note by ${annotation.author}` : 'Note'}
          onChange={(text, stepId) =>
            void changeAnnotations(app, { text }, stepId)
          }
          value={annotation.text}
        />
      )}
      <FrameProperties
        items={annotations.map((item) => ({
          annotation: item,
          frame: toFrame(item.box),
          type: 'annotations',
        }))}
      />
      <div className={classes.row}>
        <button
          className={buttonClasses.button}
          onClick={() => void deleteSelected(app)}
          type="button"
        >
          Delete
        </button>
      </div>
    </>
  );
};
