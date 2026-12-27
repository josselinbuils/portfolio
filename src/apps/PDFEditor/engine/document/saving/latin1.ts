const CHUNK_SIZE = 2 ** 13;

export function fromLatin1(text: string): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(text.length);

  for (let index = 0; index < text.length; index++) {
    bytes[index] = text.charCodeAt(index);
  }
  return bytes;
}

/** One character for each byte, whatever it is. */
export function toLatin1(bytes: Uint8Array): string {
  let text = '';

  for (let index = 0; index < bytes.length; index += CHUNK_SIZE) {
    text += String.fromCharCode(...bytes.subarray(index, index + CHUNK_SIZE));
  }
  return text;
}
