import { type FunctionComponent } from 'preact';

import { PICTURE, type View } from '../utils/getView';

export type BackdropProps = {
  /** What is on the picture is placed in its units. */
  children?: preact.ComponentChildren;
  description: string;
  src: string;
  view: View;
};

/** A picture of the garage, with what is written on it. */
export const Backdrop: FunctionComponent<BackdropProps> = ({
  children,
  description,
  src,
  view: { left, scale, top },
}) => (
  <div
    style={{
      '--scale': scale,
      ...PICTURE,
      left: 0,
      position: 'absolute',
      top: 0,
      transform: `translate(${left}px, ${top}px) scale(${scale})`,
      transformOrigin: '0 0',
    }}
  >
    <img alt={description} draggable={false} src={src} {...PICTURE} />
    {children}
  </div>
);
