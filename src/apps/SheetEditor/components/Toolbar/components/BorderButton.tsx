import { faBorderAll } from '@fortawesome/free-solid-svg-icons/faBorderAll';
import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { Select } from '@/platform/components/Select/Select';

import { type BorderKind, setBorders } from '../../../store/cellActions';
import { type Border } from '../../../types/CellStyle';
import { hidePopover } from '../helpers/hidePopover';
import classes from '../Toolbar.module.css';
import { PopoverButton } from './PopoverButton';

const KINDS: readonly { kind: BorderKind; label: string }[] = [
  { kind: 'all', label: 'All borders' },
  { kind: 'outline', label: 'Outline' },
  { kind: 'none', label: 'No border' },
  { kind: 'top', label: 'Top border' },
  { kind: 'bottom', label: 'Bottom border' },
  { kind: 'left', label: 'Left border' },
  { kind: 'right', label: 'Right border' },
];

const LINES: Record<string, Pick<Border, 'kind' | 'width'>> = {
  /* oxlint-disable perfectionist/sort-objects -- From the thinnest one */
  Thin: { kind: 'solid', width: 1 },
  Medium: { kind: 'solid', width: 2 },
  Thick: { kind: 'solid', width: 3 },
  Dotted: { kind: 'dotted', width: 1 },
  Dashed: { kind: 'dashed', width: 1 },
  Double: { kind: 'double', width: 3 },
  /* oxlint-enable perfectionist/sort-objects */
};

export const BorderButton: FunctionComponent = () => {
  const [color, setColor] = useState('#000000');
  const [line, setLine] = useState('Thin');

  return (
    <PopoverButton icon={faBorderAll} label="Borders">
      <div className={classes.borders}>
        {KINDS.map(({ kind, label }) => (
          <button
            aria-label={label}
            className={classes.tool}
            key={kind}
            onClick={({ currentTarget }) => {
              hidePopover(currentTarget);
              setBorders(kind, { color, ...LINES[line] });
            }}
            title={label}
            type="button"
          >
            <span className={classes.borderIcon} data-kind={kind} />
          </button>
        ))}
      </div>
      <div className={classes.borderOptions}>
        <Select
          className={classes.borderLine}
          label="Border line"
          onChange={setLine}
          options={Object.keys(LINES).map((name) => ({
            label: name,
            value: name,
          }))}
          value={line}
        />
        <input
          aria-label="Border color"
          onChange={({ currentTarget }) => setColor(currentTarget.value)}
          type="color"
          value={color}
        />
      </div>
    </PopoverButton>
  );
};
