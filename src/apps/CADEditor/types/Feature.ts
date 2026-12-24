export type BasePlane = 'XY' | 'XZ' | 'YZ';

export type BooleanOperation = 'cut' | 'intersect' | 'join';

/** Edge picked on a body, with what is needed to find it again after a rebuild. */
export type EdgeRef = {
  bodyId: string;
  center: Point3;
  count: number;
  index: number;
};

export type FaceRef = EdgeRef & { normal: Point3 };

/** Lengths are in millimetres and angles in degrees. */
export type Feature = (
  | (Position &
      SolidResult &
      (
        | { depth: number; height: number; type: 'box'; width: number }
        | { diameter: number; height: number; type: 'cylinder' }
        | { diameter: number; type: 'sphere' }
      ))
  | (Position & {
      bodyId: string;
      rotationX: number;
      rotationY: number;
      rotationZ: number;
      type: 'move';
    })
  | (SolidResult & {
      angle: number;
      axis: 'horizontal' | 'vertical';
      sketchId: string;
      type: 'revolve';
    })
  | (SolidResult & {
      distance: number;
      sketchId: string;
      throughAll: boolean;
      type: 'extrude';
    })
  | {
      /** Data URL of the file. */
      data: string;
      format: FileFormat;
      type: 'import';
    }
  | { edges: EdgeRef[]; size: number; type: 'chamfer' | 'fillet' }
  | {
      offset: number;
      plane: BasePlane | FaceRef;
      shapes: SketchShape[];
      type: 'sketch';
    }
  | {
      operation: BooleanOperation;
      targetId: string;
      toolId: string;
      type: 'combine';
    }
) & {
  id: string;
  name: string;
  suppressed?: boolean;
};

export type FeatureOf<Type extends FeatureType> = Extract<
  Feature,
  { type: Type }
>;

export type FeatureType = Feature['type'];

export type FileFormat = 'step' | 'stl';

export type Point2 = [number, number];

export type Point3 = [number, number, number];

export type Position = { x: number; y: number; z: number };

export type SketchShape =
  | { diameter: number; type: 'circle'; x: number; y: number }
  | { height: number; type: 'rectangle'; width: number; x: number; y: number }
  | { points: Point2[]; type: 'polyline' };

/** What becomes of the solid a feature creates. */
export type SolidResult = {
  operation: BooleanOperation | 'new';
  targetId: string;
};
