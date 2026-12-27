import { type FunctionComponent } from 'preact';

import {
  changeAnnotations,
  deleteSelected,
} from '../../../store/objectActions';
import { usePDFApp } from '../../../store/PDFApp';
import { type Annotation } from '../../../types/Annotation';
import { toFrame } from '../../../utils/frames';
import buttonClasses from '../../button.module.css';
import classes from '../Properties.module.css';
import { FrameProperties } from './FrameProperties';
import { LinesField } from './LinesField';

export type AnnotationPropertiesProps = { annotations: Annotation[] };

/** Of the notes, marks, drawings and signatures. */
export const AnnotationProperties: FunctionComponent<
  AnnotationPropertiesProps
> = ({ annotations }) => {
  const app = usePDFApp();
  const [annotation] = annotations;

  if (annotations.some(({ isLocked }) => isLocked)) {
    return (
      <p>{annotation.text || 'This annotation is locked by its author.'}</p>
    );
  }
  return (
    <>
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
