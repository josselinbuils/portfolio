import { type FunctionComponent } from 'preact';

import classes from './CodeBar.module.css';

type CodeBarProps = { code: string; onDial: (code: string) => void };

/** Where a code is typed, as on the phone of a Minitel. */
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
        maxLength={21}
        name="code"
        onFocus={(event) => event.currentTarget.select()}
        pattern="\w+"
        required
        spellcheck={false}
        title="Name of a site or of a subreddit"
      />
    </label>
    <button type="submit">Go</button>
    {children}
  </form>
);
