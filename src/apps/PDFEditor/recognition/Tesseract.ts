/** What is used of `tesseract.js-core`, which has no types. */
export type Tesseract = {
  FS: { writeFile: (path: string, content: Uint8Array) => void };
  TessBaseAPI: new () => TesseractAPI;
};

export type TesseractAPI = {
  FindLines: () => number;
  /** In radians. */
  GetGradient: () => number;
  GetIterator: () => TextIterator;
  /** Gives 0 when the languages are ready. */
  Init: (path: null, languages: string, mode: number) => number;
  /** Of all the words, from 0 to 100. */
  MeanTextConf: () => number;
  Recognize: (monitor: null) => number;
  /** Reads the file `/input`. Gives 0 when it is a picture. */
  SetImageFile: (orientation: number, angle: number) => number;
  SetSourceResolution: (dpi: number) => void;
  SetVariable: (name: string, value: string) => boolean;
};

export type TesseractOptions = {
  print: (text: string) => void;
  printErr: (text: string) => void;
  /** From 0 to 100. */
  TesseractProgress: (percent: number) => void;
  wasmBinary: Uint8Array;
};

export type TextIterator = {
  getBaseline: (level: number) => WordPlace['baseline'];
  getBoundingBox: (level: number) => WordPlace['box'];
  getRowAttributes: () => WordPlace['row'];
  GetUTF8Text: (level: number) => string;
  /** Whether it is the last word of the line, for instance. */
  IsAtFinalElement: (level: number, element: number) => boolean;
  /** Gives false after the last one. */
  Next: (level: number) => boolean;
};

/** In pixels of the picture. */
export type WordPlace = {
  baseline: Corners & { has_baseline: boolean };
  box: Corners;
  /** Distances to the baseline, upwards. The height is the one of the whole row. */
  row: { ascenders: number; descenders: number; row_height: number };
};

type Corners = { x0: number; x1: number; y0: number; y1: number };
