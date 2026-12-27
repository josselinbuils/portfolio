import { faCube } from '@fortawesome/free-solid-svg-icons/faCube';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import classes from './ProjectPicture.module.css';

export type ProjectPictureProps = { className?: string; src: string };

/** Some projects have no picture, such as the empty ones. */
export const ProjectPicture: FunctionComponent<ProjectPictureProps> = ({
  className,
  src,
}) => {
  const [failedSrc, setFailedSrc] = useState<string>();

  return failedSrc === src ? (
    <span className={cn(classes.picture, className)}>
      <FontAwesomeIcon icon={faCube} />
    </span>
  ) : (
    <img
      alt=""
      className={cn(classes.picture, className)}
      loading="lazy"
      onError={() => setFailedSrc(src)}
      src={src}
    />
  );
};
