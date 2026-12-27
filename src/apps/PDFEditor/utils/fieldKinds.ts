import { type NewField } from '../types/FormField';

/** What can be added to a form. */
export const FIELD_KINDS: { label: string; value: NewField['type'] }[] = [
  { label: 'Text field', value: 'text' },
  { label: 'Box to tick', value: 'checkbox' },
  { label: 'Choice button', value: 'radio' },
  { label: 'Dropdown list', value: 'choice' },
];
