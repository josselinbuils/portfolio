import { type FunctionComponent } from 'preact';

import { type CellStyle } from '../../../types/CellStyle';
import panelClasses from '../../SidePanel/SidePanel.module.css';
import classes from '../RulesPanel.module.css';
import { StyleSample } from './StyleSample';

export type StyleFieldsProps = {
  onChange: (style: Partial<CellStyle>) => void;
  style: Partial<CellStyle>;
};

const STYLES: readonly (Partial<CellStyle> & { name: string })[] = [
  { color: '#8c2121', fill: '#f9d2d2', name: 'Red' },
  { color: '#8c6521', fill: '#f9f4d2', name: 'Yellow' },
  { color: '#218c57', fill: '#d2f9e6', name: 'Green' },
  { color: '#21538c', fill: '#d2e4f9', name: 'Blue' },
  { color: '#d31717', name: 'Red text' },
  { isBold: true, name: 'Bold' },
];

/** The ones ready to use, then their details. */
export const StyleFields: FunctionComponent<StyleFieldsProps> = ({
  onChange,
  style,
}) => (
  <div className={panelClasses.field}>
    <span>Style</span>
    <div className={classes.styles}>
      {STYLES.map(({ name, ...item }) => (
        <button
          aria-label={name}
          aria-pressed={JSON.stringify(item) === JSON.stringify(style)}
          key={name}
          onClick={() => onChange(item)}
          title={name}
          type="button"
        >
          <StyleSample
            rule={{ isUnique: false, style: item, type: 'duplicates' }}
          />
        </button>
      ))}
    </div>
    <div className={classes.details}>
      <label>
        Fill
        <input
          onInput={({ currentTarget }) =>
            onChange({ ...style, fill: currentTarget.value })
          }
          type="color"
          value={style.fill ?? '#ffffff'}
        />
      </label>
      <label>
        Text
        <input
          onInput={({ currentTarget }) =>
            onChange({ ...style, color: currentTarget.value })
          }
          type="color"
          value={style.color ?? '#000000'}
        />
      </label>
      {(['isBold', 'isItalic'] as const).map((name) => (
        <button
          aria-label={name === 'isBold' ? 'Bold' : 'Italic'}
          aria-pressed={style[name] ?? false}
          className={name === 'isBold' ? classes.bold : classes.italic}
          key={name}
          onClick={() =>
            onChange({ ...style, [name]: style[name] ? undefined : true })
          }
          type="button"
        >
          {name === 'isBold' ? 'B' : 'I'}
        </button>
      ))}
    </div>
  </div>
);
