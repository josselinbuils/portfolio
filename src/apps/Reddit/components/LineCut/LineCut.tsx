import { type FunctionComponent } from 'preact';

import classes from './LineCut.module.css';

/** Phone made of 48 × 30 blocks. */
const PHONE_PATH =
  'M17 1h14v1H17zM13 2h22v1H13zM10 3h28v1H10zM8 4h32v1H8zM7 5h14v1H7zM27 5h14v1H27zM3 6h11v1H3zM34 6h11v1H34zM1 7h11v1H1zM36 7h11v1H36zM1 8h11v1H1zM36 8h11v1H36zM1 9h11v1H1zM36 9h11v1H36zM1 10h11v1H1zM36 10h11v1H36zM1 11h11v1H1zM36 11h11v1H36zM2 12h9v1H2zM37 12h9v1H37zM13 13h22v1H13zM12 14h8v1H12zM28 14h8v1H28zM12 15h7v1H12zM29 15h7v1H29zM11 16h7v1H11zM21 16h6v1H21zM30 16h7v1H30zM11 17h6v1H11zM20 17h8v1H20zM31 17h6v1H31zM11 18h6v1H11zM20 18h3v1H20zM25 18h3v1H25zM31 18h6v1H31zM10 19h7v1H10zM19 19h4v1H19zM25 19h4v1H25zM31 19h7v1H31zM10 20h7v1H10zM20 20h3v1H20zM25 20h3v1H25zM31 20h7v1H31zM9 21h8v1H9zM20 21h8v1H20zM31 21h8v1H31zM9 22h9v1H9zM21 22h6v1H21zM30 22h9v1H30zM8 23h11v1H8zM29 23h11v1H29zM7 24h13v1H7zM28 24h13v1H28zM6 25h17v1H6zM25 25h17v1H25zM6 26h36v1H6zM6 27h36v1H6zM7 28h34v1H7z';

type LineCutProps = { onRetry: () => void; reason: string };

export const LineCut: FunctionComponent<LineCutProps> = ({
  onRetry,
  reason,
}) => (
  <div className={classes.lineCut}>
    <svg aria-hidden shapeRendering="crispEdges" viewBox="0 0 48 30">
      <path d={PHONE_PATH} />
    </svg>
    <h2>Line cut</h2>
    <p>{reason}</p>
    <button onClick={onRetry} type="button">
      Try again
    </button>
  </div>
);
