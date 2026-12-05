export const JAMENDO_BOOSTS = [
  'buzzrate',
  'downloads_month',
  'downloads_total',
  'downloads_week',
  'listens_month',
  'listens_total',
  'listens_week',
  'popularity_month',
  'popularity_total',
  'popularity_week',
] as const;

export type JamendoBoost = (typeof JAMENDO_BOOSTS)[number];
