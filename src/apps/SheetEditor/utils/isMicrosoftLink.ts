/** The whole names: a host that only looks like one of them must be refused. */
const HOST_REGEX =
  /^(?:1drv\.ms|my\.microsoftpersonalcontent\.com|onedrive\.live\.com|[a-z\d][a-z\d-]*\.sharepoint\.com)$/;

/** Whether an address is one of OneDrive or SharePoint, the only ones that the server asks. */
export function isMicrosoftLink({
  hostname,
  password,
  port,
  protocol,
  username,
}: URL): boolean {
  return (
    protocol === 'https:' &&
    !port &&
    !username &&
    !password &&
    HOST_REGEX.test(hostname)
  );
}
