import { type Vehicle, VEHICLES } from '../../vehicles';
import hondaModelUrl from './assets/honda-race.glb?url';
import mazdaModelUrl from './assets/mazda-race.glb?url';
import triumphModelUrl from './assets/triumph-race.glb?url';
import yamahaModelUrl from './assets/yamaha-race.glb?url';
import {
  HONDA_E_DRIVETRAIN,
  MAZDA_MX5_DRIVETRAIN,
  TRIUMPH_STREET_TRIPLE_DRIVETRAIN,
  YAMAHA_XT500_DRIVETRAIN,
} from './engine/drivetrains';
import { type Figures } from './engine/figures';

/** How much the top of these leans towards the front, in degrees. */
export type Dashboard = { dialTilt: number; steeringTilt: number };

export type Racer = {
  /** In the cars only. */
  dashboard?: Dashboard;
  figures: Figures;
  modelUrl: string;
  vehicle: Vehicle;
};

const RACERS: Record<string, Omit<Racer, 'vehicle'>> = {
  'honda-e': {
    dashboard: { dialTilt: 6, steeringTilt: 24 },
    figures: {
      drag: 0.41,
      drivetrain: HONDA_E_DRIVETRAIN,
      grip: 0.86,
      launch: 5.3,
      length: 3.89,
      mass: 1670,
      power: 96_000,
      topSpeed: 145 / 3.6,
      width: 1.75,
    },
    modelUrl: hondaModelUrl,
  },
  'mazda-mx-5': {
    dashboard: { dialTilt: 15, steeringTilt: 25.2 },
    figures: {
      drag: 0.38,
      drivetrain: MAZDA_MX5_DRIVETRAIN,
      grip: 0.95,
      launch: 3.8,
      length: 3.92,
      mass: 1090,
      power: 78_000,
      topSpeed: 203 / 3.6,
      width: 1.74,
    },
    modelUrl: mazdaModelUrl,
  },
  'triumph-street-triple': {
    figures: {
      drag: 0.3,
      drivetrain: TRIUMPH_STREET_TRIPLE_DRIVETRAIN,
      grip: 1,
      launch: 8.5,
      length: 2.05,
      mass: 270,
      power: 75_000,
      topSpeed: 230 / 3.6,
      width: 0.75,
    },
    modelUrl: triumphModelUrl,
  },
  'yamaha-xt500': {
    figures: {
      drag: 0.36,
      drivetrain: YAMAHA_XT500_DRIVETRAIN,
      grip: 0.82,
      launch: 5,
      length: 2.15,
      mass: 232,
      power: 17_000,
      topSpeed: 132 / 3.6,
      width: 0.85,
    },
    modelUrl: yamahaModelUrl,
  },
};

/** In the order of the garage. */
export const ALL_RACERS: Racer[] = VEHICLES.map((vehicle) => ({
  ...RACERS[vehicle.id],
  vehicle,
}));
