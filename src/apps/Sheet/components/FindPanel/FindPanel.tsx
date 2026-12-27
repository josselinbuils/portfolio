import { faChevronDown } from '@fortawesome/free-solid-svg-icons/faChevronDown';
import { faChevronUp } from '@fortawesome/free-solid-svg-icons/faChevronUp';
import { faXmark } from '@fortawesome/free-solid-svg-icons/faXmark';
import { type FunctionComponent } from 'preact';
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import { getActiveSheet, getSelection } from '../../store/documentActions';
import { commitEditing, replaceTexts } from '../../store/editingActions';
import { select } from '../../store/selectionActions';
import { useSheetStore } from '../../store/useSheetStore';
import { isSamePosition } from '../../store/utils/ranges';
import classes from './FindPanel.module.css';
import { findCells } from './helpers/findCells';

export type FindPanelProps = {
  onClose: () => void;
};

const QUIET_MS = 150;

export const FindPanel: FunctionComponent<FindPanelProps> = ({ onClose }) => {
  const active = useSheetStore((state) => getSelection(state).active);
  const sheet = useSheetStore(getActiveSheet);
  const workbook = useSheetStore(({ history }) => history.present.workbook);
  const inputRef = useRef<HTMLInputElement>(null);
  const [replacement, setReplacement] = useState('');
  const [text, setText] = useState('');
  /** The ones to look for, once they no longer change. */
  const [words, setWords] = useState('');
  const positions = useMemo(
    () => findCells(workbook, sheet, words),
    [sheet, words, workbook],
  );
  const index = positions.findIndex((position) =>
    isSamePosition(position, active),
  );

  useLayoutEffect(() => inputRef.current?.focus(), []);

  useEffect(() => {
    const timeout = setTimeout(() => setWords(text), QUIET_MS);

    return () => clearTimeout(timeout);
  }, [text]);

  function go(step: -1 | 1) {
    const isBefore = ({ column, row }: typeof active) =>
      row < active.row || (row === active.row && column < active.column);
    const next =
      index >= 0
        ? positions.at((index + step) % positions.length)
        : step > 0
          ? (positions.find((position) => !isBefore(position)) ??
            positions.at(0))
          : (positions.findLast(isBefore) ?? positions.at(-1));

    if (next && commitEditing()) {
      select(next);
    }
  }

  function replace(isAll: boolean) {
    if (index < 0 && !isAll) {
      go(1);
    } else if (commitEditing()) {
      replaceTexts(isAll ? positions : [active], words, replacement);

      if (!isAll) {
        go(1);
      }
    }
  }

  return (
    <search className={classes.findPanel}>
      <input
        aria-label="Find"
        autoComplete="off"
        onInput={({ currentTarget }) => setText(currentTarget.value)}
        onKeyDown={({ key, shiftKey }) => {
          if (key === 'Enter') {
            go(shiftKey ? -1 : 1);
          } else if (key === 'Escape') {
            onClose();
          }
        }}
        placeholder="Find"
        ref={inputRef}
        spellcheck={false}
        value={text}
      />
      <output className={classes.count}>
        {words !== '' && `${index + 1} / ${positions.length}`}
      </output>
      <button
        aria-label="Previous"
        disabled={positions.length === 0}
        onClick={() => go(-1)}
        title="Previous (Shift+Enter)"
        type="button"
      >
        <FontAwesomeIcon icon={faChevronUp} />
      </button>
      <button
        aria-label="Next"
        disabled={positions.length === 0}
        onClick={() => go(1)}
        title="Next (Enter)"
        type="button"
      >
        <FontAwesomeIcon icon={faChevronDown} />
      </button>
      <button aria-label="Close" onClick={onClose} title="Close" type="button">
        <FontAwesomeIcon icon={faXmark} />
      </button>
      <input
        aria-label="Replace with"
        autoComplete="off"
        onInput={({ currentTarget }) => setReplacement(currentTarget.value)}
        onKeyDown={({ key }) => {
          if (key === 'Enter') {
            replace(false);
          } else if (key === 'Escape') {
            onClose();
          }
        }}
        placeholder="Replace with"
        spellcheck={false}
        value={replacement}
      />
      <div className={classes.replaceButtons}>
        <button
          disabled={positions.length === 0}
          onClick={() => replace(false)}
          type="button"
        >
          Replace
        </button>
        <button
          disabled={positions.length === 0}
          onClick={() => replace(true)}
          type="button"
        >
          All
        </button>
      </div>
    </search>
  );
};
