import { type FunctionComponent } from 'preact';
import { type PropsWithChildren } from 'preact/compat';

export type BoardImageProps = PropsWithChildren<{
  height: number;
  label: string;
  width: number;
}>;

export const BoardImage: FunctionComponent<BoardImageProps> = ({
  children,
  height,
  label,
  width,
}) => (
  <svg
    aria-label={label}
    fill="#29b9ad"
    role="img"
    stroke="#29b9ad"
    strokeWidth={2}
    viewBox={`0 0 ${width} ${height}`}
  >
    {children}
  </svg>
);
