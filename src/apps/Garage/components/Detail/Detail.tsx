import { faChevronLeft } from '@fortawesome/free-solid-svg-icons/faChevronLeft';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useRef, useState } from 'preact/hooks';

import { followPointer } from '@/apps/shared/utils/followPointer';
import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';
import { Spinner } from '@/platform/components/Spinner/Spinner';
import { useElementSize } from '@/platform/hooks/useElementSize';
import { useKeyMap } from '@/platform/hooks/useKeyMap';

import garageClasses from '../../Garage.module.css';
import { getView, SAFE_AREA } from '../../utils/getView';
import { type Vehicle, VEHICLES } from '../../vehicles';
import { Backdrop } from '../Backdrop';
import classes from './Detail.module.css';
import { openInCAD } from './helpers/openInCAD';
import { useVehicleScene } from './hooks/useVehicleScene';

export type DetailProps = {
  active: boolean;
  /** Whether the blackboard is out of the picture, which is too small for it. */
  isSplit: boolean;
  onBack: () => void;
  onChange: (vehicle: Vehicle) => void;
  onRace: () => void;
  pictureUrl: string;
  vehicle: Vehicle;
};

/** Under the vehicle, in pixels. */
const BUTTONS_HEIGHT = 82;
const KEY_TURN = 0.15;
const LOOK_PER_PIXEL = 0.003;
const TURN_PER_PIXEL = 0.007;

/** A vehicle to turn in front of the blackboard of its characteristics. */
export const Detail: FunctionComponent<DetailProps> = ({
  active,
  isSplit,
  onBack,
  onChange,
  onRace,
  pictureUrl,
  vehicle,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, height] = useElementSize(containerRef);
  const [wantsInside, setWantsInside] = useState(false);
  const isInside = wantsInside && vehicle.cabin !== undefined;
  const view = isSplit
    ? getView({ height, width }, vehicle.stand.area)
    : getView({ height, width }, SAFE_AREA, BUTTONS_HEIGHT);
  const { scene, status } = useVehicleScene(
    containerRef,
    vehicle,
    isInside,
    { height, width },
    view,
  );

  useKeyMap(
    {
      ArrowDown: () => scene?.turn(0, -KEY_TURN),
      ArrowLeft: () => scene?.turn(isInside ? KEY_TURN : -KEY_TURN),
      ArrowRight: () => scene?.turn(isInside ? -KEY_TURN : KEY_TURN),
      ArrowUp: () => scene?.turn(0, KEY_TURN),
      Escape: isInside ? () => setWantsInside(false) : onBack,
    },
    active,
  );

  const blackboard = (
    <section className={cn(classes.blackboard, { [classes.framed]: isSplit })}>
      <header>
        <h3>{vehicle.name}</h3>
        <span>{vehicle.year}</span>
      </header>
      <div className={classes.columns}>
        {vehicle.characteristics.map((column) => (
          <dl key={column[0][0]}>
            {column.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        ))}
      </div>
    </section>
  );

  return (
    <div className={cn(classes.detail, { [classes.split]: isSplit })}>
      <div className={classes.stage}>
        <Backdrop
          description="A garage with brick walls, tools and a workbench"
          src={pictureUrl}
          view={view}
        >
          {!isSplit && blackboard}
        </Backdrop>
        <div
          aria-label={
            isInside
              ? `Inside the ${vehicle.name}, drag to look around`
              : `${vehicle.name}, drag it to turn it`
          }
          className={cn(classes.vehicle, {
            [classes.inside]: isInside,
            [classes.ready]: status === 'ready',
          })}
          onPointerDown={(downEvent) => {
            let { clientX, clientY } = downEvent;

            followPointer(downEvent, (event) => {
              const perPixel = isInside ? LOOK_PER_PIXEL : TURN_PER_PIXEL;

              scene?.turn(
                (event.clientX - clientX) * perPixel,
                (event.clientY - clientY) * perPixel,
              );
              ({ clientX, clientY } = event);
            });
          }}
          ref={containerRef}
          role="img"
        />
        {status === 'loading' && <Spinner color="#f3e9d2" />}
        {status === 'failed' && (
          <p className={classes.error} role="alert">
            This vehicle cannot be shown in 3D here.
          </p>
        )}
      </div>
      {isSplit && blackboard}
      <button
        className={cn(garageClasses.enamel, classes.button, classes.back)}
        onClick={onBack}
        type="button"
      >
        <FontAwesomeIcon icon={faChevronLeft} />
        The garage
      </button>
      <nav aria-label="Vehicles" className={classes.vehicles}>
        {VEHICLES.map((other) => (
          <button
            aria-current={other === vehicle}
            className={cn(garageClasses.enamel, classes.button)}
            key={other.id}
            onClick={() => onChange(other)}
            type="button"
          >
            {isSplit ? other.shortName : other.name}
          </button>
        ))}
      </nav>
      <div className={classes.actions}>
        {vehicle.cabin && (
          <button
            className={cn(garageClasses.enamel, classes.button)}
            onClick={() => setWantsInside(!isInside)}
            type="button"
          >
            {isInside ? 'Get out' : 'Get in'}
          </button>
        )}
        <button
          className={cn(garageClasses.enamel, classes.button)}
          onClick={() => void openInCAD(vehicle.projectId)}
          type="button"
        >
          Open in CAD
        </button>
        <button
          className={cn(garageClasses.enamel, classes.button, classes.race)}
          onClick={onRace}
          type="button"
        >
          Race it
        </button>
      </div>
    </div>
  );
};
