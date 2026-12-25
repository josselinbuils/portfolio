/** The index is the one of the edge or of the face in the mesh of the body. */
export type BodySelection =
  | { bodyId: string; index: number; kind: 'edge' | 'face' }
  | { bodyId: string; kind: 'body' };

/** The index is the one of a closed shape of the sketch. */
export type ProfileSelection = {
  index: number;
  kind: 'profile';
  sketchId: string;
};

export type Selection = BodySelection | ProfileSelection;
