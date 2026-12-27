import { type FunctionComponent } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';

import { createStepId } from '../../../store/createStepId';
import {
  changeAnnotations,
  deleteSelected,
} from '../../../store/objectActions';
import { usePDFApp } from '../../../store/PDFApp';
import { type Annotation } from '../../../types/Annotation';
import { type StepId } from '../../../types/Document';
import { toFrame } from '../../../utils/frames';
import buttonClasses from '../../button.module.css';
import { ColorField } from '../../ColorField/ColorField';
import fieldClasses from '../../field.module.css';
import { COLORS, MARK_COLORS } from '../colors';
import classes from '../Properties.module.css';
import { DrawingProperties } from './DrawingProperties';
import { FrameProperties } from './FrameProperties';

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
        <NoteField annotation={annotation} key={annotation.id} />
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

const NoteField: FunctionComponent<{ annotation: Annotation }> = ({
  annotation: { author, text, type },
}) => {
  const app = usePDFApp();
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const isNew = type === 'note' && text === '';
  const stepIdRef = useRef<StepId>(undefined);
  /** What is typed, until the page has it. */
  const [draft, setDraft] = useState<string>();

  useEffect(() => {
    if (isNew) {
      fieldRef.current?.focus();
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- Only when it appears
  }, []);

  return (
    <label className={`${classes.field} ${classes.column}`}>
      <span>{author ? `Note by ${author}` : 'Note'}</span>
      <textarea
        className={fieldClasses.field}
        onBlur={() => {
          setDraft(undefined);
          stepIdRef.current = undefined;
        }}
        onInput={({ currentTarget }) => {
          setDraft(currentTarget.value);
          void changeAnnotations(
            app,
            { text: currentTarget.value },
            (stepIdRef.current ??= createStepId()),
          );
        }}
        ref={fieldRef}
        value={draft ?? text}
      />
    </label>
  );
};
