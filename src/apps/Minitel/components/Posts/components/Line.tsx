import { type FunctionComponent } from 'preact';

import { formatCount } from '../../../helpers/formatCount';
import { type MinitelPost } from '../../../interfaces/MinitelPost';
import classes from '../Posts.module.css';

type LineProps = { isPreview: boolean; post: MinitelPost };

export const Line: FunctionComponent<LineProps> = ({
  isPreview,
  post: { link, numComments, score, since, title },
}) => (
  <>
    <span className={classes.points}>
      {score !== undefined && formatCount(score)}
    </span>
    <span className={classes.title}>{title}</span>
    {!isPreview && (
      <span className={classes.facts}>
        {[
          link?.site,
          since,
          numComments > 0 && formatCount(numComments, 'comment'),
        ]
          .filter(Boolean)
          .join(', ')}
      </span>
    )}
  </>
);
