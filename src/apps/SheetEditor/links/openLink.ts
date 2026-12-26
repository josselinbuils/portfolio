import { isMicrosoftLink } from '../utils/isMicrosoftLink';
import { type Download } from '../utils/readDownload';
import { downloadGoogleSheet } from './helpers/downloadGoogleSheet';
import { downloadMicrosoftSheet } from './helpers/downloadMicrosoftSheet';
import { isGoogleLink } from './helpers/isGoogleLink';

/** Gets the xlsx file of a spreadsheet that is shared with anyone who has the link. */
export async function openLink(link: string): Promise<Download> {
  const url = URL.canParse(link) ? new URL(link) : undefined;

  if (url && isGoogleLink(url)) {
    return downloadGoogleSheet(url);
  }
  if (url && isMicrosoftLink(url)) {
    return downloadMicrosoftSheet(url);
  }
  throw new Error(
    'This is not a link of Google Sheets, OneDrive or SharePoint.',
  );
}
