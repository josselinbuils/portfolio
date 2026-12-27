import { getUsedNumbers } from './getUsedNumbers';
import { fromLatin1 } from './latin1';
import { type ObjectFile } from './ObjectFile';
import { type PDFValue, writePDFValue } from './parsePDFValue';

/** Objects that are compressed together. */
const GROUP_SIZE = 200;
const ENTRY_SIZE = 7;

export async function deflate(
  data: Uint8Array,
): Promise<Uint8Array<ArrayBuffer>> {
  const stream = new Blob([data as Uint8Array<ArrayBuffer>])
    .stream()
    .pipeThrough(new CompressionStream('deflate'));

  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/**
 * Writes the objects that are still used. With `isCompact`, those that are not
 * streams are compressed together, which needs PDF 1.5 and cannot be done with
 * the texts of an encrypted file. Another trailer writes only what it leads to.
 */
export async function writeObjectFile(
  file: ObjectFile,
  isCompact: boolean,
  trailer = file.trailer,
): Promise<Uint8Array<ArrayBuffer>> {
  const { header } = file;
  const numbers = [...getUsedNumbers(file, [trailer])].sort((a, b) => a - b);
  const parts = [header];
  const offsets = new Map<number, number>();
  let position = header.length;

  const write = (...newParts: Uint8Array[]) => {
    newParts.forEach((part) => {
      parts.push(part);
      position += part.length;
    });
  };
  const writeObject = (number: number, value: string, data?: Uint8Array) => {
    offsets.set(number, position);
    write(fromLatin1(`${number} 0 obj\r\n${value}`));

    if (data) {
      write(fromLatin1('stream\r\n'), data, fromLatin1('\r\nendstream'));
    }
    write(fromLatin1('\r\nendobj\r\n'));
  };
  /** The group of an object and its place in it, by number. */
  const places = new Map<number, [groupNumber: number, index: number]>();
  let group: number[] = [];

  const writeGroup = async () => {
    const reference = file.add('null');
    const values = group.map((number) => getText(file, number));
    let offset = 0;
    const index = group
      .map((number, valueIndex) => {
        places.set(number, [reference.number, valueIndex]);
        const entry = `${number} ${offset}`;
        offset += values[valueIndex].length + 1;
        return entry;
      })
      .join(' ');
    const data = await deflate(fromLatin1(`${index}\n${values.join('\n')}`));

    writeObject(
      reference.number,
      `<</Type/ObjStm/N ${group.length}/First ${index.length + 1}/Filter/FlateDecode/Length ${data.length}>>`,
      data,
    );
    group = [];
  };

  for (const number of numbers) {
    const data = file.getStream(number);

    if (isCompact && !data) {
      group.push(number);

      if (group.length === GROUP_SIZE) {
        await writeGroup();
      }
    } else {
      writeObject(number, getText(file, number), data);
    }
  }
  if (group.length > 0) {
    await writeGroup();
  }

  const tableNumber = isCompact ? file.add('null').number : undefined;
  const size = (tableNumber ?? numbers.at(-1) ?? 0) + 1;
  const tablePosition = position;
  trailer.set('Size', String(size));

  if (tableNumber === undefined) {
    write(
      fromLatin1(
        `xref\r\n${getTextTable(offsets)}trailer\r\n${writePDFValue(trailer)}\r\n`,
      ),
    );
  } else {
    offsets.set(tableNumber, tablePosition);
    const data = await deflate(getTable(size, offsets, places));

    trailer
      .set('Type', '/XRef')
      .set('W', ['1', '4', '2'])
      .set('Filter', '/FlateDecode')
      .set(
        'DecodeParms',
        new Map([
          ['Columns', String(ENTRY_SIZE)],
          ['Predictor', '12'],
        ]),
      )
      .set('Length', String(data.length));
    writeObject(tableNumber, writePDFValue(trailer), data);
  }
  write(fromLatin1(`startxref\r\n${tablePosition}\r\n%%EOF\r\n`));

  return new Uint8Array(await new Blob(parts as BlobPart[]).arrayBuffer());
}

/** Lines of kind, position and index, as differences with the line above. */
function getTable(
  size: number,
  offsets: Map<number, number>,
  places: Map<number, [groupNumber: number, index: number]>,
): Uint8Array<ArrayBuffer> {
  const lineSize = ENTRY_SIZE + 1;
  const table = new Uint8Array(size * lineSize);
  const entry = new DataView(new ArrayBuffer(ENTRY_SIZE));
  const previousEntry = new Uint8Array(ENTRY_SIZE);

  for (let number = 0; number < size; number++) {
    const place = places.get(number);
    const offset = offsets.get(number);
    const [type, position, index] = place
      ? [2, ...place]
      : offset === undefined
        ? [0, 0, 2 ** 16 - 1]
        : [1, offset, 0];

    entry.setUint8(0, type);
    entry.setUint32(1, position);
    entry.setUint16(5, index);
    const line = new Uint8Array(entry.buffer);
    table[number * lineSize] = 2;

    line.forEach((byte, byteIndex) => {
      table[number * lineSize + 1 + byteIndex] =
        byte - previousEntry[byteIndex];
    });
    previousEntry.set(line);
  }
  return table;
}

function getText(file: ObjectFile, number: number): string {
  return file.getSource(number) ?? writePDFValue(file.get(number) as PDFValue);
}

/** A part for each run of numbers: an extract can use few of a lot of them. */
function getTextTable(offsets: Map<number, number>): string {
  const parts: { firstNumber: number; lines: string[] }[] = [
    { firstNumber: 0, lines: ['0000000000 65535 f\r\n'] },
  ];

  for (const [number, offset] of offsets) {
    let part = parts[parts.length - 1];

    if (number !== part.firstNumber + part.lines.length) {
      part = { firstNumber: number, lines: [] };
      parts.push(part);
    }
    part.lines.push(`${String(offset).padStart(10, '0')} 00000 n\r\n`);
  }
  return parts
    .map(
      ({ firstNumber, lines }) =>
        `${firstNumber} ${lines.length}\r\n${lines.join('')}`,
    )
    .join('');
}
