export type Download = { data: Uint8Array<ArrayBuffer>; name: string };

const ZIP_START = [0x50, 0x4b, 0x03, 0x04];

/** Reads a spreadsheet up to a size. Its data is missing if it is not a zip file, like the web pages. */
export async function readDownload(
  response: Response,
  maxSize: number,
): Promise<{ data?: Download['data']; isTooLarge: boolean; name: string }> {
  const name = getName(response);
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  const reader = response.body?.getReader();
  let isTooLarge = Number(response.headers.get('content-length')) > maxSize;
  let size = 0;

  while (reader && !isTooLarge) {
    const { done, value } = await reader.read();

    if (done) {
      break;
    }
    chunks.push(value);
    size += value.length;
    isTooLarge = size > maxSize;
  }
  if (isTooLarge) {
    await reader?.cancel();
    return { isTooLarge, name };
  }
  const data = new Uint8Array(size);
  let position = 0;

  for (const chunk of chunks) {
    data.set(chunk, position);
    position += chunk.length;
  }

  return {
    data: ZIP_START.every((byte, index) => data[index] === byte)
      ? data
      : undefined,
    isTooLarge,
    name,
  };
}

/** From the headers, or else from the address like the browsers do. */
function getName({ headers, url }: Response): string {
  const disposition = headers.get('content-disposition') ?? '';
  const encodedName =
    /filename\*=utf-8''([^;]+)/i.exec(disposition)?.[1] ??
    /^[^?#]*\/([^/?#]+\.xls[mx])(?:$|[?#])/i.exec(url)?.[1] ??
    '';
  const name =
    /filename="?([^";]+)/i.exec(disposition)?.[1] ?? 'Spreadsheet.xlsx';

  try {
    return decodeURIComponent(encodedName) || name;
  } catch {
    return name;
  }
}
