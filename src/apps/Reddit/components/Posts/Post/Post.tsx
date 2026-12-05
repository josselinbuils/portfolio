import { faComment } from '@fortawesome/free-regular-svg-icons/faComment';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import { type RedditPost } from '../../../interfaces/RedditPost';
import classes from './Post.module.css';
import { PostDetails } from './PostDetails';
import { formatNumber } from './utils/formatNumber';
import { getPreviewDisplaySize } from './utils/getPreviewDisplaySize';
import { getPreviewResolution } from './utils/getPreviewResolution';

const REDDIT_URL = 'https://www.reddit.com';

export type PostProps = RedditPost & {
  currentSubreddit: string;
  onClickSubreddit: (subreddit: string) => void;
  outdated: boolean;
};

export const Post: FunctionComponent<PostProps> = ({
  numComments,
  outdated,
  permalink,
  preview,
  score,
  title,
  ...rest
}) => {
  const previewResolution = preview && getPreviewResolution(preview);
  let previewStyle;

  if (previewResolution) {
    const { height, width } = getPreviewDisplaySize(previewResolution);

    previewStyle = {
      height: `${height / 10}rem`,
      width: `${width / 10}rem`,
    };
  }

  const clickHandler = (event: MouseEvent) => {
    if ((event.currentTarget as HTMLElement).nodeName !== 'BUTTON') {
      window.open(`${REDDIT_URL}${permalink}`);
    }
  };

  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events
    <div
      className={cn(classes.post, { [classes.outdated]: outdated })}
      onClick={clickHandler}
      role="button"
      tabIndex={0}
    >
      <aside className={classes.aside}>
        <span>{formatNumber(score)}</span>
      </aside>
      <main className={classes.main}>
        <PostDetails {...rest} />
        <h3 className={classes.title}>{title}</h3>
        {previewResolution && (
          <img
            alt="thumbnail"
            className={classes.thumbnail}
            loading="lazy"
            src={previewResolution.url}
            style={previewStyle}
          />
        )}
        <div className={classes.footer}>
          <FontAwesomeIcon icon={faComment} />
          <span className={classes.comments}>{formatNumber(numComments)}</span>
        </div>
      </main>
    </div>
  );
};
