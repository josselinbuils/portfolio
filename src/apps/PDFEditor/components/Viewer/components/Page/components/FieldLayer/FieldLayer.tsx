import { type FunctionComponent } from 'preact';
import { type CSSProperties } from 'preact/compat';
import { useRef, useState } from 'preact/hooks';

import { createStepId } from '../../../../../../store/createStepId';
import {
  finishFieldTyping,
  setFieldValue,
  typeInField,
} from '../../../../../../store/fieldActions';
import { usePDFApp } from '../../../../../../store/PDFApp';
import { type StepId } from '../../../../../../types/Document';
import { type FormField } from '../../../../../../types/FormField';
import { getFrameStyle } from '../../helpers/getFrameStyle';
import classes from './FieldLayer.module.css';
import { getFieldStyle } from './getFieldStyle';

export type FieldLayerProps = { fields: FormField[] };

/** Real fields, that are transparent until they have the focus: the page shows the values. */
export const FieldLayer: FunctionComponent<FieldLayerProps> = ({ fields }) => (
  <div className={classes.fieldLayer}>
    {fields.map((field, index) => (
      // oxlint-disable-next-line react/no-array-index-key -- The same field can have several places
      <Field field={field} key={`${field.id} ${index}`} />
    ))}
  </div>
);

const Field: FunctionComponent<{ field: FormField }> = ({ field }) => {
  const app = usePDFApp();
  const stepIdRef = useRef<StepId>(undefined);
  /** What is typed, until the page has it. */
  const [draft, setDraft] = useState<string>();
  const { box, id, isReadOnly, isRequired, label, widgetId } = field;

  const getStepId = () => (stepIdRef.current ??= createStepId());
  const setValue = async (value: string | string[]) =>
    setFieldValue(app, id, value, getStepId());

  const fieldProps = {
    'aria-label': label,
    className: classes.field,
    'data-widget': widgetId,
    disabled: isReadOnly,
    onBlur: async ({ currentTarget }: { currentTarget: EventTarget }) => {
      stepIdRef.current = undefined;
      await finishFieldTyping(app);

      // It may have the focus again
      if (document.activeElement !== currentTarget) {
        setDraft(undefined);
      }
    },
    onFocus: () => {
      if (app.getState().selection?.type === 'fields') {
        app.setState({ move: undefined, selection: undefined });
      }
    },
    onKeyDown: (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        app.viewer.current?.focus();
      }
    },
    required: isRequired,
    title: label,
  };
  const getTextProps = (value: string, style: CSSProperties) => ({
    ...fieldProps,
    onInput: ({ currentTarget }: { currentTarget: { value: string } }) => {
      setDraft(currentTarget.value);
      void typeInField(app, id, currentTarget.value, getStepId());
    },
    style,
    value: draft ?? value,
  });

  if ('isChecked' in field) {
    return (
      <input
        {...fieldProps}
        aria-label={
          field.type === 'radio' ? `${label}: ${field.option}` : label
        }
        checked={field.isChecked}
        name={`${app.htmlId}-${id}`}
        onChange={({ currentTarget }) =>
          void setValue(currentTarget.checked ? field.option : '')
        }
        style={getFrameStyle(box)}
        type={field.type}
      />
    );
  }
  if ('value' in field) {
    const { fontSize, isMultiline, isPassword, maxLength, value } = field;
    const props = getTextProps(
      value,
      getFieldStyle(box, fontSize, isMultiline),
    );

    return isMultiline ? (
      <textarea {...props} maxLength={maxLength} />
    ) : (
      <input
        {...props}
        autoComplete="off"
        maxLength={maxLength}
        {...(isPassword ? { type: 'password' } : { type: 'text' })}
      />
    );
  }
  if ('options' in field) {
    const { isEditable, isMultiple, options, values } = field;

    if (isEditable) {
      const listId = `${app.htmlId}-${id}`;

      return (
        <>
          <input
            {...getTextProps(values.at(0) ?? '', getFieldStyle(box, 0))}
            list={listId}
            type="text"
          />
          <datalist id={listId}>
            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </datalist>
        </>
      );
    }
    return (
      <select
        {...fieldProps}
        multiple={isMultiple}
        onChange={({ currentTarget }) =>
          void setValue(
            [...currentTarget.selectedOptions].map(({ value }) => value),
          )
        }
        style={getFieldStyle(box, 0)}
      >
        {!isMultiple && values.length === 0 && <option value="" />}
        {options.map((option) => (
          <option
            key={option.value}
            selected={values.includes(option.value)}
            value={option.value}
          >
            {option.label}
          </option>
        ))}
      </select>
    );
  }
  return field.type === 'signature' ? (
    <button
      className={classes.field}
      data-widget={widgetId}
      disabled={isReadOnly}
      onClick={() => app.setState({ isSigning: true })}
      style={getFrameStyle(box)}
      title={`${label}: sign`}
      type="button"
    />
  ) : null;
};
