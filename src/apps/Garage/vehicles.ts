import hondaCabinUrl from './assets/honda-cabin.glb?url';
import hondaFrontUrl from './assets/honda-inside-front.webp';
import hondaInsideUrl from './assets/honda-inside.webp';
import hondaWheelLightUrl from './assets/honda-light-wheel.webp';
import hondaLightUrl from './assets/honda-light.webp';
import hondaShadeUrl from './assets/honda-shade.webp';
import hondaModelUrl from './assets/honda.glb?url';
import mazdaCabinUrl from './assets/mazda-cabin.glb?url';
import mazdaFrontUrl from './assets/mazda-inside-front.webp';
import mazdaInsideUrl from './assets/mazda-inside.webp';
import mazdaWheelLightUrl from './assets/mazda-light-wheel.webp';
import mazdaLightUrl from './assets/mazda-light.webp';
import mazdaShadeUrl from './assets/mazda-shade.webp';
import mazdaModelUrl from './assets/mazda.glb?url';
import triumphShadeUrl from './assets/triumph-shade.webp';
import triumphModelUrl from './assets/triumph.glb?url';
import yamahaShadeUrl from './assets/yamaha-shade.webp';
import yamahaModelUrl from './assets/yamaha.glb?url';
import { type Area } from './utils/getView';

/** The inside of a car. */
export type Cabin = {
  /** Of the driver, in metres: to the left, up and to the front. */
  eye: [number, number, number];
  /** What its driver sees in the garage: in front, then all around. */
  frontUrl: string;
  insideUrl: string;
  /** What the sky lights of the model, from the seat. */
  lightUrl: string;
  /** For the race. */
  modelUrl: string;
  wheelLightUrl: string;
};

/** A label and its value. */
export type Characteristic = [string, string];

/** Where a vehicle turns in front of the blackboard. */
export type Stand = {
  /** What it takes of the picture in all its turns. */
  area: Area;
  /** In radians. Its nose looks at us without any. */
  turn: number;
  /** In metres from the middle of the garage, to the right and towards us. */
  x: number;
  z: number;
};

export type Vehicle = {
  /** Only in the cars. */
  cabin?: Cabin;
  /** The two columns of the blackboard. */
  characteristics: [Characteristic[], Characteristic[]];
  id: string;
  /** The ones of its plate. */
  mainFigures: Characteristic[];
  modelUrl: string;
  name: string;
  /** Left and width in the picture of the garage. */
  place: [number, number];
  /** Of the project of CAD it comes from. */
  projectId: string;
  /** The light it leaves on the floor, seen from above. */
  shadeUrl: string;
  shortName: string;
  stand: Stand;
  year: number;
};

/** What the pictures of the light on the floor show, in metres. */
export const SHADE_SIZE: [number, number] = [3.4, 5.6];

const BIKE_STAND: Stand = {
  area: { height: 460, width: 660, x: 377, y: 540 },
  turn: 0.95,
  x: -1.2,
  z: 1.5,
};
const CAR_STAND: Stand = {
  area: { height: 450, width: 900, x: 368, y: 500 },
  turn: 0.9,
  x: -0.9,
  z: 0,
};

