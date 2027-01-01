/** What the black row sets. Without any, it sets the film. */
export type Selection =
  { id: number; kind: 'clip' | 'text' } | { kind: 'music' };
