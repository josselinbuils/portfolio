import { getBaseURL } from '@/platform/utils/getBaseURL';

import { type Download, readDownload } from '../../utils/readDownload';

const NO_ANSWER = 'The server does not answer. Try again later.';

/** The web pages cannot read these files, so the server of the site does it. */
export async function downloadMicrosoftSheet(url: URL): Promise<Download> {
  const [, , kind = 'x'] = /^\/(:?)([a-z])\1\//.exec(url.pathname) ?? [];

  // x is for Excel and u for the files of an unknown kind
  if (!'ux'.includes(kind)) {
    throw new Error('This link does not lead to a spreadsheet.');
  }
  const { data, name } = await ask(url).catch((error: unknown) => {
    throw error instanceof TypeError
      ? new Error(NO_ANSWER, { cause: error })
      : error;
  });

  if (!data) {
    throw new Error(NO_ANSWER);
  }
  return { data, name };
}

async function ask(url: URL) {
  // In the body, as the link gives access to the file and the addresses are logged
  const response = await fetch(`${getBaseURL()}/api/SheetEditor/file`, {
    body: url.href,
    method: 'POST',
  });

  if (!response.ok) {
    const { error } = (await response.json().catch(() => ({}))) as {
      error?: string;
    };

    throw new Error(error ?? NO_ANSWER);
  }
  return readDownload(response, Infinity);
}
