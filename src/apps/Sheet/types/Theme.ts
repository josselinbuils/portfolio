/** Colors and fonts that a file refers to by their name. */
export type Theme = {
  /** Such as #4472c4, by name such as accent1. */
  colors: Readonly<Record<string, string>>;
  fonts: { major: string; minor: string };
};
