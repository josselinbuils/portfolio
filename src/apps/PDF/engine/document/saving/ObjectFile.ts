import { toLatin1 } from './latin1';
import {
  parsePDFValue,
  type PDFDictionary,
  PDFReference,
  type PDFValue,
} from './parsePDFValue';

type Range = { end: number; start: number };

/** The lines of the table of the objects all have this size. */
const ENTRY_SIZE = 20;
const FIRST_CHUNK_SIZE = 2 ** 14;
const OBJECT_END = '\r\nendobj\r\n';
const STREAM_END = '\r\nendstream';
const STREAM_START = 'stream\r\n';

/**
 * The objects of a file that PDFium has just written whole, which always has
 * the same simple layout, to change what it has no function for. The texts are
 * kept as they are written: those of an encrypted file stay right as long as
 * they stay in the same object.
 */
export class ObjectFile {
  /** What comes before the first object. */
  readonly header: Uint8Array;

  readonly trailer: PDFDictionary;

  private nextNumber: number;

  private readonly ranges = new Map<number, Range>();

  private readonly streams = new Map<number, Uint8Array>();

  private readonly values = new Map<number, PDFValue>();

  constructor(private readonly bytes: Uint8Array) {
    const tableStart = Number(
      /startxref\s+(\d+)\s+%%EOF/.exec(toLatin1(bytes.subarray(-64)))?.[1],
    );
    const [tableHeader, count] =
      /^xref\r\n0 (\d+)\r\n/.exec(this.read(tableStart, tableStart + 32)) ?? [];

    if (!tableHeader) {
      throw new TypeError('PDFium did not write this file.');
    }
    const entriesStart = tableStart + tableHeader.length;
    const starts: [number: number, start: number][] = [];
    this.nextNumber = Number(count);

    for (let number = 0; number < this.nextNumber; number++) {
      const start = entriesStart + number * ENTRY_SIZE;
      const entry = this.read(start, start + ENTRY_SIZE);

      if (entry.includes('n')) {
        starts.push([number, Number(entry.slice(0, 10))]);
      }
    }
    starts
      .sort(([, startA], [, startB]) => startA - startB)
      .forEach(([number, start], index) => {
        const objectHeader = `${number} 0 obj\r\n`;
        const nextStart = starts[index + 1]?.[1] ?? tableStart;

        if (this.read(start, start + objectHeader.length) !== objectHeader) {
          throw new TypeError(`Object ${number} is not where it should be.`);
        }
        this.ranges.set(number, {
          end: nextStart - OBJECT_END.length,
          start: start + objectHeader.length,
        });
      });
    this.header = bytes.subarray(0, starts[0]?.[1]);
    this.trailer = parsePDFValue(
      this.read(
        entriesStart + this.nextNumber * ENTRY_SIZE + 'trailer\r\n'.length,
        bytes.length,
      ),
    ).value as PDFDictionary;
  }

  /** With data, the value is the dictionary of a stream. */
  add(value: PDFValue, data?: Uint8Array): PDFReference {
    const number = this.nextNumber++;

    this.set(number, value, data);
    return new PDFReference(number);
  }

  /** The object itself, to be changed in place. The one of a stream is its dictionary. */
  get(number: number): PDFValue | undefined {
    const range = this.ranges.get(number);

    if (range && !this.values.has(number)) {
      this.readObject(number, range);
    }
    return this.values.get(number);
  }

  getArray(value?: PDFValue): PDFValue[] | undefined {
    const resolvedValue = this.resolve(value);
    return Array.isArray(resolvedValue) ? resolvedValue : undefined;
  }

  getDictionary(value?: PDFValue): PDFDictionary | undefined {
    const resolvedValue = this.resolve(value);
    return resolvedValue instanceof Map ? resolvedValue : undefined;
  }

  /** The text of an object that is not a stream and that was not read, hence not changed. */
  getSource(number: number): string | undefined {
    const range = this.ranges.get(number);

    return range && !this.values.has(number) && !this.isStream(range)
      ? this.read(range.start, range.end)
      : undefined;
  }

  /** The data of the object if it is a stream, as stored: compressed, encrypted. */
  getStream(number: number): Uint8Array | undefined {
    const range = this.ranges.get(number);

    if (range && this.isStream(range)) {
      this.get(number);
    }
    return this.streams.get(number);
  }

  /** What still refers to it gives nothing. */
  remove(number: number): void {
    this.ranges.delete(number);
    this.streams.delete(number);
    this.values.delete(number);
  }

  /** The object that a reference gives, or the value itself. */
  resolve(value?: PDFValue): PDFValue | undefined {
    const resolvedValue =
      value instanceof PDFReference ? this.get(value.number) : value;

    return resolvedValue === 'null' ? undefined : resolvedValue;
  }

  /** With data, the value is the dictionary of a stream. */
  set(number: number, value: PDFValue, data?: Uint8Array): void {
    this.values.set(number, value);

    if (data) {
      (value as PDFDictionary).set('Length', String(data.length));
      this.streams.set(number, data);
    }
  }

  private isStream({ end }: Range): boolean {
    return this.read(end - STREAM_END.length, end) === STREAM_END;
  }

  private read(start: number, end: number): string {
    return toLatin1(this.bytes.subarray(start, end));
  }

  private readObject(number: number, range: Range): void {
    const { end, start } = range;

    if (!this.isStream(range)) {
      this.values.set(number, parsePDFValue(this.read(start, end)).value);
      return;
    }
    for (let size = FIRST_CHUNK_SIZE; ; size *= 4) {
      const text = this.read(start, Math.min(end, start + size));
      const { position, value } = parsePDFValue(text);

      if (text.startsWith(STREAM_START, position)) {
        const dictionary = value as PDFDictionary;
        const dataStart = start + position + STREAM_START.length;
        const dataEnd = dataStart + Number(dictionary.get('Length'));

        this.streams.set(number, this.bytes.subarray(dataStart, dataEnd));
        this.values.set(number, dictionary);
        return;
      }
      if (start + size >= end) {
        throw new TypeError(`Object ${number} cannot be read.`);
      }
    }
  }
}
