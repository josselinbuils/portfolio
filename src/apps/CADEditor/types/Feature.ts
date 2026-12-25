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
  | (SketchProfile &
      SolidResult & {
        angle: number;
        /** Undefined as long as the user has not picked it. */
        axis?: RevolveAxis;
        type: 'revolve';
      })
  | (SketchProfile &
      SolidResult & {
        distance: number;
        /** What is extruded when no sketch is set. */
        face?: FaceRef;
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
      constraints?: SketchConstraint[];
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
  /** Given by the user, the others come from the name of the feature. */
  bodyNames?: Record<string, string>;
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

/** One of the axes of the sketch, or one of its lines. */
export type RevolveAxis = 'horizontal' | 'vertical' | SketchEntity;

export type SketchConstraint =
  | SketchSize
  | {
      /** Values of the entity: coordinates of its points, then its radius. */
      at: number[];
      entities: SketchEntity[];
      type: 'fix';
    }
  | {
      /** The points come first, then the circles, then the lines. */
      entities: SketchEntity[];
      type:
        | 'coincident'
        | 'concentric'
        | 'equal'
        | 'horizontal'
        | 'midpoint'
        | 'parallel'
        | 'perpendicular'
        | 'tangent'
        | 'vertical';
    };

/** Part of a shape. The points of a shape are numbered like its edges, its center comes last. */
export type SketchEntity = {
  index: number;
  kind: 'edge' | 'point' | 'shape';
  shape: number;
};

/** What a solid is made from. */
export type SketchProfile = {
  /**
   * Closed shapes of the sketch to fill, without the ones they contain. By
   * default, all of them except the holes.
   */
  profiles?: number[];
  sketchId: string;
};

export type SketchShape = {
  /** Only there to place the other shapes, or as an axis. */
  construction?: boolean;
  /** Edge of a body it follows: it is only there to be measured from. */
  source?: EdgeRef;
} & (
  | { diameter: number; type: 'circle'; x: number; y: number }
  | { height: number; type: 'rectangle'; width: number; x: number; y: number }
  /** A line has two points, and a polyline is always closed. */
  | { points: Point2[]; type: 'line' | 'polyline' }
);

export type SketchSize = {
  entities: SketchEntity[];
  /** The supplement is the angle once the second line is reversed. */
  measure: 'angle' | 'distance' | 'horizontal' | 'supplement' | 'vertical';
  /** Position of the text from the middle of what is measured. */
  offset: Point2;
  type: 'size';
  value: number;
};

/** What becomes of the solid a feature creates. */
export type SolidResult = {
  operation: BooleanOperation | 'new';
  targetId: string;
};
