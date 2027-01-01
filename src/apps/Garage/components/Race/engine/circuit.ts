import { Track } from './Track';

/** Seen from above, in metres. The line is at the first corner, the garage next to it. */
export const CIRCUIT = new Track([
  [-20, 0],
  [60, 0],
  [130, 6],
  [182, 42],
  [184, 100],
  [145, 136],
  [92, 124],
  [45, 92],
  [2, 104],
  [-12, 150],
  [28, 182],
  [86, 190],
  [126, 200],
  [134, 224],
  [110, 240],
  [44, 246],
  [-28, 272],
  [-82, 252],
  [-100, 200],
  [-88, 146],
  [-122, 98],
  [-190, 104],
  [-238, 70],
  [-230, 18],
  [-178, -2],
  [-100, 0],
]);

/** From the middle of the road to its edge. */
export const ROAD_HALF_WIDTH = 5.5;
/** From the middle of the road to the barriers. */
export const BARRIER_OFFSET = 13;
