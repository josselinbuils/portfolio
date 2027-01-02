/** In seconds, for a contact that trembles to be only one. */
const PATIENCE = 0.7;
/** In m/s, how much harder it has to become to be another shock. */
const SURGE = 2;

/** Of a vehicle with a barrier or with another vehicle, to tell a shock from what goes on after it. */
export class Contact {
  private lastSpeed = 0;
  private lastTime = -Infinity;

  /** Whether they still touch each other, with a time in seconds. */
  isOn(time: number): boolean {
    return time - this.lastTime < 0.1;
  }

  /** To call as long as they touch each other. Returns whether it is a new shock, with a speed in m/s. */
  touch(time: number, speed: number): boolean {
    const isShock =
      time - this.lastTime > PATIENCE || speed > this.lastSpeed + SURGE;

    this.lastSpeed = speed;
    this.lastTime = time;

    return isShock;
  }
}
