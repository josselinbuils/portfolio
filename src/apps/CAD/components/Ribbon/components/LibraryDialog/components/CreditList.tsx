import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { type PartCredit } from '../../../../../types/Feature';
import { formatCredits } from '../../../../../utils/partsLibrary/partCredit';
import modalClasses from '../../../../Modal/Modal.module.css';
import classes from '../LibraryDialog.module.css';

export type CreditListProps = { credits: PartCredit[] };

/** Where the parts of the project come from, to give with it. */
export const CreditList: FunctionComponent<CreditListProps> = ({ credits }) => {
  const [message, setMessage] = useState('');
  const text = formatCredits(credits);

  return (
    <details>
      <summary className={classes.summary}>
        Credits of the parts of this project ({credits.length})
      </summary>
      <pre className={classes.credits}>{text}</pre>
      <div className={modalClasses.actions}>
        <span className={classes.copied} role="status">
          {message}
        </span>
        <button
          onClick={() => {
            navigator.clipboard.writeText(text).then(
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
