import { type FunctionComponent } from 'preact';

import { WORDS_MAX_LENGTH } from '../../sites';
import classes from './CodeBar.module.css';

const HINT = 'Words, subreddit or site';

type CodeBarProps = { code: string; onDial: (code: string) => void };

/** Where a code is typed, as on the phone of a Minitel, or words to search. */
export const CodeBar: FunctionComponent<CodeBarProps> = ({
  children,
  code,
  onDial,
}) => (
  <form
    className={classes.codeBar}
    onSubmit={(event) => {
      event.preventDefault();
      onDial(new FormData(event.currentTarget).get('code') as string);
      event.currentTarget.reset();
    }}
  >
    <label>
      3615
      <input
        autoComplete="off"
        defaultValue={code}
        enterKeyHint="go"
        maxLength={WORDS_MAX_LENGTH}
        name="code"
        onFocus={(event) => event.currentTarget.select()}
        pattern=".*\S.*"
        placeholder={HINT}
        required
        spellcheck={false}
        title={HINT}
      />
    </label>
    <button type="submit">Go</button>
    {children}
  </form>
);
