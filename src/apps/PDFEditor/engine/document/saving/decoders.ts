const EMPTY = /[\0\t\n\f\r ]+/g;

/** Of the texts of the `ASCII85Decode` filter, up to their end. */
export function decode85(text: string): Uint8Array {
  const [digits] = text.replaceAll(EMPTY, '').replace(/^<~/, '').split('~');
  const bytes: number[] = [];

  for (const [group] of digits.matchAll(/z|[!-u]{1,5}/g)) {
    // What misses to the last group is taken for the highest digits
    const value =
      group === 'z'
        ? 0
        : Array.from(group.padEnd(5, 'u')).reduce(
            (sum, digit) => sum * 85 + digit.charCodeAt(0) - 33,
            0,
          );
    const size = group === 'z' ? 4 : group.length - 1;

    for (let index = 0; index < size; index++) {
      bytes.push(Math.floor(value / 256 ** (3 - index)) % 256);
    }
  }
  return new Uint8Array(bytes);
}

export function decodeHex(text: string): Uint8Array {
  const [digits] = text.replaceAll(EMPTY, '').split('>');

  return Uint8Array.from(digits.match(/..?/g) ?? [], (byte) =>
    Number.parseInt(byte.padEnd(2, '0'), 16),
  );
}

/** `isEarly` when the codes get longer one code before they have to, as in most files. */
export function decodeLZW(data: Uint8Array, isEarly: boolean): Uint8Array {
  const CLEAR = 256;
  const END = 257;
  const MAX_TABLE_SIZE = 4096;
  const parts: Uint8Array[] = [];
  let table: Uint8Array[] = [];
  let previous: Uint8Array | undefined;
  let bits = 0;
  let bitCount = 0;
  let codeSize = 9;

  const reset = () => {
    table = Array.from({ length: END + 1 }, (_, code) =>
      code < CLEAR ? Uint8Array.of(code) : new Uint8Array(),
    );
    codeSize = 9;
    previous = undefined;
  };
  reset();

  for (const byte of data) {
    bits = ((bits << 8) | byte) & 0xff_ff_ff;
    bitCount += 8;

    if (bitCount < codeSize) {
      continue;
    }
    bitCount -= codeSize;
    const code = (bits >> bitCount) & (2 ** codeSize - 1);

    if (code === END) {
      break;
    }
    if (code === CLEAR) {
      reset();
      continue;
    }
    const part: Uint8Array | undefined =
      table.at(code) ?? (previous && append(previous, previous[0]));

    if (!part) {
      break;
    }
    if (previous && table.length < MAX_TABLE_SIZE) {
      table.push(append(previous, part[0]));
    }
    parts.push(part);
    previous = part;
    codeSize = Math.min(
      12,
      Math.max(9, (table.length + Number(isEarly)).toString(2).length),
    );
  }
  return join(parts);
}

export function decodeRunLength(data: Uint8Array): Uint8Array {
  const parts: Uint8Array[] = [];
  let position = 0;

  while (position < data.length && data[position] !== 128) {
    const length = data[position++];

    if (length < 128) {
      parts.push(data.subarray(position, position + length + 1));
      position += length + 1;
    } else {
      parts.push(new Uint8Array(257 - length).fill(data[position++]));
    }
  }
  return join(parts);
}

/** Up to where it is damaged. */
export async function inflate(
  data: Uint8Array,
): Promise<{ bytes: Uint8Array; isWhole: boolean }> {
  const parts: Uint8Array[] = [];
  const reader = new Blob([data as Uint8Array<ArrayBuffer>])
    .stream()
    .pipeThrough(new DecompressionStream('deflate'))
    .getReader();

  try {
    for (;;) {
      const { done, value } = await reader.read();

      if (done) {
        return { bytes: join(parts), isWhole: true };
      }
      parts.push(value);
    }
  } catch {
    return { bytes: join(parts), isWhole: false };
  }
}

function append(bytes: Uint8Array, byte: number): Uint8Array {
  const result = new Uint8Array(bytes.length + 1);
  result.set(bytes);
  result[bytes.length] = byte;
  return result;
}

function join(parts: Uint8Array[]): Uint8Array {
  const result = new Uint8Array(
    parts.reduce((size, part) => size + part.length, 0),
  );
  let position = 0;

  for (const part of parts) {
    result.set(part, position);
    position += part.length;
  }
  return result;
}
