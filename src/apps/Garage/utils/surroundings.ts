import { type Area } from './getView';

/**
 * What the pictures taken from the seat of a driver show of everything around,
 * from one side to the other and from bottom to top. The nose of the car is at
 * three quarters, and the whole one starts right behind the driver.
 */
export const WHOLE: Area = { height: 1, width: 1, x: 0.25, y: 0 };
/** Where one looks most: it is as sharp as a screen. */
export const FRONT: Area = { height: 0.46, width: 0.41, x: 0.565, y: 0.19 };
/** Around the steering wheel, which turns. */
export const WHEEL: Area = { height: 1 / 3, width: 1 / 6, x: 2 / 3, y: 0.139 };
