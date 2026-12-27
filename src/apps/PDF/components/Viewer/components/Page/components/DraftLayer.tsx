import { type FunctionComponent } from 'preact';

import { type Point } from '../../../../../types/Geometry';
import { type ShownDraft } from '../hooks/usePagePointer';
import classes from '../Page.module.css';

export type DraftLayerProps = { drafts: ShownDraft[] };

const ARROW_ANGLE = Math.PI / 6;

/** What is being drawn, and what the page does not show yet. */
export const DraftLayer: FunctionComponent<DraftLayerProps> = ({ drafts }) => (
  <svg aria-hidden className={classes.drafts}>
    {drafts.map(({ id, shape }) => (
      <Shape key={id} shape={shape} />
    ))}
  </svg>
);

const Shape: FunctionComponent<Pick<ShownDraft, 'shape'>> = ({ shape }) => {
  if (!('type' in shape)) {
    return <rect className={classes.area} {...shape} />;
  }
  const { color, lineWidth, opacity } = shape;
  const strokeProps = {
    fill: 'none',
    opacity,
    stroke: color,
    'stroke-linecap': 'round' as const,
    'stroke-linejoin': 'round' as const,
    'stroke-width': lineWidth,
  };

  if ('box' in shape) {
    const { height, width, x, y } = shape.box;
    const fillProps = { ...strokeProps, fill: shape.fillColor ?? 'none' };

    return shape.type === 'rectangle' ? (
      <rect height={height} width={width} x={x} y={y} {...fillProps} />
    ) : (
      <ellipse
        cx={x + width / 2}
        cy={y + height / 2}
        rx={width / 2}
        ry={height / 2}
        {...fillProps}
      />
    );
  }
  const lines =
    'paths' in shape
      ? shape.paths
      : [
          [shape.from, shape.to],
          ...(shape.type === 'arrow'
            ? [getArrowHead(shape.from, shape.to, lineWidth)]
            : []),
        ];

  return (
    <>
      {lines.map((points, index) => (
        <polyline
          // oxlint-disable-next-line react/no-array-index-key -- They have nothing else
          key={index}
          points={points.map(({ x, y }) => `${x},${y}`).join(' ')}
          {...strokeProps}
        />
      ))}
    </>
  );
};

function getArrowHead(from: Point, to: Point, lineWidth: number): Point[] {
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  const size = 6 + lineWidth * 3;
  const getEnd = (side: number) => ({
    x: to.x - size * Math.cos(angle + side * ARROW_ANGLE),
    y: to.y - size * Math.sin(angle + side * ARROW_ANGLE),
  });

  return [getEnd(-1), to, getEnd(1)];
}
