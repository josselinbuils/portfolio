import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';

import { attempt } from '../../../store/messages';
import { applyRedactions } from '../../../store/objectActions';
import { usePDFApp, usePDFState } from '../../../store/PDFApp';
import { getRedactions } from '../../../utils/getRedactions';
import buttonClasses from '../../button.module.css';
import classes from '../Properties.module.css';

const QUIET_MS = 200;

export const RedactionProperties: FunctionComponent = () => {
  const app = usePDFApp();
  const pages = usePDFState((state) => state.pages);
  const allRedactions = usePDFState((state) => state.redactions);
  const redactions = useMemo(
    () => getRedactions({ pages, redactions: allRedactions }),
    [allRedactions, pages],
  );
  /** What would be left or removed whole. */
  const [warnings, setWarnings] = useState<string[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(
      () =>
        void attempt(app, async () =>
          setWarnings(
            redactions.length > 0
              ? await app
                  .withSignal(controller.signal)
                  .checkRedactions(redactions)
              : [],
          ),
        ),
      QUIET_MS,
    );

    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [app, redactions]);

  if (redactions.length === 0) {
    return <p>Select the text or draw over the areas to remove for good.</p>;
  }
  return (
    <>
      <p>
        {redactions.length === 1 ? '1 area' : `${redactions.length} areas`} to
        redact.
      </p>
      {warnings.map((warning) => (
        <p className={classes.error} key={warning}>
          {warning}
        </p>
      ))}
      <div className={classes.row}>
        <button
          className={cn(buttonClasses.button, buttonClasses.main)}
          onClick={() => void applyRedactions(app, redactions)}
          type="button"
        >
          Redact
        </button>
        <button
          className={buttonClasses.button}
          onClick={() => app.setState({ redactions: [] })}
          type="button"
        >
          Clear
        </button>
      </div>
    </>
  );
};
