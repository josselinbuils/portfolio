import cn from 'classnames';
import { type TargetedEvent } from 'preact';
import { useEffect, useState } from 'preact/hooks';

import { useFrameFocus } from '@/apps/shared/hooks/useFrameFocus';
import { Window } from '@/platform/components/Window/Window';
import { type WindowComponent } from '@/platform/components/Window/WindowComponent';
import { PROD_BASE_URL } from '@/platform/constants';
import { useEventListener } from '@/platform/hooks/useEventListener';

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
  const [theme, setTheme] = useState(readTheme);

  useEventListener('storage', () => setTheme(readTheme()));

  // Closing the window gives its previous address back to the page
  useEffect(() => {
    const { href } = location;
    return () => history.replaceState(null, '', href);
  }, []);

  return (
    <Window
      active={active}
      className={cn(classes.blogWindow, {
        [classes.dark]: theme === 'dark',
        [classes.light]: theme === 'light',
      })}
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

/** Theme chosen in the blog, which has the same origin in production. */
function readTheme(): string | null {
  try {
    return localStorage.getItem('blog-theme');
  } catch {
    return null; // The storage is not available
  }
}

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
