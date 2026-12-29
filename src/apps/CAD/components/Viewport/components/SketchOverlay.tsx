import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { type CSSProperties } from 'preact/compat';

import { selectConstraint } from '../../../store/actions';
import { useCADStore } from '../../../store/useCADStore';
import { type Point2, type SketchConstraint } from '../../../types/Feature';
import { type Plane } from '../../../types/Model';
import { isDrawingTool } from '../../../utils/isDrawingTool';
import { CONSTRAINT_RULES } from '../../../utils/sketchConstraints';
import { getPosition, ORIGIN } from '../../../utils/sketchEntities';
import { getVisiblePoints } from '../../../utils/sketchFillets';
import { Icon } from '../../Icon';
import { drawSize } from '../helpers/drawSize';
import { avoidGlyphs, getGlyphs } from '../helpers/getGlyphs';
import { type Scene3D } from '../helpers/Scene3D';
import { formatSize, getLabels } from '../helpers/sketchShapes';
import { useCameraMoves } from '../hooks/useCameraMoves';
import { type SketchEditor } from '../hooks/useSketchEditor';
import { SizeField } from './SizeField';
import classes from './SketchOverlay.module.css';

const PENDING_GAP_PX = 20;
const PENDING_SIZE_PX = 24;

export type SketchOverlayProps = {
  constraints: SketchConstraint[];
  editor: SketchEditor;
  plane: Plane;
  scene: Scene3D;
};

/** Points, sizes and constraints of the edited sketch. */
export const SketchOverlay: FunctionComponent<SketchOverlayProps> = ({
  constraints,
  editor: {
    cursor,
    fillets,
    getLook,
    labelledShapes,
    pendingPoints,
    pendingSize,
    pendingTypes,
    shapes,
  },
  plane,
  scene,
}) => {
  const { editedSize, selectedConstraintIndex, sketchTool } = useCADStore();

  useCameraMoves(scene);

  const isPicking = !isDrawingTool(sketchTool);
  const glyphs = getGlyphs(shapes, constraints, fillets);
  const typedSize = editedSize?.size ?? pendingSize;
  const sizes = [
    ...constraints.flatMap((constraint, index) =>
      constraint.type === 'size' && index !== editedSize?.index
        ? [{ index, size: constraint }]
        : [],
    ),
    ...(typedSize
      ? [{ index: editedSize?.index ?? constraints.length, size: typedSize }]
      : []),
  ].map((item) => ({ ...item, drawing: drawSize(shapes, item.size, fillets) }));

  const getStyle = (
    point: Point2,
    [offsetX, offsetY]: Point2 = [0, 0],
  ): CSSProperties => {
    const [x, y] = scene.project(plane, point);

    return {
      transform: `translate(${x + offsetX}px, ${y + offsetY}px) translate(-50%, -50%)`,
    };
  };
  const getPath = (points: Point2[]) =>
    `M${points.map((point) => scene.project(plane, point).join(' ')).join('L')}`;

  return (
    <>
      <svg aria-hidden="true" className={classes.drawing}>
        <defs>
          <marker
            id="cad-size-arrow"
            markerHeight="8"
            markerWidth="8"
            orient="auto-start-reverse"
            refX="8"
            refY="4"
          >
            <path d="M0 1.5L8 4L0 6.5z" />
          </marker>
        </defs>
        {sizes.map(({ drawing: { extensions, main }, index }) => (
          <g key={index}>
            <path
              className={classes.extension}
              d={extensions.map(getPath).join('')}
            />
            <path
              className={classes.size}
              d={getPath(main)}
              markerEnd="url(#cad-size-arrow)"
              markerStart="url(#cad-size-arrow)"
            />
          </g>
        ))}
        {getVisiblePoints(shapes, fillets).map((entity) => {
          const [x, y] = scene.project(plane, getPosition(shapes, entity));

          return (
            <circle
              className={classes[getLook(entity)]}
              cx={x}
              cy={y}
              key={`${entity.shape}-${entity.index}`}
              r={entity === ORIGIN ? 4.5 : 3}
            />
          );
        })}
        {pendingPoints.map((point) => {
          const [x, y] = scene.project(plane, point);

          return (
            <circle
              className={classes.selected}
              cx={x}
              cy={y}
              key={point.join()}
              r={3}
            />
          );
        })}
      </svg>
      {labelledShapes
        .flatMap(getLabels)
        .map((label) => avoidGlyphs(label, glyphs))
        .map(({ offset, point, text }, index) => (
          <span
            className={classes.label}
            // oxlint-disable-next-line react/no-array-index-key -- the labels have no identity
            key={index}
            style={getStyle(point, offset)}
          >
            {text}
          </span>
        ))}
      {glyphs.map(({ index, offset, point, position, type }) => (
        <button
          aria-label={CONSTRAINT_RULES[type].label}
          aria-pressed={index === selectedConstraintIndex}
          className={cn(classes.glyph, { [classes.passive]: !isPicking })}
          key={`${index}-${position}`}
          onClick={() => selectConstraint(index)}
          style={getStyle(point, offset)}
          title={`${CONSTRAINT_RULES[type].label} (Del to remove it)`}
          type="button"
        >
          <Icon name={type} />
        </button>
      ))}
      {cursor &&
        pendingTypes.map((type, index) => (
          <span
            className={cn(classes.glyph, classes.pending)}
            key={type}
            style={getStyle(cursor, [
              PENDING_GAP_PX + index * PENDING_SIZE_PX,
              -PENDING_GAP_PX,
            ])}
          >
            <Icon name={type} />
          </span>
        ))}
      {sizes.map(({ drawing: { label }, index, size }) =>
        size === editedSize?.size ? (
          <SizeField
            key={`edited-${index}`}
            min={0.01}
            size={size}
            style={getStyle(label)}
          />
        ) : (
          <button
            aria-pressed={index === selectedConstraintIndex}
            className={cn(classes.value, {
              [classes.passive]: !isPicking || size === pendingSize,
            })}
            key={index}
            onClick={() => selectConstraint(index)}
            style={getStyle(label)}
            title="Change the size"
            type="button"
          >
            {formatSize(size, shapes)}
          </button>
        ),
      )}
    </>
  );
};
