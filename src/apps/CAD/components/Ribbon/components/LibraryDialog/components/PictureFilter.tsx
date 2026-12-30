import { type FunctionComponent } from 'preact';

/** Levels from black to white, which spread the light grays that all look white. */
const LEVELS =
  '0 .12 .2 .26 .3 .32 .33 .34 .35 .36 .36 .37 .37 .38 .38 .39 .41 .52 .7 .92 1';
/** Close to the one of the bodies without a color. */
const TINT = '.9 0 0 0 0  0 .98 0 0 0  0 0 1.08 0 0  0 0 0 1 0';

/** Shows the shapes on the pictures of the catalogue, which are nearly white. */
export const PictureFilter: FunctionComponent = () => (
  <svg aria-hidden height="0" style={{ position: 'absolute' }} width="0">
    <filter colorInterpolationFilters="sRGB" id="cad-part-picture">
      <feComponentTransfer>
        <feFuncR tableValues={LEVELS} type="table" />
        <feFuncG tableValues={LEVELS} type="table" />
        <feFuncB tableValues={LEVELS} type="table" />
      </feComponentTransfer>
      <feColorMatrix values={TINT} />
    </filter>
  </svg>
);
