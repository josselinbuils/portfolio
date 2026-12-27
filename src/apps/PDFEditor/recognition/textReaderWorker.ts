import {
  DownloadError,
  getDownloadBytes,
  loadFile,
} from '@/apps/shared/utils/loadFile';
import { noop } from '@/platform/utils/noop';

import { invert, type Matrix, multiply } from '../engine/core/geometry';
import { type RecognizedWord } from '../types/Text';
import { getWordFrame } from './helpers/getWordFrame';
import { ENGINE_FILES, LANGUAGE_FILES } from './recognitionFiles';
import {
  type Tesseract,
  type TesseractAPI,
  type TesseractOptions,
} from './Tesseract';

/** Loads the engine when there is no picture. */
export type TextReaderRequest = {
  picture?: ImageBitmap;
  /** In pixels of the picture per point of the page. */
  scale?: number;
};

export type TextReaderResponse =
  { error: string } | { progress: number } | { words: RecognizedWord[] };

type ReadPicture = { confidence: number; words: RecognizedWord[] };

const CACHE = 'pdf-editor-recognition';
/** Always read, with those of the browser: Tesseract chooses for each word. */
const MAIN_LANGUAGES = ['en', 'fr'];

const MODE_NEURAL = 1;
const LEVEL_LINE = 2;
const LEVEL_WORD = 3;
const VARIABLES = {
  /** Finds the columns and the paragraphs. */
  tessedit_pageseg_mode: '3',
  /** Compares each pixel with the ones around it, for the scans with a shadow. */
  thresholding_method: '2',
};
/** Only tells Tesseract which sizes of letters to expect: the small ones are missed with more. */
const DPI = 150;

/** The orientation that a photo gives of itself, in EXIF. */
const UPRIGHT = 1;

/** In degrees, below which Tesseract reads the lines as well. */
const MIN_SKEW = 0.3;
/** From 0 to 100: about 90 for a good scan, and 45 for one that is read upside down. */
const GOOD_CONFIDENCE = 70;
/** Below it, the words mean nothing. */
const MIN_CONFIDENCE = 50;

let api: TesseractAPI;
/** The pages of a document are often all scanned the same way. */
let isUpsideDown = false;
let tesseract: Tesseract;

self.addEventListener(
  'message',
  ({ data }: MessageEvent<TextReaderRequest>) => void answer(data),
);

async function answer({
  picture,
  scale = 1,
}: TextReaderRequest): Promise<void> {
  try {
    if (!picture) {
      await load();
    }
    respond({ words: picture ? read(picture, scale) : [] });
  } catch (error) {
    if (!(error instanceof DownloadError)) {
      console.error(error);
    }
    respond({
      error:
        error instanceof DownloadError
          ? 'The text recognition could not be downloaded. Check your connection.'
          : 'The text of this page could not be read.',
    });
  }
}

async function load(): Promise<void> {
  const languages = new Set([
    ...MAIN_LANGUAGES,
    ...navigator.languages.map((language) => language.split('-')[0]),
  ]);
  const languageFiles = [...languages].flatMap(
    (language) => LANGUAGE_FILES[language] ?? [],
  );
  const files = [ENGINE_FILES.code, ENGINE_FILES.wasm, ...languageFiles];
  const size = files.reduce((sum, file) => sum + getDownloadBytes(file), 0);
  let loadedSize = 0;

  const [code, wasmBinary, ...contents] = await Promise.all(
    files.map((file) =>
      loadFile(file, CACHE, (bytes) => {
        loadedSize += bytes;
        respond({ progress: loadedSize / size });
      }),
    ),
  );
  // It is a script, that a module cannot load as it is
  const url = URL.createObjectURL(
    new Blob([code, '\nexport default TesseractCore;'], {
      type: 'text/javascript',
    }),
  );
  const { default: start } = (await import(/* @vite-ignore */ url)) as {
    default: (options: TesseractOptions) => Promise<Tesseract>;
  };

  URL.revokeObjectURL(url);
  tesseract = await start({
    print: noop,
    printErr: noop,
    TesseractProgress: (percent) => respond({ progress: percent / 100 }),
    wasmBinary,
  });
  languageFiles.forEach(({ name }, index) =>
    tesseract.FS.writeFile(`${name}.traineddata`, contents[index]),
  );
  api = new tesseract.TessBaseAPI();

  if (
    api.Init(
      null,
      languageFiles.map(({ name }) => name).join('+'),
      MODE_NEURAL,
    ) !== 0
  ) {
    throw new TypeError('The languages could not be loaded.');
  }
  Object.entries(VARIABLES).forEach(([name, value]) =>
    api.SetVariable(name, value),
  );
}

