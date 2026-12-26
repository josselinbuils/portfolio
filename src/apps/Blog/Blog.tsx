import cn from 'classnames';
import { type TargetedEvent } from 'preact';
import { useEffect, useState } from 'preact/hooks';

import { useFrameFocus } from '@/apps/shared/hooks/useFrameFocus';
import { Window } from '@/platform/components/Window/Window';
import { type WindowComponent } from '@/platform/components/Window/WindowComponent';
import { PROD_BASE_URL } from '@/platform/constants';

import classes from './Blog.module.css';

const Blog: WindowComponent = ({
  active,
  windowRef,
  ...injectedWindowProps
}) => {
  const iframeRef = useFrameFocus(active);
  const [firstArticle] = useState(
    () =>
      /^\/app\/blog#([\w-]+)$/i.exec(location.pathname + location.hash)?.[1],
  );

  // Closing the window gives its previous address back to the page
  useEffect(() => {
    const { href } = location;
    return () => history.replaceState(null, '', href);
  }, []);

  return (
    <Window
      active={active}
      className={classes.blogWindow}
      minHeight={700}
      minWidth={830}
      ref={windowRef}
      title="Blog"
      titleClassName={classes.blogTitleBar}
      {...injectedWindowProps}
    >
      <iframe
        allow="fullscreen"
        className={cn(classes.iframe, { [classes.inactive]: !active })}
        height="100%"
        onLoad={showArticleInAddress}
        ref={iframeRef}
        src={`${PROD_BASE_URL}/blog/${firstArticle ?? ''}`}
        title="Blog"
        width="100%"
      />
    </Window>
  );
};

export default Blog;

function showArticleInAddress({
  currentTarget,
}: TargetedEvent<HTMLIFrameElement>): void {
  // No document when the blog has another origin, in development
  const path = currentTarget.contentDocument?.location.pathname;
  const article = path?.split('/')[2];

  if (path && (article || location.hash)) {
    history.replaceState(null, '', `/app/Blog${article ? `#${article}` : ''}`);
  }
}
