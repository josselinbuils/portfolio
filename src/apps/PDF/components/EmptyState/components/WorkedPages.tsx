import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import classes from './WorkedPages.module.css';

export type WorkedPagesProps = {
  /** Leaves room for a page between them. */
  isSpread: boolean;
};

/** Shows what the app does: highlights, notes, redactions, forms and signatures. */
export const WorkedPages: FunctionComponent<WorkedPagesProps> = ({
  isSpread,
}) => (
  <div
    aria-hidden
    className={cn(classes.workedPages, { [classes.spread]: isSpread })}
  >
    <div className={classes.room} />
    <div className={classes.page}>
      <h4>How cats land on their feet</h4>
      <p>
        Drop a cat upside down and it turns the right way up in a third of a
        second, with nothing to push against.
      </p>
      <p>
        <mark>
          The front half turns first, with the legs tucked in, while the back
          half stays wide and still.
        </mark>
      </p>
      <p>
        Then the roles change. The front legs stretch out, the back legs fold,
        and the rest of the body follows.
      </p>
      <p>The tail helps a little, but cats without one manage just as well.</p>
      <p>
        The spine does most of the work: it bends far more than ours, and the
        shoulders are free to follow.
      </p>
      <div className={classes.note}>Ask the vet about the tail</div>
    </div>
    <div className={classes.page}>
      <h4>Report on the missing tuna</h4>
      <p>
        On Tuesday night, <s>the grey one</s> was seen near the kitchen at{' '}
        <s>03:12</s>.
      </p>
      <p>
        The can had been left on <s>the second shelf</s> by <s>a tired human</s>
        , who denies it.
      </p>
      <p>
        Two witnesses, <s>Biscuit</s> and <s>Pixel</s>, were asleep. They both
        looked very awake.
      </p>
      <p>
        The trail of oil leads to <s>the good sofa</s>, then stops.
      </p>
      <p>
        We found <s>one whisker, white</s> and nothing else.
      </p>
      <p>
        We advise to buy <s>four more cans</s> and to say nothing to{' '}
        <s>the dog</s>.
      </p>
    </div>
    <div className={classes.page}>
      <h4>Adoption form</h4>
      <small>Name of the cat</small>
      <div className={classes.field}>Biscuit</div>
      <small>Name of the human</small>
      <div className={classes.field}>To be trained</div>
      <small>Favourite place</small>
      <div className={classes.field}>The keyboard</div>
      <p className={classes.checked}>Has been fed today</p>
      <p className={classes.checked}>Says it has not been fed</p>
      <p className={classes.unchecked}>Agrees with the dog</p>
      <small>Signature</small>
      <Signature path="M4 20c6-14 12-14 10-2s6 6 9 0 5-8 7-2 5 4 8 0 6-4 9 1 8 2 14-2" />
    </div>
    <div className={classes.page}>
      <h4>Agreement for the sofa</h4>
      <p>Between the cat, called the owner, and the human, called the guest.</p>
      <p>
        1. The guest may sit on the left side, when the owner does not need it.
      </p>
      <p>2. The owner needs it from morning to night.</p>
      <p>
        3. Cushions belong to whoever sleeps on them. The blanket is not open to
        discussion.
      </p>
      <p>4. Hair left on the sofa is a gift and cannot be returned.</p>
      <p>5. This agreement renews itself each time the guest sits down.</p>
      <small>Read and approved</small>
      <Signature path="M4 24c14-4 24-22 18-23s-10 16-6 23 9 1 12-4 3 5 7 4 4-7 7-6 0 7 5 6 6-9 9-7-2 8 3 7 8-12 12-10 0 10 5 9 12-5 27-9" />
    </div>
  </div>
);

const Signature: FunctionComponent<{ path: string }> = ({ path }) => (
  <svg className={classes.signature} viewBox="0 0 110 34">
    <path d={path} />
  </svg>
);
