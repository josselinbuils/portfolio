import {
  HTTP_BAD_REQUEST,
  HTTP_INTERNAL_ERROR,
  HTTP_NOT_FOUND,
} from '@/platform/api/constants';
import { HttpError } from '@/platform/api/HttpError';

import { isMicrosoftLink } from '../../utils/isMicrosoftLink';
import { type Download, readDownload } from '../../utils/readDownload';

const HTTP_FORBIDDEN = 403;
const HTTP_TOO_LARGE = 413;
const MAX_REDIRECTS = 5;
const MAX_SIZE_MB = 25;
/** Says what asks for the files. OneDrive refuses the default one of Node. */
const USER_AGENT = 'sheet-editor-link-reader';
const SIGN_IN_HOSTS = ['login.live.com', 'login.microsoftonline.com'];

/** The messages are shown to the visitor, and none of them has the link: it gives access to the file. */
export async function fetchLinkedFile(
  link: string,
  signal: AbortSignal,
): Promise<Download> {
  if (!URL.canParse(link) || !isMicrosoftLink(new URL(link))) {
    throw new HttpError(
      HTTP_BAD_REQUEST,
      'This is not a link of OneDrive or SharePoint.',
    );
  }
  const url = new URL(link);

  url.searchParams.set('download', '1');

  try {
    const response = await follow(url, signal);

    if (response.status === 401) {
      throw createPrivateError();
    }
    if (response.status === HTTP_FORBIDDEN) {
      throw new HttpError(
        HTTP_FORBIDDEN,
        'Microsoft refuses to give this file, it may be private. Download it, then open it from your device.',
      );
    }
    if ([404, 410].includes(response.status)) {
      throw new HttpError(HTTP_NOT_FOUND, 'This file does not exist anymore.');
    }
    if (!response.ok) {
      throw new Error(`Status ${response.status}`);
    }
    const { data, isTooLarge, name } = await readDownload(
      response,
      MAX_SIZE_MB * 1024 * 1024,
    );

    if (isTooLarge) {
      throw new HttpError(
        HTTP_TOO_LARGE,
        `This file is larger than ${MAX_SIZE_MB} MB. Download it, then open it from your device.`,
      );
    }
    // The pages that tell that a link is wrong have no error status
    if (!data) {
      throw new HttpError(
        HTTP_BAD_REQUEST,
        'This link does not lead to an Excel file that anyone can open.',
      );
    }
    return { data, name };
  } catch (error) {
    throw error instanceof HttpError
      ? error
      : new HttpError(
          HTTP_INTERNAL_ERROR,
          'Microsoft does not answer. Download the file, then open it from your device.',
        );
  }
}

function createPrivateError(): HttpError {
  return new HttpError(
    HTTP_FORBIDDEN,
    'This file is private. Share it with anyone who has the link, then try again.',
  );
}

/** Checks each address before asking it, and gives back the cookies only to the host that set them. */
async function follow(firstUrl: URL, signal: AbortSignal): Promise<Response> {
  const cookies = new Map<string, Map<string, string>>();
  let url = firstUrl;

  for (let count = 0; count <= MAX_REDIRECTS; count++) {
    const hostCookies = cookies.get(url.hostname) ?? new Map<string, string>();
    const response = await fetch(url, {
      headers: {
        'user-agent': USER_AGENT,
        ...(hostCookies.size && {
          cookie: Array.from(hostCookies, (cookie) => cookie.join('=')).join(
            '; ',
          ),
        }),
      },
      redirect: 'manual',
      signal,
    });
    const location = response.headers.get('location');

    if (response.status < 300 || response.status > 399 || !location) {
      return response;
    }
    await response.body?.cancel();

    for (const cookie of response.headers.getSetCookie()) {
      const [, name, value] = /^([^=;]+)=([^;]*)/.exec(cookie) ?? [];

      if (name) {
        hostCookies.set(name, value);
      }
    }
    cookies.set(url.hostname, hostCookies);
    url = new URL(location, url);

    if (
      SIGN_IN_HOSTS.includes(url.hostname) ||
      /\/authenticate\.aspx$/i.test(url.pathname)
    ) {
      throw createPrivateError();
    }
    if (!isMicrosoftLink(url)) {
      throw new HttpError(
        HTTP_BAD_REQUEST,
        'This link leads to another site than OneDrive or SharePoint.',
      );
    }
  }
  throw new HttpError(HTTP_BAD_REQUEST, 'This link has too many redirections.');
}
