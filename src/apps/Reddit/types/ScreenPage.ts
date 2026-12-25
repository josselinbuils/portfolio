import { type RedditImage } from '../interfaces/RedditPost';
import { type ColorName } from '../palettes';
import { type TerminalAction } from './Terminal';

/** Positions and sizes are in cells of the screen. */
export type ScreenButton = {
  action: TerminalAction;
  height: number;
  /** Placed from the corner of the button. */
  texts: ScreenText[];
  width: number;
  x: number;
  y: number;
};

export type ScreenPage = {
  buttons: ScreenButton[];
  field?: { length: number; x: number; y: number };
  phone?: { x: number; y: number };
  photo?: { alt: string; height: number; url: string; y: number };
  picture?: {
    alt: string;
    columns: number;
    image: RedditImage;
    rows: number;
    x: number;
    y: number;
  };
  texts: ScreenText[];
};

export type ScreenText = {
  background?: ColorName;
  color?: ColorName;
  isBlinking?: boolean;
  isHeading?: boolean;
  size?: 'double' | 'tall';
  /** Can hold several lines. */
  text: string;
  /** Width of the background, the one of the text by default. */
  width?: number;
  x: number;
  y: number;
};
