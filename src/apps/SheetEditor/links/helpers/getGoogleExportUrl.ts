/** Address of a Google spreadsheet as an xlsx file, if the link leads to one. */
export function getGoogleExportUrl({
  pathname,
  searchParams,
}: URL): string | undefined {
  const publishedId = /\/spreadsheets\/(?:u\/\d+\/)?d\/e\/([\w-]+)/.exec(
    pathname,
  )?.[1];

  if (publishedId) {
    return `https://docs.google.com/spreadsheets/d/e/${publishedId}/pub?output=xlsx`;
  }
  const id =
    /\/(?:file|spreadsheets)\/(?:u\/\d+\/)?d\/([\w-]+)/.exec(pathname)?.[1] ??
    (/^\/(?:open|uc)$/.test(pathname) && searchParams.get('id'));

  if (!id) {
    return undefined;
  }
  const parameters = new URLSearchParams({ format: 'xlsx' });
  const resourceKey = searchParams.get('resourcekey');

  if (resourceKey) {
    parameters.set('resourcekey', resourceKey);
  }
  return `https://docs.google.com/spreadsheets/d/${encodeURIComponent(id)}/export?${parameters}`;
}
