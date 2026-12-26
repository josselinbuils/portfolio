import { type FunctionComponent } from 'preact';

import { type MinitelPost } from '../interfaces/MinitelPost';
import { SITE_IDS, SITES } from '../sites';
import { CodeBar } from './CodeBar/CodeBar';
import classes from './Contents/Contents.module.css';
import { Page } from './Page/Page';
import { type OpenPost, Posts } from './Posts/Posts';

type SearchProps = {
  isBehind: boolean;
  lastPost?: MinitelPost;
  onClose: () => void;
  onDial: (code: string) => void;
  onOpenPost: OpenPost;
  words: string;
};

/** The posts of each site that match some words. */
export const Search: FunctionComponent<SearchProps> = ({
  isBehind,
  lastPost,
  onClose,
  onDial,
  onOpenPost,
  words,
}) => (
  <Page isBehind={isBehind}>
    <CodeBar code={words} onDial={onDial}>
      <button onClick={onClose} type="button">
        Back
      </button>
    </CodeBar>
    {SITE_IDS.map((site) => {
      const { name } = SITES[site];

      return (
        <section aria-label={name} className={classes.site} key={site}>
          <header>
            <h2>{name}</h2>
          </header>
          <Posts
            isBehind={isBehind}
            isPreview
            lastPost={lastPost}
            list={{ section: 'search', site, words }}
            onOpenPost={onOpenPost}
          />
        </section>
      );
    })}
  </Page>
);
