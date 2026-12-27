import { createDocument } from '../../core/createDocument';
import {
  type DocumentHandle,
  type PageObjectHandle,
  type Pointer,
} from '../../core/handles';
import { type Pdfium } from '../../core/loadPdfium';

/** The letters of a text object, `positions` being along its line, in its own space. */
export type TextCodes = {
  codes: number[];
  positions: number[];
};

/**
 * PDFium has no function that gives the codes of a text, nor one that copies an
 * object: both are done in its memory. These are the places of what is needed,
 * in bytes from the start of an object, and only for this version of the wasm:
 * `checkObjectMemory` has to be called before.
 */
const OFFSETS = {
  /** Vectors, that start with the addresses of their first element and of their end. */
  codes: 80,
  positions: 104,
  /** Pointers to what the objects share, that count the objects using them. */
  shared: { clip: 4, color: 12, general: 20, line: 8, marks: 40, text: 16 },
  /** Index of the stream of the page that the object is written in. */
  stream: 48,
};

/** Of an object that is in no stream yet. */
export const NO_STREAM = -1;
/** Of what the objects share, how many use it. */
const COUNT_OFFSET = 4;
/** In the shared colours, blue being first. */
const FILL_OFFSET = 8;
const STROKE_OFFSET = 12;
const PATTERN_COLOR = 0xffffffff;
/** Of a drawing repeated like tiles, but also of a usual grey. */
const TILES_COLOR = 0x00bfbfbf;

const checkedEngines = new WeakSet<Pdfium>();

/** Fails with another version of the wasm that would keep its objects in another way. */
export function checkObjectMemory(pdfium: Pdfium): void {
  if (checkedEngines.has(pdfium)) {
    return;
  }
  const { close, handle: document } = createDocument(pdfium);

  pdfium.withMemory((allocator) => {
    const font = pdfium.FPDFText_LoadStandardFont(
      document,
      allocator.utf8('Helvetica'),
    );
    const create = () => pdfium.FPDFPageObj_CreateTextObj(document, font, 7);
    const source = create();
    const copy = create();
    const color = allocator.empty(16);
    const size = allocator.empty(4);

    pdfium.FPDFPageObj_SetFillColor(source, 10, 20, 30, 255);
    pdfium.FPDFPageObj_AddMark(source, allocator.utf8('Mark'));
    pdfium.FPDFTextObj_SetTextRenderMode(source, 1);
    pdfium.FPDFText_SetCharcodes(source, allocator.ints([65, 66, 67]), 3);
    pdfium.FPDFText_SetPositions(source, allocator.floats([50, 25]), 2);
    copyLook(pdfium, source, copy);
    pdfium.FPDFPageObj_GetFillColor(
      copy,
      color,
      color + 4,
      color + 8,
      color + 12,
    );
    pdfium.FPDFTextObj_GetFontSize(copy, size);
    const { codes, positions } = readTextCodes(pdfium, source);
    const colors = pdfium.readInts(source + OFFSETS.shared.color, 1)[0];
    const values = [
      ...codes,
      ...positions,
      ...pdfium.readInts(color, 3),
      ...pdfium.readInts(colors + FILL_OFFSET, 2),
      ...pdfium.readFloats(size, 1),
      pdfium.FPDFPageObj_CountMarks(copy),
      pdfium.FPDFTextObj_GetTextRenderMode(copy),
      readStream(pdfium, copy),
    ];

    if (
      values.join() !== `65,66,67,0,50,25,10,20,30,1971210,0,7,1,1,${NO_STREAM}`
    ) {
      throw new TypeError(
        `The memory of the objects changed: ${values.join()}`,
      );
    }
    pdfium.FPDFPageObj_Destroy(copy);
    pdfium.FPDFPageObj_Destroy(source);
  });
  close();
  checkedEngines.add(pdfium);
}

/**
 * Gives an object just created the colours, the lines, the clip, the
 * transparency, the marks and the font of another one, except what is left out.
 */
export function copyLook(
  pdfium: Pdfium,
  source: PageObjectHandle,
  target: PageObjectHandle,
  leftOut: ReadonlySet<string> = new Set(),
): void {
  const view = pdfium.getView();

  for (const [name, offset] of Object.entries(OFFSETS.shared)) {
    if (leftOut.has(name)) {
      continue;
    }
    const shared = view.getUint32(source + offset, true);

    if (shared !== 0) {
      const count = shared + COUNT_OFFSET;
      view.setUint32(count, view.getUint32(count, true) + 1, true);
    }
    view.setUint32(target + offset, shared, true);
  }
}

/** Whether an object is painted with a pattern or a gradient, that would not move with it. */
export function hasPattern(
  pdfium: Pdfium,
  document: DocumentHandle,
  object: PageObjectHandle,
): boolean {
  return (
    readColors(pdfium, object).includes(PATTERN_COLOR) ||
    hasTiles(pdfium, document, object)
  );
}

/** Whether an object is painted with a drawing repeated like tiles. */
export function hasTiles(
  pdfium: Pdfium,
  document: DocumentHandle,
  object: PageObjectHandle,
): boolean {
  return (
    readColors(pdfium, object).some((color) =>
      [PATTERN_COLOR, TILES_COLOR].includes(color),
    ) &&
    [
      pdfium.FPDFPageObj_GetRenderedFillPattern,
      pdfium.FPDFPageObj_GetRenderedStrokePattern,
    ].some((draw) => {
      const tile = draw(document, object);

      if (tile) {
        pdfium.FPDFBitmap_Destroy(tile);
      }
      return Boolean(tile);
    })
  );
}

export function readStream(pdfium: Pdfium, object: PageObjectHandle): number {
  return pdfium.readInts(object + OFFSETS.stream, 1)[0];
}

export function readTextCodes(
  pdfium: Pdfium,
  object: PageObjectHandle,
): TextCodes {
  const codes = readVector(pdfium, object + OFFSETS.codes);
  const positions = readVector(pdfium, object + OFFSETS.positions);

  return {
    codes: pdfium.readInts(codes.start, codes.length).map((code) => code >>> 0),
    positions: pdfium.readFloats(positions.start, positions.length),
  };
}

export function writeStream(
  pdfium: Pdfium,
  object: PageObjectHandle,
  stream: number,
): void {
  pdfium.getView().setInt32(object + OFFSETS.stream, stream, true);
}

/** The ones that fill an object and draw its lines, if it has some. */
function readColors(pdfium: Pdfium, object: PageObjectHandle): number[] {
  const view = pdfium.getView();
  const colors = view.getUint32(object + OFFSETS.shared.color, true);

  return colors === 0
    ? []
    : [FILL_OFFSET, STROKE_OFFSET].map((offset) =>
        view.getUint32(colors + offset, true),
      );
}

function readVector(
  pdfium: Pdfium,
  pointer: Pointer,
): { length: number; start: Pointer } {
  const [start, end] = pdfium.readInts(pointer, 2);

  return { length: (end - start) / 4, start };
}
