import { ALL_FORMATS, BlobSource, Input } from 'mediabunny';

/** To dispose of once it is read. */
export function createInput(file: File): Input {
  return new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
}

export async function readFile<Result>(
  file: File,
  read: (input: Input) => Promise<Result>,
): Promise<Result> {
  const input = createInput(file);

  try {
    return await read(input);
  } finally {
    input.dispose();
  }
}
