import { SEA_SIZE } from '../../constants';

export const CELL_SIZE = 20;
export const GRID_SIZE = CELL_SIZE * SEA_SIZE;

/** Space for the coordinates, on the left and above the cells. */
export const AXIS_SIZE = 12;
export const TITLE_HEIGHT = 16;

const GAP = 8;

export const RADAR_X = AXIS_SIZE + GRID_SIZE + GAP;

export const BOARD_HEIGHT = TITLE_HEIGHT + AXIS_SIZE + GRID_SIZE + 4;
export const BOARD_WIDTH = RADAR_X + AXIS_SIZE + GRID_SIZE + 4;
