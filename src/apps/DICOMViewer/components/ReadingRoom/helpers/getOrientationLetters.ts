import { type Camera } from '../../../models/Camera';
import { V } from '../../../utils/math/Vector';

// Negative and positive directions of the LPS axes
const AXIS_LETTERS = ['RL', 'AP', 'FH'];

/** Sides of the patient at the edges of the view. */
export function getOrientationLetters(camera: Camera): {
  left: string;
  right: string;
  top: string;
} {
  const [x, y] = camera.getWorldBasis();

  return {
    left: getLetter(V(x).neg()),
    right: getLetter(x),
    top: getLetter(V(y).neg()),
  };
}

function getLetter(direction: number[]): string {
  const weights = [...direction].map(Math.abs);
  const axis = weights.indexOf(Math.max(...weights));
  return AXIS_LETTERS[axis][direction[axis] > 0 ? 1 : 0];
}
