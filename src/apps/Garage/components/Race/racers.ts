import { type Vehicle, VEHICLES } from '../../vehicles';
import hondaModelUrl from './assets/honda-race.glb?url';
import mazdaModelUrl from './assets/mazda-race.glb?url';
import triumphModelUrl from './assets/triumph-race.glb?url';
import yamahaModelUrl from './assets/yamaha-race.glb?url';
import { type Figures } from './engine/figures';

/** How much the top of these leans towards the front, in degrees. */
export type Dashboard = { dialTilt: number; steeringTilt: number };

/** Where the left side of a rider is, in metres: to the left, up and to the front. */
export type Posture = Record<
  'foot' | 'hand' | 'hip',
  [number, number, number]
> & { helmetColor: string; jacketColor: string };

export type Racer = {
  /** In the cars only. */
  dashboard?: Dashboard;
  figures: Figures;
  modelUrl: string;
  /** On the motorbikes only. */
  posture?: Posture;
  vehicle: Vehicle;
};

const RACERS: Record<string, Omit<Racer, 'vehicle'>> = {
  'honda-e': {
    dashboard: { dialTilt: 6, steeringTilt: 24 },
    figures: {
      drag: 0.41,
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
      grip: 1,
      launch: 8.5,
      length: 2.05,
      mass: 270,
      power: 75_000,
      topSpeed: 230 / 3.6,
      width: 0.75,
    },
    modelUrl: triumphModelUrl,
    posture: {
      foot: [0.2, 0.37, -0.27],
      hand: [0.3, 1.02, 0.33],
      helmetColor: '#e9e4d6',
      hip: [0.09, 0.93, -0.34],
      jacketColor: '#7d1218',
    },
  },
  'yamaha-xt500': {
    figures: {
      drag: 0.36,
      grip: 0.82,
      launch: 5,
      length: 2.15,
      mass: 232,
      power: 17_000,
      topSpeed: 132 / 3.6,
      width: 0.85,
    },
    modelUrl: yamahaModelUrl,
    posture: {
      foot: [0.17, 0.3, -0.27],
      hand: [0.37, 1.16, 0.14],
      helmetColor: '#a3161c',
      hip: [0.09, 0.95, -0.38],
      jacketColor: '#5b4630',
    },
  },
};

/** In the order of the garage. */
export const ALL_RACERS: Racer[] = VEHICLES.map((vehicle) => ({
  ...RACERS[vehicle.id],
  vehicle,
}));
