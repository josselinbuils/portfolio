import { type Point3 } from '../../../types/Feature';

/** Square light, that is as large as its size at a distance of one. */
export type Lamp = { direction: Point3; power: number; size: number };

export type Studio = {
  /** Of the light that comes from everywhere. */
  ambient: number;
  exposure: number;
  /** Of the lamp that faces the camera. */
  fill: number;
  /** Nothing is under the model when there is none. */
  floor?: { color: string; isWood?: boolean; roughness: number };
  /** Of the lamp behind the camera. */
  key: number;
};

export type StudioId = 'black' | 'none' | 'white' | 'wood';

const WHITE = { ambient: 0.42, exposure: 0.62, fill: 1.1, key: 8 };

export const STUDIOS: Record<StudioId, Studio> = {
  black: {
    ambient: 0.12,
    exposure: 0.95,
    fill: 2.4,
    floor: { color: '#1b1b1c', roughness: 0.24 },
    key: 11,
  },
  none: WHITE,
  white: { ...WHITE, floor: { color: '#e6e8ec', roughness: 0.6 } },
  wood: {
    ambient: 0.4,
    exposure: 0.8,
    fill: 1,
    floor: { color: 'white', isWood: true, roughness: 0.42 },
    key: 9,
  },
};

/** A large one above on the left, a lower one on the right, a small one behind. */
export function getLamps({ fill, key }: Studio): Lamp[] {
  return [
    { direction: [-0.55, 0.8, 0.45], power: key, size: 0.5 },
    { direction: [0.95, 0.35, 0.35], power: fill, size: 0.38 },
    { direction: [0.35, 0.55, -0.9], power: key * 0.55, size: 0.25 },
  ];
}
