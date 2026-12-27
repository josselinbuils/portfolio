export type RemoteFile = {
  bytes: number;
  downloadBytes?: number; // when the server compresses it
  sha256: string;
  url: string;
};

export class DownloadError extends Error {}

export function getDownloadBytes({ bytes, downloadBytes }: RemoteFile): number {
  return downloadBytes ?? bytes;
}

export function getDownloadFailure(): string {
  return navigator.onLine
    ? 'The download failed.'
    : 'You are offline: connect to the Internet to download the models.';
}

/** Reads a file from the cache, or downloads, checks and caches it. */
export async function loadFile(
  file: RemoteFile,
  cacheName: string,
  onProgress: (bytes: number) => void,
): Promise<Uint8Array<ArrayBuffer>> {
  const { sha256, url } = file;
  const cache = await caches.open(cacheName);
  const cached = await cache.match(url);

  if (cached) {
    return new Uint8Array(await cached.arrayBuffer());
  }

  const content = await download(file, onProgress);
  const digest = await crypto.subtle.digest('SHA-256', content);

  if (new Uint8Array(digest).toHex() !== sha256) {
    throw new DownloadError(
      'A downloaded file is not the expected one, so it was not used.',
    );
  }

  // Without the space to keep the file, it is downloaded again next time
  await cache.put(url, new Response(content)).catch(() => undefined);

  return content;
}

async function download(
  file: RemoteFile,
  onProgress: (bytes: number) => void,
): Promise<Uint8Array<ArrayBuffer>> {
  const { bytes, url } = file;
  const content = new Uint8Array(bytes);
  let offset = 0;

  try {
    const response = await fetch(url);

    if (!response.ok || !response.body) {
      throw new Error(`Status ${response.status}`);
    }

    const reader = response.body.getReader();

    for (
      let { done, value } = await reader.read();
      !done && value;
      { done, value } = await reader.read()
    ) {
      content.set(value, offset);
      offset += value.length;
      onProgress((value.length * getDownloadBytes(file)) / bytes);
    }
  } catch {
    throw new DownloadError(getDownloadFailure());
  }
  return content;
}
