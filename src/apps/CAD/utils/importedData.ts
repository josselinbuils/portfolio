import { blobToBase64 } from '@/apps/shared/utils/blobToBase64';

const COMPRESSED = 'application/gzip';

/** Of a data URL made by `writeImportedData`, or of the file as it is. */
export async function readImportedData(dataUrl: string): Promise<ArrayBuffer> {
  const response = await fetch(dataUrl);

  return dataUrl.startsWith(`data:${COMPRESSED}`)
    ? new Response(
        response.body!.pipeThrough(new DecompressionStream('gzip')),
      ).arrayBuffer()
    : response.arrayBuffer();
}

/** Compressed, as a STEP file is four times smaller like this. */
export async function writeImportedData(file: Blob): Promise<string> {
  return blobToBase64(
    await new Response(
      file.stream().pipeThrough(new CompressionStream('gzip')),
      { headers: { 'Content-Type': COMPRESSED } },
    ).blob(),
  );
}
