import { type ComponentChildren, type FunctionComponent } from 'preact';

import { Select } from '@/platform/components/Select/Select';

import {
  changeFields,
  duplicateFields,
  replaceFields,
} from '../../../../store/formActions';
import { deleteSelected } from '../../../../store/objectActions';
import { usePDFApp } from '../../../../store/PDFApp';
import { type StepId } from '../../../../types/Document';
import { type FormField } from '../../../../types/FormField';
import { toFrame } from '../../../../utils/frames';
import buttonClasses from '../../../button.module.css';
import classes from '../../Properties.module.css';
import { CheckboxField } from '../CheckboxField';
import { FrameProperties } from '../FrameProperties';
import { LinesField } from '../LinesField';
import { NumberField } from '../NumberField';
import { TextField } from '../TextField';
import { useGroups } from './hooks/useGroups';

export type FieldPropertiesProps = { fields: FormField[] };

const FONT_SIZE = 12;

/** Of the selected fields. */
export const FieldProperties: FunctionComponent<FieldPropertiesProps> = ({
  fields,
}) => {
  const app = usePDFApp();
  const groups = useGroups();
  const [field] = fields;
  const isAlone = fields.length === 1;
  const isEditable = fields.every(
    ({ type }) => type !== 'button' && type !== 'signature',
  );
  const areRadios = fields.every(({ type }) => type === 'radio');
  const areTexts = fields.every(({ type }) => type === 'text');

  function getDefaultField(): ComponentChildren {
    const { defaultValue } = field;

    if ('isChecked' in field) {
      return (
        <CheckboxField
          label="Checked by default"
          onChange={(isChecked) =>
            void changeFields(app, {
              defaultValue: isChecked ? field.option : '',
            })
          }
          value={defaultValue === field.option}
        />
      );
    }
    if ('options' in field) {
      return (
        <div className={`${classes.field} ${classes.column}`}>
          <span>Default value</span>
          <Select
            label="Default value"
            onChange={(value) =>
              void changeFields(app, { defaultValue: value })
            }
            options={[{ label: 'None', value: '' }, ...field.options]}
            value={defaultValue}
          />
        </div>
      );
    }
    const Field =
      'isMultiline' in field && field.isMultiline ? LinesField : TextField;

    return (
      'value' in field && (
        <Field
          label="Default value"
          onChange={async (value: string, stepId?: StepId) =>
            changeFields(app, { defaultValue: value }, stepId)
          }
          value={defaultValue}
        />
      )
    );
  }

  return (
    <>
      {(isAlone || areRadios) && (
        <TextField
          label={areRadios ? 'Group' : 'Name'}
          onChange={async (name) => replaceFields(app, { name })}
          suggestions={areRadios ? groups : []}
          value={field.name}
        />
      )}
      {isAlone && field.type === 'radio' && (
        <TextField
          label="Value"
          onChange={async (option) => replaceFields(app, { option })}
          value={field.option}
        />
      )}
      {isAlone && field.type === 'choice' && (
        <LinesField
          label="Choices, one per line"
          onChange={(text, stepId) =>
            void changeFields(app, { options: text.split('\n') }, stepId)
          }
          value={field.options.map(({ label }) => label).join('\n')}
        />
      )}
      {isAlone && getDefaultField()}
      <div className={classes.checkboxes}>
        <CheckboxField
          label="Required"
          onChange={(isRequired) => void changeFields(app, { isRequired })}
          value={fields.every(({ isRequired }) => isRequired)}
        />
        <CheckboxField
          label="Read only"
          onChange={(isReadOnly) => void changeFields(app, { isReadOnly })}
          value={fields.every(({ isReadOnly }) => isReadOnly)}
        />
        {areTexts && (
          <CheckboxField
            label="Several lines"
            onChange={(isMultiline) => void changeFields(app, { isMultiline })}
            value={fields.every(
              (item) => 'isMultiline' in item && item.isMultiline,
            )}
          />
        )}
        {isEditable && (
          <CheckboxField
            label="Border"
            onChange={(hasBorder) => void replaceFields(app, { hasBorder })}
            value={fields.every(({ hasBorder }) => hasBorder)}
          />
        )}
        {'fontSize' in field && areTexts && (
          <CheckboxField
            label="Automatic text size"
            onChange={(isAuto) =>
              void changeFields(app, { fontSize: isAuto ? 0 : FONT_SIZE })
            }
            value={field.fontSize === 0}
          />
        )}
      </div>
      {'fontSize' in field && field.fontSize > 0 && areTexts && (
        <NumberField
          className={classes.number}
          label="Text size"
          max={1000}
          min={1}
          onChange={(fontSize) => void changeFields(app, { fontSize })}
          value={field.fontSize}
        />
      )}
      <FrameProperties
        items={fields.map((item) => ({
          field: item,
          frame: toFrame(item.box),
          type: 'fields',
        }))}
      />
      <div className={classes.row}>
        {isEditable && (
          <button
            className={buttonClasses.button}
            onClick={() => void duplicateFields(app)}
            type="button"
          >
            Duplicate
          </button>
        )}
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
