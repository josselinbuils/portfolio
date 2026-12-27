import { type FunctionComponent } from 'preact';

import { Select } from '@/platform/components/Select/Select';

import { designs } from '../designs';
import { type Theme } from '../utils/findTheme';

export type ThemePickerProps = Theme & {
  onChange: (themeId: string) => void;
};

export const ThemePicker: FunctionComponent<ThemePickerProps> = ({
  design,
  onChange,
  skin,
}) => {
  const { classes, id: designId, skins } = design;

  return (
    <div className={classes.picker}>
      <Select
        className={classes.design}
        label="Design"
        onChange={onChange}
        options={designs.map(({ id, name }) => ({ label: name, value: id }))}
        value={designId}
      />
      {skins.map(({ id, name, swatch }) => (
        <button
          aria-label={name}
          aria-pressed={id === skin.id}
          className={classes.swatch}
          key={id}
          onClick={() => onChange(`${designId}/${id}`)}
          style={{ '--swatch': swatch }}
          title={name}
          type="button"
        />
      ))}
    </div>
  );
};