/** Tesseract reads by itself the pages turned to the right. */
function read(picture: ImageBitmap, scale: number): RecognizedWord[] {
  let result = readTurned(picture, scale, isUpsideDown);

  if (result.confidence < GOOD_CONFIDENCE) {
    const otherResult = readTurned(picture, scale, !isUpsideDown);

    if (otherResult.confidence > result.confidence) {
      isUpsideDown = !isUpsideDown;
      result = otherResult;
    }
  }
  picture.close();
  return result.confidence < MIN_CONFIDENCE ? [] : result.words;
}

function readTurned(
  picture: ImageBitmap,
  scale: number,
  isTurned: boolean,
): ReadPicture {
  const angle = isTurned ? 180 : 0;
  let matrix = setPicture(picture, angle);

  api.FindLines();
  const skew = (api.GetGradient() * 180) / Math.PI;

  if (Math.abs(skew) >= MIN_SKEW) {
    matrix = setPicture(picture, angle + skew);
  }
  api.Recognize(null);

  return {
    confidence: api.MeanTextConf(),
    words: readWords(
      multiply(invert(matrix), [1 / scale, 0, 0, 1 / scale, 0, 0]),
    ),
  };
}

/** `matrix` goes from the picture that was read to the page. */
function readWords(matrix: Matrix): RecognizedWord[] {
  const iterator = api.GetIterator();
  const words: RecognizedWord[] = [];

  do {
    const text = iterator.GetUTF8Text(LEVEL_WORD).trim();

    if (text !== '') {
      words.push({
        frame: getWordFrame(
          {
            baseline: iterator.getBaseline(LEVEL_WORD),
            box: iterator.getBoundingBox(LEVEL_WORD),
            row: iterator.getRowAttributes(),
          },
          matrix,
        ),
        text: iterator.IsAtFinalElement(LEVEL_LINE, LEVEL_WORD)
          ? text
          : `${text} `,
      });
    }
  } while (iterator.Next(LEVEL_WORD));

  return words;
}

function respond(response: TextReaderResponse): void {
  self.postMessage(response);
}

/** Gives the picture to Tesseract, turned clockwise by an angle in degrees, and what turns its points the same way. */
function setPicture(picture: ImageBitmap, angle: number): Matrix {
  const cos = Math.cos((angle * Math.PI) / 180);
  const sin = Math.sin((angle * Math.PI) / 180);
  const { height, width } = picture;
  const canvas = new OffscreenCanvas(
    Math.round(Math.abs(width * cos) + Math.abs(height * sin)),
    Math.round(Math.abs(width * sin) + Math.abs(height * cos)),
  );
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  const matrix = multiply(
    multiply(
      [1, 0, 0, 1, -width / 2, -height / 2],
      [cos, sin, -sin, cos, 0, 0],
    ),
    [1, 0, 0, 1, canvas.width / 2, canvas.height / 2],
  );

  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.setTransform(...matrix);
  context.drawImage(picture, 0, 0);

  tesseract.FS.writeFile(
    '/input',
    toGrayFile(context.getImageData(0, 0, canvas.width, canvas.height)),
  );
  if (api.SetImageFile(UPRIGHT, 0) !== 0) {
    throw new TypeError('The picture could not be given to Tesseract.');
  }
  api.SetSourceResolution(DPI);
  return matrix;
}

/** A picture in the simplest format that Tesseract opens, PGM. */
function toGrayFile({ data, height, width }: ImageData): Uint8Array {
  const header = new TextEncoder().encode(`P5 ${width} ${height} 255\n`);
  const file = new Uint8Array(header.length + width * height);

  file.set(header);

  for (let source = 0, target = header.length; source < data.length;) {
    file[target++] =
      data[source] * 0.299 +
      data[source + 1] * 0.587 +
      data[source + 2] * 0.114;
    source += 4;
  }
  return file;
}
