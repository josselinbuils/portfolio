import { type FunctionComponent } from 'preact';

import { makeKeysHumanReadable, normaliseKeys } from '@/platform/utils/keys';

import classes from './Shortcut.module.css';

export type ShortcutProps = {
  keys: string[];
};

export const Shortcut: FunctionComponent<ShortcutProps> = ({ keys }) => (
  <>
    {keys.flatMap((key, index) => [
      ...(index > 0
        ? [
            <span className={classes.plus} key={`plus-${key}`}>
              +
            </span>,
          ]
        : []),
      <kbd className={classes.key} key={key}>
        {makeKeysHumanReadable(normaliseKeys(key))}
      </kbd>,
    ])}
  </>
);
