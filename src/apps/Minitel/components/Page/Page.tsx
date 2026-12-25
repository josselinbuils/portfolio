import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

import classes from './Page.module.css';

type PageProps = {
  className?: string;
  /** It stays behind the next page, to come back to the same place. */
  isBehind?: boolean;
};

export const Page: FunctionComponent<PageProps> = ({
  children,
  className,
  isBehind,
}) => {
  const pageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Unless one of its parts already took the focus
    if (!isBehind && !pageRef.current?.contains(document.activeElement)) {
      pageRef.current?.focus();
    }
  }, [isBehind]);

  return (
    <div
      className={cn(classes.page, className)}
      inert={isBehind}
      ref={pageRef}
      tabIndex={-1}
    >
      {children}
    </div>
  );
};
