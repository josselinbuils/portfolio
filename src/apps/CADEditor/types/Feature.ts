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
      /** Around the place where the body goes. */
      angle: number;
      distance: number;
      /** Undefined as long as the user has not picked it, like the other one. */
      from?: SeatRef;
      isFlipped: boolean;
      to?: SeatRef;
      type: 'assemble';
    }
  | {
      /** Data URL of the file. */
      data: string;
      format: FileFormat;
      type: 'import';
    }
  | {
      angle: number;
      axis: PatternAxis;
      /** With the original. */
      count: number;
      layout: 'circle' | 'row';
      /** Only used for a body, a feature is repeated with its own operation. */
      operation: 'join' | 'new';
      source: PatternSource;
      spacing: number;
      type: 'pattern';
    }
  | {
      bodyId: string;
      operation: 'join' | 'new';
      plane: BasePlane | FaceRef;
      type: 'mirror';
    }
  | { edges: EdgeRef[]; size: number; type: 'chamfer' | 'fillet' }
  | (SketchContent & {
      offset: number;
      plane: BasePlane | FaceRef;
      type: 'sketch';
    })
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

/** Goes through the origin, or through what was picked on a body. */
export type PatternAxis = 'X' | 'Y' | 'Z' | SeatRef;

export type PatternSource = { id: string; kind: 'body' | 'feature' };

export type Point2 = [number, number];

export type Point3 = [number, number, number];

export type Position = { x: number; y: number; z: number };

/** One of the axes of the sketch, or one of its lines. */
export type RevolveAxis = 'horizontal' | 'vertical' | SketchEntity;

/** Where a body can be assembled: a face, or the edge of a circle. */
export type SeatRef = EdgeRef & {
  kind: 'edge' | 'face';
  /** Only for the planar faces. */
  normal?: Point3;
};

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

export type SketchContent = {
  constraints?: SketchConstraint[];
  shapes: SketchShape[];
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
  /** The height is the one above the line of its two ends, positive on its left. */
  | { height: number; points: Point2[]; type: 'arc' }
  | {
      /** Heights of the sides that are arcs, only in the closed shapes of a sketch. */
      heights?: number[];
      points: Point2[];
      /** Always closed. */
      type: 'polyline';
    }
  | { points: Point2[]; type: 'line' }
);

export type SketchSize = {
  entities: SketchEntity[];
  /**
   * The supplement is the angle once the second line is reversed. A fillet is
   * the radius of a corner: the one of a shape, or the ends of two lines.
   */
  measure:
    'angle' | 'distance' | 'fillet' | 'horizontal' | 'supplement' | 'vertical';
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
