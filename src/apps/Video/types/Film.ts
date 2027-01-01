import { type MediaId } from './Media';

export type Clip = {
  /** In seconds of its media, as `start`. */
  end: number;
  /** In seconds, over the end of the previous clip. 0 without any transition. */
  fade: number;
  id: number;
  mediaId: MediaId;
  speed: number;
  start: number;
  /** Percentage. */
  volume: number;
  /** Point of the picture shown in the middle, from 0 to 1. */
  x: number;
  y: number;
  /** The picture fills the frame at 1. */
  zoom: number;
};

/** What can be undone. The times are in seconds. */
export type Film = {
  clips: Clip[];
  music?: Music;
  name: string;
  ratio: Ratio;
  texts: FilmText[];
};

export type FilmText = {
  at: number;
  id: number;
  length: number;
  size: TextSize;
  text: string;
  /** Middle of the text in the frame, from 0 to 1. */
  x: number;
  y: number;
};

export type Music = {
  fadeIn: number;
  fadeOut: number;
  mediaId: MediaId;
  /** Percentage. */
  volume: number;
};

export type Ratio = '1:1' | '9:16' | '16:9';

export type TextSize = 'L' | 'M' | 'S';
