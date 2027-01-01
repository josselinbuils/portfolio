import { type RefObject } from 'preact';
import { useEffect, useState } from 'preact/hooks';

import { type Size } from '@/platform/interfaces/Size';

import { type View } from '../../../utils/getView';
import { type Vehicle } from '../../../vehicles';
import { type VehicleScene } from '../helpers/VehicleScene';

type Status = 'failed' | 'loading' | 'ready';

/** Draws a vehicle in the container, or what its driver sees, as large as the size. */
export function useVehicleScene(
  containerRef: RefObject<HTMLElement | null>,
  vehicle: Vehicle,
  isInside: boolean,
  size: Size,
  view: View,
): { scene: VehicleScene | undefined; status: Status } {
  const [scene, setScene] = useState<VehicleScene>();
  const [result, setResult] = useState<{
    isInside?: boolean;
    status: Status;
    vehicle?: Vehicle;
  }>({ status: 'loading' });
  const { height, width } = size;
  const { left, scale, top } = view;

  useEffect(() => {
    let isClosed = false;
    let newScene: VehicleScene | undefined;

    const load = async () => {
      const module = await import('../helpers/VehicleScene');

      if (!isClosed) {
        newScene = new module.VehicleScene(containerRef.current!);
        setScene(newScene);
      }
    };
    load().catch((error: unknown) => {
      console.error(error);
      setResult({ status: 'failed' });
    });

    return () => {
      isClosed = true;
      newScene?.dispose();
    };
  }, [containerRef]);

  useEffect(() => {
    scene?.setView({ height, width }, { left, scale, top });
  }, [height, left, scale, scene, top, width]);

  useEffect(() => {
    scene?.show(vehicle, isInside).then(
      () => setResult({ isInside, status: 'ready', vehicle }),
      (error: unknown) => {
        console.error(error);
        setResult({ isInside, status: 'failed', vehicle });
      },
    );
  }, [isInside, scene, vehicle]);

  return {
    scene,
    status:
      !scene || (result.vehicle === vehicle && result.isInside === isInside)
        ? result.status
        : 'loading',
  };
}
