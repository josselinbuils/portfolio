import { describe, expect, it } from 'vitest';

import { decode85, decodeHex, decodeLZW, decodeRunLength } from './decoders';

describe('decoders', () => {
  const toText = (bytes: Uint8Array) => Buffer.from(bytes).toString('latin1');

  it('reads the text filters, the last group cut', () => {
    expect(toText(decode85('<~9jqo^ z\n9jqo~>'))).toBe('Man \0\0\0\0Man');
    expect(toText(decodeHex('4D 61\n6E4>'))).toBe('Man@');
  });

  it('reads the compressed ones', () => {
    // The example of the PDF reference
    const compressed = [0x80, 0x0b, 0x60, 0x50, 0x22, 0x0c, 0x0c, 0x85, 0x01];

    expect(toText(decodeLZW(new Uint8Array(compressed), true))).toBe(
      '-----A---B',
    );
    expect(
      toText(
        decodeRunLength(new Uint8Array([2, 97, 98, 99, 254, 100, 128, 1])),
      ),
    ).toBe('abcddd');
  });
});
