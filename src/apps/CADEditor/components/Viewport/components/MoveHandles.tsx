import { type FunctionComponent } from 'preact';
import { useRef } from 'preact/hooks';

import { type FeatureOf, type Point3 } from '../../../types/Feature';
import { type Pivot, type Plane } from '../../../types/Model';
import { type Scene3D } from '../helpers/Scene3D';
import { turn } from '../helpers/turn';
import { useCameraMoves } from '../hooks/useCameraMoves';
import { DistanceArrow } from './DistanceArrow';
import classes from './MoveHandles.module.css';

const ANGLE_STEP = 5;
const AXES = [
  { color: '#ff7676', key: 'x', label: 'X', normal: [1, 0, 0] as Point3 },
  { color: '#7ddc76', key: 'y', label: 'Y', normal: [0, 1, 0] as Point3 },
  { color: '#6cb8ff', key: 'z', label: 'Z', normal: [0, 0, 1] as Point3 },
] as const;
const GAP_PX = 6;
/** The ring is hidden when it is almost seen from its side. */
const MIN_VISIBLE_RATIO = 0.1;
const RADIUS_MAX_RATIO = 0.32;
const RADIUS_MIN_PX = 60;
const RING_POINTS = 72;

export type MoveHandlesProps = {
  feature: FeatureOf<'move'>;
  onChange: (feature: FeatureOf<'move'>, isFirst: boolean) => void;
  pivot: Pivot;
  scene: Scene3D;
};

type RingProps = MoveHandlesProps & {
  axis: (typeof AXES)[number];
  center: Point3;
  radius: number;
};

/** Arrows and rings around a body, to drag to move it and to turn it. */
export const MoveHandles: FunctionComponent<MoveHandlesProps> = (props) => {
  const { feature, onChange, pivot, scene } = props;

  useCameraMoves(scene);

  const { unitsPerPixel, viewSize } = scene;
  const move = [feature.x, feature.y, feature.z];
  const center = pivot.center.map(
    (value, index) => value + move[index],
  ) as Point3;
  // Around the body, but always in the view
  const radius = Math.min(
    Math.max(pivot.radius, RADIUS_MIN_PX * unitsPerPixel),
    RADIUS_MAX_RATIO * viewSize,
  );
  const reach = radius + GAP_PX * unitsPerPixel;

  return (
    <>
      <svg className={classes.rings}>
        {AXES.map((axis) => (
          <Ring
            {...props}
            axis={axis}
            center={center}
            key={axis.key}
            radius={radius}
          />
        ))}
      </svg>
      {AXES.map(({ color, key, label, normal }) => (
        <DistanceArrow
          axis={{
            normal,
            origin: center.map(
              (value, index) => value + normal[index] * (reach - feature[key]),
            ) as Point3,
          }}
          color={color}
          distance={feature[key]}
          key={key}
          label={`Move along ${label}`}
          onChange={(value, isFirst) =>
            onChange({ ...feature, [key]: value }, isFirst)
          }
          scene={scene}
        />
      ))}
    </>
  );
};

const Ring: FunctionComponent<RingProps> = ({
  axis: { color, label, normal },
  center,
  feature,
  onChange,
  radius,
  scene,
}) => {
  const angles: Point3 = [
    feature.rotationX,
    feature.rotationY,
    feature.rotationZ,
  ];
  const dragRef = useRef({ angles, hasMoved: false, start: 0 });
  const plane: Plane = { normal, origin: center };

  if (Math.abs(scene.getFacing(normal)) < MIN_VISIBLE_RATIO) {
    return null;
  }
  const points = Array.from({ length: RING_POINTS }, (_, index) => {
    const angle = (index / RING_POINTS) * 2 * Math.PI;

    return scene
      .project(plane, [radius * Math.cos(angle), radius * Math.sin(angle)])
      .join();
  });
  const path = `M${points.join('L')}Z`;

  function drag(event: PointerEvent): void {
    const { current } = dragRef;
    const steps = Math.round((getAngle(event) - current.start) / ANGLE_STEP);
    const newAngles = turn(current.angles, normal, steps * ANGLE_STEP);

    if (newAngles.join() !== angles.join()) {
      const [rotationX, rotationY, rotationZ] = newAngles;

      onChange(
        { ...feature, rotationX, rotationY, rotationZ },
        !current.hasMoved,
      );
      current.hasMoved = true;
    }
  }

  /** Position of the pointer on the ring, in degrees. */
  function getAngle(event: PointerEvent): number {
    const [x, y] = scene.getPlanePoint(event, plane) ?? [0, 0];
    return (Math.atan2(y, x) * 180) / Math.PI;
  }

  return (
    <g
      // Keeps the focus in the field that is being edited
      onMouseDown={(event) => event.preventDefault()}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        dragRef.current = { angles, hasMoved: false, start: getAngle(event) };
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          drag(event);
        }
      }}
      style={{ color }}
    >
      <path d={path} />
      <path d={path} />
      <title>{`Turn around ${label}`}</title>
    </g>
  );
};
