/** The index is the one of the edge or of the face in the mesh of the body. */
export type Selection =
  | { bodyId: string; index: number; kind: 'edge' | 'face' }
  | { bodyId: string; kind: 'body' };
