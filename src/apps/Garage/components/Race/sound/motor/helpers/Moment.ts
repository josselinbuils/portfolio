/**
 * What the parts of an engine share for one sample. It is always the same
 * object: numbers given from function to function would fill the memory.
 */
export type Moment = {
  /** Mean of what the cylinders have to burn, from 0 to 1. */
  charge: number;
  /** Of valves. */
  closings: number;
  hasFuel: boolean;
  /** A noise softened by the gas. */
  hiss: number;
  /** Whether the throttle is closed at a speed at which it burns badly. */
  isSlowing: boolean;
  /** From 0 to 1. */
  load: number;
  noise: number;
  /** How likely the exhaust is to burn what it gets. */
  pops: number;
  /** Of the pressure in all the cylinders, in bar. */
  rise: number;
  /** A noise made by the gas that goes out. */
  rush: number;
  /** In turns per minute. */
  speed: number;
  /** In cycles of two turns. */
  step: number;
  /** What all the pistons got, in bar.m³. */
  work: number;
};

export function createMoment(): Moment {
  return {
    charge: 0,
    closings: 0,
    hasFuel: true,
    hiss: 0,
    isSlowing: false,
    load: 0,
    noise: 0,
    pops: 0,
    rise: 0,
    rush: 0,
    speed: 0,
    step: 0,
    work: 0,
  };
}
