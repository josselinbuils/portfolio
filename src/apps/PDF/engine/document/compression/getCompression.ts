import { type Engine } from '../../core/Engine';
import { type PDFDocument } from '../../core/PDFDocument';
import { Compression } from './Compression';
import { encodeJpeg } from './encodeJpeg';

const compressions = new WeakMap<PDFDocument, Compression>();

/** The one of the open document. */
export function getCompression(engine: Engine): Compression {
  const compression =
    compressions.get(engine.document) ?? new Compression(engine, encodeJpeg);

  compressions.set(engine.document, compression);
  return compression;
}
