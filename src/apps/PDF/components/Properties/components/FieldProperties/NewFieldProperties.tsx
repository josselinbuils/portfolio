import { type FunctionComponent } from 'preact';

import { Select } from '@/platform/components/Select/Select';

import { setNewField } from '../../../../store/formActions';
import { usePDFApp, usePDFState } from '../../../../store/PDFApp';
import classes from '../../Properties.module.css';
import { Section } from '../Section';
import { useGroups } from './hooks/useGroups';

/** Which choice buttons the next one belongs with. */
export const NewFieldProperties: FunctionComponent = () => {
  const app = usePDFApp();
  const { group = '' } = usePDFState((state) => state.styles.field);
  const groups = useGroups();

  return (
    <Section label="Group of the choice buttons">
      <Select
        className={classes.font}
        label="Only one button of a group can be chosen"
        onChange={(value) => setNewField(app, { group: value })}
        options={[
          { label: 'New group', value: '' },
          ...groups.map((name) => ({ label: name, value: name })),
        ]}
        value={groups.includes(group) ? group : ''}
      />
    </Section>
  );
};
