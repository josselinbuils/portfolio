import { inflateSync } from 'node:zlib';

/** All that a file holds, one character for each byte, with its streams inflated. */
export async function inflateStreams(file: Blob): Promise<string> {
  const text = Buffer.from(await file.arrayBuffer()).toString('latin1');

  return text.replaceAll(
    /stream\r?\n([^]*?)\r?\nendstream/g,
    (stream, data: string) => {
      try {
        return inflateSync(Buffer.from(data, 'latin1')).toString('latin1');
      } catch {
        return stream;
      }
    },
  );
}
