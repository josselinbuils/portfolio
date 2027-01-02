import { type FunctionComponent } from 'preact';

import { tokenizeJson } from '../../utils/tokenizeJson';
import classes from './JsonCode.module.css';

export const JsonCode: FunctionComponent<{ value: unknown }> = ({ value }) => (
  <pre className={classes.code}>
    {tokenizeJson(value).map(({ offset, text, type }) => (
      <span className={type && classes[type]} key={offset}>
        {text}
      </span>
    ))}
  </pre>
);
