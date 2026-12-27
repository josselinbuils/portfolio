import { type FunctionComponent } from 'preact';

import { Select } from '@/platform/components/Select/Select';

import { setNewField } from '../../../../store/formActions';
import { usePDFApp, usePDFState } from '../../../../store/PDFApp';
import { type NewField } from '../../../../types/FormField';
import { FIELD_KINDS } from '../../../../utils/fieldKinds';
import classes from '../../Properties.module.css';
import { useGroups } from './hooks/useGroups';

/** Of the next field to add. */
export const NewFieldProperties: FunctionComponent = () => {
  const app = usePDFApp();
  const { group = '', type } = usePDFState((state) => state.styles.field);
  const groups = useGroups();

  return (
    <>
      <Select
        className={classes.font}
        label="Kind of field"
        onChange={(value) =>
          setNewField(app, { type: value as NewField['type'] })
        }
        options={FIELD_KINDS}
        value={type}
      />
      {type === 'radio' && (
        <Select
          className={classes.font}
          label="Group: only one of its buttons can be chosen"
          onChange={(value) => setNewField(app, { group: value })}
          options={[
            { label: 'New group', value: '' },
            ...groups.map((name) => ({ label: name, value: name })),
          ]}
          value={groups.includes(group) ? group : ''}
        />
      )}
      <p>
        Click or draw on the page to add a field. Click a field to change it,
        drag it to move it.
      </p>
    </>
  );
};
