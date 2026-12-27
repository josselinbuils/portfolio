/** Such as `D:20261226183000Z`, in UTC, which does not tell where the visitor is. */
export function formatPDFDate(date: Date): string {
  return `D:${date.toISOString().replace(/\D/g, '').slice(0, 14)}Z`;
}
