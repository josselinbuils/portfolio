import { type FunctionComponent } from 'preact';

import { type MinitelPost } from '../../interfaces/MinitelPost';
import { createListId, type PostListId, type SiteId, SITES } from '../../sites';
import { CodeBar } from '../CodeBar/CodeBar';
import { Page } from '../Page/Page';
import { type OpenPost, Posts } from '../Posts/Posts';
import classes from './Contents.module.css';

const SITE_IDS: SiteId[] = ['reddit', 'hackernews'];

type ContentsProps = {
  isBehind: boolean;
  lastPost?: MinitelPost;
  onDial: (code: string) => void;
  onOpenList: (list: PostListId) => void;
  onOpenPost: OpenPost;
};

/** The sites, with their first posts. */
export const Contents: FunctionComponent<ContentsProps> = ({
  isBehind,
  lastPost,
  onDial,
  onOpenList,
  onOpenPost,
}) => (
  <Page isBehind={isBehind}>
    <CodeBar code="minitel" onDial={onDial} />
    {SITE_IDS.map((site) => {
      const { about, name, sections } = SITES[site];

      return (
        <section aria-label={name} className={classes.site} key={site}>
          <header>
            <h2>{name}</h2>
            <p>{about}</p>
            <button
              aria-label={`Open ${name}`}
              onClick={() => onOpenList(createListId(site))}
              type="button"
            >
              Open
            </button>
          </header>
          <nav>
            {sections.map((section) => (
              <button
                key={section}
                onClick={() => onOpenList(createListId(site, section))}
                type="button"
              >
                {section}
              </button>
            ))}
          </nav>
          <Posts
            isBehind={isBehind}
            isPreview
            lastPost={lastPost}
            list={createListId(site)}
            onOpenPost={onOpenPost}
          />
        </section>
      );
    })}
  </Page>
);
