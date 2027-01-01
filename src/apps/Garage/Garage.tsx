import { useEffect, useRef, useState } from 'preact/hooks';

import { Window } from '@/platform/components/Window/Window';
import { type WindowComponent } from '@/platform/components/Window/WindowComponent';
import { useElementSize } from '@/platform/hooks/useElementSize';
import { windowManager } from '@/platform/services/windowManager/windowManager';
import { getAppPath } from '@/platform/utils/getAppPath';
import { getPathTarget } from '@/platform/utils/getPathTarget';

import boardUrl from './assets/board.webp';
import wallUrl from './assets/wall.webp';
import { Detail } from './components/Detail/Detail';
import { Overview } from './components/Overview/Overview';
import classes from './Garage.module.css';
import { GarageDescriptor } from './GarageDescriptor';
import { SAFE_AREA } from './utils/getView';
import { VEHICLES } from './vehicles';

/** Below it, what is written on the pictures is too small to be read. */
const SCALE_MIN = 0.6;

const Garage: WindowComponent = ({
  active,
  path,
  windowRef,
  ...injectedWindowProps
}) => {
  const { id } = injectedWindowProps;
  const contentRef = useRef<HTMLDivElement>(null);
  const [width, height] = useElementSize(contentRef);
  const [vehicle, setVehicle] = useState(() => {
    const target = getPathTarget(path).toLowerCase();
    return VEHICLES.find((other) => other.id === target);
  });
  const isSplit =
    height > width ||
    Math.min(height / SAFE_AREA.height, width / SAFE_AREA.width) < SCALE_MIN;

  const detailPictureUrl = isSplit ? wallUrl : boardUrl;

  // There as soon as a vehicle opens
  useEffect(() => {
    new Image().src = detailPictureUrl;
  }, [detailPictureUrl]);

  useEffect(() => {
    windowManager.setPath(id, getAppPath(GarageDescriptor, vehicle?.id));
  }, [id, vehicle]);

  return (
    <Window
      active={active}
      className={classes.window}
      minHeight={720}
      minWidth={1120}
      ref={windowRef}
      title="Garage"
      titleClassName={classes.titleBar}
      {...injectedWindowProps}
    >
      <div className={classes.garage} ref={contentRef}>
        {width > 0 && (
          <Overview
            isSplit={isSplit}
            onOpen={setVehicle}
            openVehicle={vehicle}
          />
        )}
        {width > 0 && vehicle && (
          <Detail
            active={active}
            isSplit={isSplit}
            onBack={() => setVehicle(undefined)}
            onChange={setVehicle}
            pictureUrl={detailPictureUrl}
            vehicle={vehicle}
          />
        )}
      </div>
    </Window>
  );
};

export default Garage;