export const VEHICLES: Vehicle[] = [
  {
    cabin: {
      eye: [0.365, 1.27, -0.33],
      frontUrl: hondaFrontUrl,
      insideUrl: hondaInsideUrl,
      lightUrl: hondaLightUrl,
      modelUrl: hondaCabinUrl,
      wheelLightUrl: hondaWheelLightUrl,
    },
    characteristics: [
      [
        ['Motor', 'Electric'],
        ['Power', '154 hp'],
        ['Torque', '315 Nm'],
        ['0 to 100 km/h', '8.3 s'],
        ['Top speed', '145 km/h'],
      ],
      [
        ['Range', '222 km'],
        ['Battery', '35.5 kWh'],
        ['Weight', '1,595 kg'],
        ['Length', '3.89 m'],
        ['Drive', 'Rear'],
      ],
    ],
    id: 'honda-e',
    mainFigures: [
      ['Power', '154 hp'],
      ['0 to 100', '8.3 s'],
      ['Weight', '1,595 kg'],
    ],
    modelUrl: hondaModelUrl,
    name: 'Honda e',
    place: [420, 290],
    projectId: '65fe60a3-4a8d-4911-ab25-1fd98fc42a26',
    shadeUrl: hondaShadeUrl,
    shortName: 'Honda e',
    stand: CAR_STAND,
    year: 2020,
  },
  {
    cabin: {
      eye: [0.36, 1.03, -0.5],
      frontUrl: mazdaFrontUrl,
      insideUrl: mazdaInsideUrl,
      lightUrl: mazdaLightUrl,
      modelUrl: mazdaCabinUrl,
      wheelLightUrl: mazdaWheelLightUrl,
    },
    characteristics: [
      [
        ['Engine', '4 cylinders, 1.5 l'],
        ['Power', '131 hp at 7,000 rpm'],
        ['Torque', '150 Nm at 4,800 rpm'],
        ['0 to 100 km/h', '8.6 s'],
        ['Top speed', '203 km/h'],
      ],
      [
        ['Weight', '1,015 kg'],
        ['Length', '3.92 m'],
        ['Drive', 'Rear'],
        ['Seats', '2'],
        ['Roof', 'Folding'],
      ],
    ],
    id: 'mazda-mx-5',
    mainFigures: [
      ['Power', '131 hp'],
      ['0 to 100', '8.6 s'],
      ['Weight', '1,015 kg'],
    ],
    modelUrl: mazdaModelUrl,
    name: 'Mazda MX-5 RF',
    place: [712, 352],
    projectId: '57ff8550-bcf2-48ea-94dc-cc69ca03152e',
    shadeUrl: mazdaShadeUrl,
    shortName: 'MX-5 RF',
    stand: CAR_STAND,
    year: 2018,
  },
  {
    characteristics: [
      [
        ['Engine', '3 cylinders, 765 cm³'],
        ['Power', '118 hp at 12,000 rpm'],
        ['Torque', '77 Nm at 9,400 rpm'],
        ['Top speed', '230 km/h'],
        ['Bore × stroke', '78 × 53.4 mm'],
      ],
      [
        ['Weight', '166 kg dry'],
        ['Tank', '17.4 l'],
        ['Cooling', 'Liquid'],
        ['Seat', '825 mm'],
        ['Gears', '6'],
      ],
    ],
    id: 'triumph-street-triple',
    mainFigures: [
      ['Power', '118 hp'],
      ['Engine', '765 cm³'],
      ['Weight', '166 kg'],
    ],
    modelUrl: triumphModelUrl,
    name: 'Triumph Street Triple R',
    place: [1084, 256],
    projectId: '68754b82-8598-4620-81a7-9d0715ce3f74',
    shadeUrl: triumphShadeUrl,
    shortName: 'Street Triple',
    stand: BIKE_STAND,
    year: 2018,
  },
  {
    characteristics: [
      [
        ['Engine', '1 cylinder, 499 cm³'],
        ['Power', '27 hp at 5,900 rpm'],
        ['Torque', '39 Nm at 5,500 rpm'],
        ['Top speed', '132 km/h'],
        ['Bore × stroke', '87 × 84 mm'],
      ],
      [
        ['Weight', '139 kg dry'],
        ['Tank', '8.5 l'],
        ['Cooling', 'Air'],
        ['Start', 'With a kick'],
        ['Gears', '5'],
      ],
    ],
    id: 'yamaha-xt500',
    mainFigures: [
      ['Power', '27 hp'],
      ['Engine', '499 cm³'],
      ['Weight', '139 kg'],
    ],
    modelUrl: yamahaModelUrl,
    name: 'Yamaha XT500',
    place: [1360, 262],
    projectId: '9092cc02-6f5f-4a9c-99ec-228030347966',
    shadeUrl: yamahaShadeUrl,
    shortName: 'XT500',
    stand: BIKE_STAND,
    year: 1987,
  },
];
