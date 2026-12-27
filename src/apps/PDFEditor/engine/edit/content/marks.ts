import { type PageObjectHandle } from '../../core/handles';
import { type Pdfium } from '../../core/loadPdfium';
import { type MarkHandle } from '../editFunctions';
import { type PageContent } from './PageContent';

/** Text that a file gives for what is drawn, and that is read instead of it. */
const ACTUAL_TEXT = 'ActualText';
/** All the keys whose text describes what is drawn. */
const TEXT_KEYS = [ACTUAL_TEXT, 'Alt', 'E'];
/** Links what is drawn to the structure of the document. */
const CONTENT_ID = 'MCID';
const LAYER = 'OC';
const MAX_NAME_SIZE = 256;

export function addMark(
  { engine, pdfium }: PageContent,
  object: PageObjectHandle,
  name: string,
  values: Record<string, number>,
): void {
  pdfium.withMemory((allocator) => {
    const mark = pdfium.FPDFPageObj_AddMark(object, allocator.utf8(name));

    for (const [key, value] of Object.entries(values)) {
      pdfium.FPDFPageObjMark_SetIntParam(
        engine.document.handle,
        object,
        mark,
        allocator.utf8(key),
        value,
      );
    }
  });
}

/** Out of the form that draws them, objects would leave its layers: only the form knows them. */
export function checkLayers(pdfium: Pdfium, objects: PageObjectHandle[]): void {
  if (
    objects.some((object) =>
      readMarks(pdfium, object).some(
        (mark) => getMarkName(pdfium, mark) === LAYER,
      ),
    )
  ) {
    throw new Error(
      'This is on a layer of a drawing of the page and cannot be changed.',
    );
  }
}

/** Marks a new object as another one is, except for the text that is no longer the right one. */
export function copyMarksWithoutText(
  content: PageContent,
  source: PageObjectHandle,
  target: PageObjectHandle,
): void {
  const { pdfium } = content;

  readMarks(pdfium, source).forEach((mark) => {
    const name = getMarkName(pdfium, mark);
    const id = getMarkValue(pdfium, mark, CONTENT_ID);

    if (name === LAYER) {
      throw new Error('This text is on a layer and cannot be changed.');
    }
    if (id !== undefined || !hasText(pdfium, mark)) {
      addMark(content, target, name, id === undefined ? {} : { MCID: id });
    }
  });
}

export function getMarkName(pdfium: Pdfium, mark: MarkHandle): string {
  return pdfium.withMemory((allocator) => {
    const name = allocator.empty(MAX_NAME_SIZE);
    const size = allocator.empty(4);

    pdfium.FPDFPageObjMark_GetName(mark, name, MAX_NAME_SIZE, size);
    // With the zero that ends it
    const length = Math.max(0, pdfium.readInts(size, 1)[0] - 2);

    return new TextDecoder('utf-16le').decode(pdfium.readBytes(name, length));
  });
}

export function getMarkValue(
  pdfium: Pdfium,
  mark: MarkHandle,
  key: string,
): number | undefined {
  return pdfium.withMemory((allocator) => {
    const value = allocator.empty(4);

    return pdfium.FPDFPageObjMark_GetParamIntValue(
      mark,
      allocator.utf8(key),
      value,
    ) === 1
      ? pdfium.readInts(value, 1)[0]
      : undefined;
  });
}

/** Whether the file gives another text for what an object draws. */
export function hasActualText(
  pdfium: Pdfium,
  object: PageObjectHandle,
): boolean {
  return readMarks(pdfium, object).some((mark) => hasText(pdfium, mark));
}

export function readMarks(
  pdfium: Pdfium,
  object: PageObjectHandle,
): MarkHandle[] {
  return Array.from(
    { length: pdfium.FPDFPageObj_CountMarks(object) },
    (_, index) => pdfium.FPDFPageObj_GetMark(object, index),
  );
}

/** Removes the marks that describe an object with such a text. */
export function removeMarks(
  pdfium: Pdfium,
  object: PageObjectHandle,
  isRemoved: (text: string) => boolean,
): void {
  readMarks(pdfium, object)
    .filter((mark) =>
      TEXT_KEYS.some((key) => isRemoved(getMarkText(pdfium, mark, key))),
    )
    .forEach((mark) => pdfium.FPDFPageObj_RemoveMark(object, mark));
}

function getMarkText(pdfium: Pdfium, mark: MarkHandle, key: string): string {
  return pdfium.withMemory((allocator) => {
    const name = allocator.utf8(key);
    const sizePointer = allocator.empty(4);

    return pdfium.readText('utf-16le', (buffer, size) => {
      pdfium.FPDFPageObjMark_GetParamStringValue(
        mark,
        name,
        buffer,
        size,
        sizePointer,
      );
      return pdfium.readInts(sizePointer, 1)[0];
    });
  });
}

function hasText(pdfium: Pdfium, mark: MarkHandle): boolean {
  return pdfium.withMemory(
    (allocator) =>
      pdfium.FPDFPageObjMark_GetParamValueType(
        mark,
        allocator.utf8(ACTUAL_TEXT),
      ) !== 0,
  );
}
