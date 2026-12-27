import { type Frame } from '../../../types/Geometry';
import {
  getFrameMatrix,
  invert,
  type Matrix,
  multiply,
} from '../../core/geometry';
import { type PageObjectHandle } from '../../core/handles';
import { type PageContent } from '../content/PageContent';
import { getOrientationMatrix } from './helpers/getOrientationMatrix';
import { readPixelSize } from './readPixelSize';

const MAX_PIXELS = 100_000_000;

/**
 * Creates a picture that is not in the page yet, upright in its frame. On
 * demand it keeps its proportions, in the middle of it.
 */
export async function createPicture(
  content: PageContent,
  file: Blob,
  frame: Frame,
  areProportionsKept = false,
): Promise<PageObjectHandle> {
  const { engine, page, pdfium } = content;
  const data = new Uint8Array(await file.arrayBuffer());
  const isPng = data[0] === 0x89 && data[1] === 0x50;
  const isJpeg = data[0] === 0xff && data[1] === 0xd8;

  if (!isPng && !isJpeg) {
    throw new Error('Only PNG and JPEG pictures can be added.');
  }
  const picture = pdfium.FPDFPageObj_NewImageObj(engine.document.handle);
  const setData = isPng
    ? pdfium.EPDFImageObj_SetPng
    : pdfium.EPDFImageObj_SetJpeg;

  pdfium.withMemory((allocator) =>
    setData(0, 0, picture, allocator.bytes(data), data.length),
  );
  const { pixelHeight, pixelWidth } = readPixelSize(content, picture);

  if (pixelHeight === 0 || pixelWidth === 0) {
    pdfium.FPDFPageObj_Destroy(picture);
    throw new Error('This picture is damaged and cannot be read.');
  }
  // Drawing it would fill the memory, and lose the document
  if (pixelHeight * pixelWidth > MAX_PIXELS) {
    pdfium.FPDFPageObj_Destroy(picture);
    throw new Error('This picture is too large to be added.');
  }
  const orientation = isJpeg ? getOrientationMatrix(data) : undefined;
  const isOnItsSide = orientation?.[0] === 0;
  const matrix = getPictureMatrix(
    areProportionsKept
      ? fit(
          frame,
          isOnItsSide ? pixelHeight / pixelWidth : pixelWidth / pixelHeight,
        )
      : getFrameMatrix(frame),
    orientation,
  );

  pdfium.withMemory((allocator) =>
    pdfium.FPDFPageObj_SetMatrix(
      picture,
      allocator.floats(multiply(matrix, invert(page.matrix))),
    ),
  );
  return picture;
}

/** From the square from 0, 0 to 1, 1 to the largest place with these proportions in the middle of a frame. */
function fit(frame: Frame, proportions: number): Matrix {
  const ratio = proportions / (frame.width / frame.height);
  const width = Math.min(1, ratio);
  const height = Math.min(1, 1 / ratio);

  return multiply(
    [width, 0, 0, height, (1 - width) / 2, (1 - height) / 2],
    getFrameMatrix(frame),
  );
}

/** PDFium draws a picture with its bottom left corner at 0, 0. */
function getPictureMatrix(
  matrix: Matrix,
  orientation: Matrix = [1, 0, 0, 1, 0, 0],
): Matrix {
  return multiply(multiply([1, 0, 0, -1, 0, 1], orientation), matrix);
}
