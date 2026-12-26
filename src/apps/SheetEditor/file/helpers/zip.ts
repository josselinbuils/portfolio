import { type FilePart } from '../../types/OpenedFile';

const DEFLATED = 8;
const DIRECTORY_ENTRY = 0x02014b50;
const DIRECTORY_END = 0x06054b50;
const LOCAL_ENTRY = 0x04034b50;
/** First of January 1980, the oldest one. */
const DATE = 0x21;
const IS_ENCRYPTED = 1;
const IS_UTF8 = 0x800;
const MAX_ENTRY_COUNT = 10_000;
/** Of all the parts once inflated, in bytes. */
const MAX_SIZE = 400 * 1024 * 1024;
const VERSION = 20;
const ZIP64 = 0xffffffff;

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, index) => {
  let crc = index;

  for (let bit = 0; bit < 8; bit++) {
    crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return crc;
});

export function createDamagedError(cause?: unknown): Error {
  return new Error('This file is damaged.', { cause });
}

export async function createPart(text: string): Promise<FilePart> {
  const content = new TextEncoder().encode(text);
  const data = new Response(
    new Blob([content])
      .stream()
      .pipeThrough(new CompressionStream('deflate-raw')),
  );

  return {
    crc: getCrc(content),
    data: new Uint8Array(await data.arrayBuffer()),
    isDeflated: true,
    size: content.length,
  };
}

export function createTooLargeError(): Error {
  return new Error('This file is too large to be opened here.');
}

/** Never gives more than the size the file announces, which is limited when the zip is read. */
export async function inflatePart(
  part: FilePart,
): Promise<Uint8Array<ArrayBuffer>> {
  if (!part.isDeflated) {
    return part.data;
  }
  const content = new Uint8Array(part.size);
  const reader = new Blob([part.data])
    .stream()
    .pipeThrough(new DecompressionStream('deflate-raw'))
    .getReader();
  let length = 0;

  for (;;) {
    const { done, value } = await reader.read().catch((error: unknown) => {
      throw createDamagedError(error);
    });

    if (done) {
      break;
    }
    if (length + value.length > part.size) {
      await reader.cancel();
      throw createDamagedError();
    }
    content.set(value, length);
    length += value.length;
  }

  if (length < part.size) {
    throw createDamagedError();
  }
  return content;
}

export async function readPart(part: FilePart): Promise<string> {
  const content = await inflatePart(part);
  const isUtf16 =
    (content[0] === 0xff && content[1] === 0xfe) ||
    (content[0] === 0xfe && content[1] === 0xff);

  if (!isUtf16) {
    return new TextDecoder().decode(content);
  }
  // The parts are always written in UTF-8.
  return new TextDecoder(content[0] === 0xff ? 'utf-16le' : 'utf-16be')
    .decode(content)
    .replace(/^<\?xml.*?\?>/s, '<?xml version="1.0" encoding="UTF-8"?>');
}

export function readZip(data: Uint8Array<ArrayBuffer>): Map<string, FilePart> {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const directoryEnd = findDirectoryEnd(view);
  const count = view.getUint16(directoryEnd + 10, true);
  const parts = new Map<string, FilePart>();
  let position = view.getUint32(directoryEnd + 16, true);
  let totalSize = 0;

  if (
    count === 0xffff ||
    count > MAX_ENTRY_COUNT ||
    position === ZIP64 ||
    view.getUint16(directoryEnd + 4, true) !== 0
  ) {
    throw createTooLargeError();
  }

  try {
    for (let index = 0; index < count; index++) {
      if (view.getUint32(position, true) !== DIRECTORY_ENTRY) {
        throw createDamagedError();
      }
      const method = view.getUint16(position + 10, true);
      const compressedSize = view.getUint32(position + 20, true);
      const size = view.getUint32(position + 24, true);
      const nameLength = view.getUint16(position + 28, true);
      const offset = view.getUint32(position + 42, true);

      if ([compressedSize, offset, size].includes(ZIP64)) {
        throw createTooLargeError();
      }
      if (view.getUint16(position + 8, true) & IS_ENCRYPTED) {
        throw new Error('This file is protected by a password.');
      }
      totalSize += size;

      if (totalSize > MAX_SIZE) {
        throw createTooLargeError();
      }
      const start =
        offset +
        30 +
        view.getUint16(offset + 26, true) +
        view.getUint16(offset + 28, true);

      if (
        view.getUint32(offset, true) !== LOCAL_ENTRY ||
        start + compressedSize > data.length ||
        ![0, DEFLATED].includes(method) ||
        (method === 0 && size !== compressedSize)
      ) {
        throw createDamagedError();
      }
      const name = new TextDecoder()
        .decode(data.subarray(position + 46, position + 46 + nameLength))
        .replaceAll('\\', '/');

      parts.set(name, {
        crc: view.getUint32(position + 16, true),
        data: data.subarray(start, start + compressedSize),
        isDeflated: method === DEFLATED,
        size,
      });
      position +=
        46 +
        nameLength +
        view.getUint16(position + 30, true) +
        view.getUint16(position + 32, true);
    }
  } catch (error) {
    throw error instanceof RangeError ? createDamagedError(error) : error;
  }
  return parts;
}

export function writeZip(
  parts: ReadonlyMap<string, FilePart>,
): Uint8Array<ArrayBuffer> {
  const entries = [...parts].map(([name, part]) => ({
    name: new TextEncoder().encode(name),
    part,
  }));
  const size = entries.reduce(
    (total, { name, part }) => total + 76 + 2 * name.length + part.data.length,
    22,
  );
  const zip = new Uint8Array(size);
  const view = new DataView(zip.buffer);
  const offsets: number[] = [];
  let position = 0;

  const writeHeader = ({ name, part }: (typeof entries)[number]): void => {
    view.setUint16(position, VERSION, true);
    view.setUint16(position + 2, IS_UTF8, true);
    view.setUint16(position + 4, part.isDeflated ? DEFLATED : 0, true);
    view.setUint16(position + 8, DATE, true);
    view.setUint32(position + 10, part.crc, true);
    view.setUint32(position + 14, part.data.length, true);
    view.setUint32(position + 18, part.size, true);
    view.setUint16(position + 22, name.length, true);
    position += 26;
  };

  entries.forEach((entry) => {
    offsets.push(position);
    view.setUint32(position, LOCAL_ENTRY, true);
    position += 4;
    writeHeader(entry);
    zip.set(entry.name, position);
    position += entry.name.length;
    zip.set(entry.part.data, position);
    position += entry.part.data.length;
  });

  const directoryStart = position;

  entries.forEach((entry, index) => {
    view.setUint32(position, DIRECTORY_ENTRY, true);
    view.setUint16(position + 4, VERSION, true);
    position += 6;
    writeHeader(entry);
    view.setUint32(position + 10, offsets[index], true);
    position += 14;
    zip.set(entry.name, position);
    position += entry.name.length;
  });

  view.setUint32(position, DIRECTORY_END, true);
  view.setUint16(position + 8, entries.length, true);
  view.setUint16(position + 10, entries.length, true);
  view.setUint32(position + 12, position - directoryStart, true);
  view.setUint32(position + 16, directoryStart, true);

  return zip;
}

function findDirectoryEnd(view: DataView): number {
  const last = view.byteLength - 22;

  for (let index = last; index >= Math.max(0, last - 0xffff); index--) {
    if (view.getUint32(index, true) === DIRECTORY_END) {
      return index;
    }
  }
  throw createDamagedError();
}

function getCrc(content: Uint8Array): number {
  let crc = 0xffffffff;

  for (const byte of content) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
