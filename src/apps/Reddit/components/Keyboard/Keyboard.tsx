import cn from 'classnames';
import { type ComponentChildren, type FunctionComponent } from 'preact';

import { type FunctionKey, type TerminalAction } from '../../types/Terminal';
import classes from './Keyboard.module.css';

const DIGITS = '123456789';
const LETTERS = 'AZERTYUIOPQSDFGHJKLMWXCVBN_';

const LABELS: Record<FunctionKey, string> = {
  annulation: 'Annulation',
  connexion: 'Connexion Fin',
  correction: 'Correction',
  envoi: 'Envoi',
  guide: 'Guide',
  loupe: 'Loupe',
  repetition: 'Répétition',
  retour: 'Retour ↖',
  sommaire: 'Sommaire',
  suite: 'Suite ↘',
};

/** What the keys do, for those who do not read French. */
const TITLES: Record<FunctionKey, string> = {
  annulation: 'Clear the line',
  connexion: 'Hang up',
  correction: 'Delete the last character',
  envoi: 'Send, or open',
  guide: 'Help',
  loupe: 'Show the real photo',
  repetition: 'Dial again',
  retour: 'Previous',
  sommaire: 'Up to the list, then to the kiosk',
  suite: 'Next',
};

const FOLDED_KEYS: FunctionKey[] = [
  'sommaire',
  'guide',
  'repetition',
  'annulation',
  'loupe',
  'retour',
  'suite',
  'envoi',
];

const NARROW_KEYS: FunctionKey[] = [
  'sommaire',
  'guide',
  'loupe',
  'repetition',
  'retour',
  'suite',
  'envoi',
];

const WIDE_KEYS: FunctionKey[] = [
  'connexion',
  'repetition',
  'guide',
  'sommaire',
  'loupe',
  'annulation',
  'retour',
  'suite',
  'envoi',
];

type KeyboardProps = {
  isFolded: boolean;
  isNarrow: boolean;
  isTypingCode: boolean;
  onAction: (action: TerminalAction) => void;
  onFold: (isFolded: boolean) => void;
};

export const Keyboard: FunctionComponent<KeyboardProps> = ({
  isFolded,
  isNarrow,
  isTypingCode,
  onAction,
  onFold,
}) => {
  function renderCharacter(character: string) {
    return (
      <button
        className={classes.key}
        key={character}
        onClick={() => onAction({ character, type: 'type' })}
        type="button"
      >
        {character}
      </button>
    );
  }

  function renderFunction(
    key: FunctionKey,
    label: ComponentChildren = LABELS[key],
  ) {
    return (
      <button
        aria-label={`${LABELS[key]}: ${TITLES[key]}`}
        className={cn(classes.key, classes.function, classes[key])}
        key={key}
        onClick={() => onAction({ type: key })}
        title={TITLES[key]}
        type="button"
      >
        {label}
      </button>
    );
  }

  const digits = (
    <div className={classes.digits}>
      {Array.from(DIGITS, renderCharacter)}
      {isNarrow ? renderFunction('annulation', '✕') : <span />}
      {renderCharacter('0')}
      {isNarrow && renderFunction('correction', '←')}
    </div>
  );
  const letters = (
    <div className={classes.letters}>
      {isNarrow && Array.from(`${DIGITS}0`, renderCharacter)}
      {Array.from(LETTERS, renderCharacter)}
      {renderFunction('correction')}
    </div>
  );

  return (
    // The keys do not take the focus, so that typing goes on
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions
    <div
      className={cn(classes.keyboard, {
        [classes.folded]: isFolded && !isNarrow,
        [classes.narrow]: isNarrow,
        [classes.typingCode]: isTypingCode,
      })}
      onMouseDown={(event) => event.preventDefault()}
    >
      {isNarrow ? (
        <>
          {isTypingCode ? letters : digits}
          <div className={classes.functions}>
            {NARROW_KEYS.map((key) => renderFunction(key))}
          </div>
        </>
      ) : (
        <>
          {!isFolded && letters}
          <div className={classes.functions}>
            {(isFolded ? FOLDED_KEYS : WIDE_KEYS).map((key) =>
              renderFunction(key),
            )}
          </div>
          {!isFolded && digits}
          <button
            className={classes.latch}
            onClick={() => onFold(!isFolded)}
            type="button"
          >
            {isFolded ? 'Open the keyboard' : 'Fold the keyboard'}
          </button>
        </>
      )}
    </div>
  );
};
