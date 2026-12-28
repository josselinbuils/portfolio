/** What is being done to show a document. */
export type Progress =
  | {
      /** From 0. */
      index: number;
      kind: 'body' | 'step';
      name: string;
      total: number;
    }
  | { kind: 'download'; name: string };
