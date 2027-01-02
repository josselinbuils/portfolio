import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import modalClasses from '@/platform/components/Modal/Modal.module.css';

import { type PartCredit } from '../../../../../types/Feature';
import {
  describeCredit,
  formatCredits,
  getCreditUrls,
} from '../../../../../utils/partsLibrary/partCredit';
import classes from '../LibraryDialog.module.css';

export type CreditListProps = { credits: PartCredit[] };

/** Where the parts of the project come from, to give with it. */
export const CreditList: FunctionComponent<CreditListProps> = ({ credits }) => {
  const [message, setMessage] = useState('');

  return (
    <details>
      <summary className={classes.summary}>
        Credits of the parts of this project ({credits.length})
      </summary>
      <ul className={classes.credits}>
        {credits.map((credit) => (
          <li key={formatCredits([credit])}>
            {describeCredit(credit)}
            {getCreditUrls(credit).map((url) => (
              <span key={url}>
                {', '}
                <a href={url} rel="noopener noreferrer" target="_blank">
                  {url}
                </a>
              </span>
            ))}
          </li>
        ))}
      </ul>
      <div className={modalClasses.actions}>
        <span className={classes.copied} role="status">
          {message}
        </span>
        <button
          onClick={() => {
            navigator.clipboard.writeText(formatCredits(credits)).then(
              () => setMessage('Copied'),
              () => setMessage('Your browser refused the copy.'),
            );
          }}
          type="button"
        >
          Copy
        </button>
      </div>
    </details>
  );
};
