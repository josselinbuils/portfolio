export function isGoogleLink({ hostname, protocol }: URL): boolean {
  return (
    protocol === 'https:' &&
    ['docs.google.com', 'drive.google.com'].includes(hostname)
  );
}
