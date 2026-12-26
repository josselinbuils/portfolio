import { type Download, readDownload } from '../../utils/readDownload';
import { getGoogleExportUrl } from './getGoogleExportUrl';

const MAX_SIZE_MB = 50;
const NOT_A_SPREADSHEET = 'This Google link does not lead to a spreadsheet.';
const PRIVATE =
  'This spreadsheet is private. Share it with anyone who has the link, then try again.';
const PROBE_TIMEOUT_MS = 5000;
const TIMEOUT_MS = 120_000;

/** Google lets every web page read what is shared with anyone who has the link. */
export async function downloadGoogleSheet(url: URL): Promise<Download> {
  const exportUrl = getGoogleExportUrl(url);

  if (!exportUrl) {
    throw new Error(NOT_A_SPREADSHEET);
  }
  const { data, isTooLarge, name, status } = await ask(exportUrl).catch(
    async (error: unknown) => {
      // Google sends to its sign-in page, that a web page cannot read
      const isPrivate = error instanceof TypeError && (await canReachGoogle());

      throw new Error(
        isPrivate ? PRIVATE : 'Google Sheets does not answer. Try again later.',
        { cause: error },
      );
    },
  );

  if (isTooLarge) {
    throw new Error(`This spreadsheet is larger than ${MAX_SIZE_MB} MB.`);
  }
  if (!data) {
    throw new Error(getMessage(status));
  }
  return { data, name };
}

async function ask(exportUrl: string) {
  const response = await fetch(exportUrl, {
    credentials: 'omit',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  return {
    ...(await readDownload(response, MAX_SIZE_MB * 1024 * 1024)),
    status: response.status,
  };
}

async function canReachGoogle(): Promise<boolean> {
  return fetch('https://docs.google.com/favicon.ico', {
    credentials: 'omit',
    mode: 'no-cors',
    signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
  }).then(
    () => true,
    () => false,
  );
}

function getMessage(status: number): string {
  switch (status) {
    case 401:
    case 403:
      return PRIVATE;
    case 404:
      return 'This Google link does not lead to an existing spreadsheet.';
    case 410:
      return 'This spreadsheet was deleted.';
    case 429:
      return 'Google Sheets is asked too often. Try again later.';
    default:
      return NOT_A_SPREADSHEET;
  }
}
