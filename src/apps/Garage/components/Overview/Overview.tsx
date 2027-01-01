import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useRef } from 'preact/hooks';

import { useElementSize } from '@/platform/hooks/useElementSize';

import garageUrl from '../../assets/garage.webp';
import garageClasses from '../../Garage.module.css';
import { getView, SAFE_AREA } from '../../utils/getView';
import { type Vehicle, VEHICLES } from '../../vehicles';
import { Backdrop } from '../Backdrop';
import classes from './Overview.module.css';

export type OverviewProps = {
  /** Whether the plates are out of the picture, which is too small for them. */
  isSplit: boolean;
  onOpen: (vehicle: Vehicle) => void;
  /** The one that is open, in front of this view. */
  openVehicle: Vehicle | undefined;
};

/** All the vehicles, parked in the garage. */
export const Overview: FunctionComponent<OverviewProps> = ({
  isSplit,
  onOpen,
  openVehicle,
}) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const [width, height] = useElementSize(stageRef);
  const view = getView({ height, width }, SAFE_AREA);

  return (
    <div
      className={cn(classes.overview, {
        [classes.behind]: openVehicle,
        [classes.split]: isSplit,
      })}
      inert={openVehicle !== undefined}
    >
      <div className={classes.stage} ref={stageRef}>
        <Backdrop
          description="Two cars and two motorbikes parked in a garage with brick walls, tools and a workbench"
          src={garageUrl}
          view={view}
        >
          {VEHICLES.map((vehicle) => {
            const { id, name, place } = vehicle;
            const [left, placeWidth] = place;

            return (
              <button
                aria-label={isSplit ? name : undefined}
                className={classes.place}
                key={id}
                onClick={() => onOpen(vehicle)}
                style={{ left, width: placeWidth }}
                // The plates below already do it
                tabIndex={isSplit ? -1 : undefined}
                type="button"
              >
                {!isSplit && <Plate vehicle={vehicle} />}
              </button>
            );
          })}
        </Backdrop>
      </div>
      {isSplit && (
        <ul className={classes.list}>
          {VEHICLES.map((vehicle) => (
            <li key={vehicle.id}>
              <button onClick={() => onOpen(vehicle)} type="button">
                <Plate vehicle={vehicle} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

const Plate: FunctionComponent<{ vehicle: Vehicle }> = ({
  vehicle: { mainFigures, name, year },
}) => (
  <span className={cn(garageClasses.enamel, classes.plate)}>
    <span className={classes.name}>
      {name} <span>{year}</span>
    </span>
    <span className={classes.figures}>
      {mainFigures.map(([label, value]) => (
        <span key={label}>
          <strong>{value}</strong> <small>{label}</small>
        </span>
      ))}
    </span>
  </span>
);
