export type BasePlane = 'XY' | 'XZ' | 'YZ';

/** Bodies that the list shows together. */
export type BodyGroup = { id: string; name: string };

/** What is not set is the look the body has by default. */
export type BodyLook = { color?: string; material?: MaterialId };

export type BooleanOperation = 'cut' | 'intersect' | 'join';

/** One of the two ends of an edge. */
export type CornerRef = EdgeRef & {
  end: 'first' | 'last';
  kind: 'corner';
  point: Point3;
};

/** Edge picked on a body, with what is needed to find it again after a rebuild. */
export type EdgeRef = {
  bodyId: string;
  center: Point3;
  count: number;
  index: number;
};

/** Where an extrusion stops. */
export type ExtrusionEnd = {
  /** How much further it goes. */
  offset: number;
  /** Undefined as long as the user has not picked it. */
  ref?: CornerRef | (SeatRef & { kind: 'face' });
};

/** How far an extrusion goes on one side of its start. */
export type ExtrusionExtent = {
  distance: number;
  /** Replaces the distance. */
  end?: ExtrusionEnd;
  throughAll: boolean;
};

/** Where an extrusion starts. The offset is along the normal of its profile. */
export type ExtrusionStart = {
  /** Undefined as long as the user has not picked it. */
  face?: FaceRef;
  from: 'face' | 'profile';
  offset: number;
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
  | (Followers &
      Position & {
        bodyId: string;
        /** Takes every body that exists at this step. */
        isAll?: boolean;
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
        /** What is revolved when no sketch is set. */
        face?: FaceRef;
        /** Turns the other way. */
        isFlipped?: boolean;
        /** Half of the angle on each side. */
        isSymmetric?: boolean;
        type: 'revolve';
      })
  | (ExtrusionExtent &
      SketchProfile &
      SolidResult & {
        /** What is extruded when no sketch is set. */
        face?: FaceRef;
        /** Half of the distance on each side. */
        isSymmetric?: boolean;
        /** Its distance is positive the other way than the first side. */
        otherSide?: ExtrusionExtent;
        /** The profile itself by default. */
        start?: ExtrusionStart;
        type: 'extrude';
      })
  | (Followers & {
      /** Around the place where the body goes. */
      angle: number;
      distance: number;
      /** Undefined as long as the user has not picked it, like the other one. */
      from?: SeatRef;
      isFlipped: boolean;
      to?: SeatRef;
      type: 'assemble';
    })
  | {
      /** Data URL of the file. */
      data: string;
      format: FileFormat;
      /** Only when it is known where it comes from. */
      part?: PartCredit;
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
  | (Followers & { bodyId: string; factor: number; type: 'scale' })
  | { edges: EdgeRef[]; size: number; type: 'chamfer' | 'fillet' }
  | {
      /** From the face to the end of the hole, unless it goes through the body. */
      depth: number;
      holes: Hole[];
      kind: HoleKind;
      /** Added to the sizes of the screw, as the printers make the holes too small. */
      play: number;
      screw: ScrewSize;
      throughAll: boolean;
      type: 'hole';
    }
  | {
      /** From the end that would not be chosen otherwise. */
      isFlipped: boolean;
      isLeftHanded: boolean;
      /** As long as the cylinder, instead of the length. */
      isWhole: boolean;
      length: number;
      /** Undefined as long as the user has not picked it. */
      on?: SeatRef;
      pitch: number;
      /** Added to the diameter of a hole, as the printers make them too small. */
      play: number;
      type: 'thread';
    }
  | {
      /** Undefined, like what else can be found in the model, as long as the user has not chosen it. */
      hasInsert?: boolean;
      hasNut?: boolean;
      hasWasher: boolean;
      head?: ScrewHead;
      /** One of the round faces of each of them. */
      holes: SeatRef[];
      /** Bodies that were hidden when the holes were picked: the screws do not take them into account. */
      ignoredIds: string[];
      /** Also in the other holes of the same bodies that are like these ones. */
      isAll: boolean;
      /** The head is not on the side that would be chosen otherwise. */
      isFlipped: boolean;
      length?: number;
      thread?: ThreadSize;
      type: 'screw';
    }
  | { bodyIds: string[]; type: 'deleteBody' }
  | { faces: SeatRef[]; type: 'deleteFace' }
  | {
      /** Empty as long as the user has not picked it. */
      bodyId: string;
      /** The ones that are left open, a closed body has none. */
      faces: SeatRef[];
      /** Of the walls. */
      thickness: number;
      type: 'hollow';
    }
  | {
      /** Empty as long as the user has not picked it. */
      bodyId: string;
      /** Around the lip or the pins, and at their end. */
      gap: number;
      /** Of the cut, from the lowest point of the body. */
      height: number;
      /** The height goes down from the face of the plane instead. */
      isFromFace?: boolean;
      join: 'lip' | 'none' | 'pins';
      /** Height of the lip. */
      lip: number;
      /** Diameter of the pins. */
      pin: number;
      /** The lid is on the side that its normal points to. */
      plane: BasePlane | FaceRef;
      type: 'lid';
    }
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
  /** Given by the user, from the outermost one. By default, the bodies of a file are a group. */
  bodyGroups?: Record<string, BodyGroup[]>;
  /** Given by the user or by an imported file, like the names. */
  bodyLooks?: Record<string, BodyLook>;
  /** Given by the user, the others come from the name of the feature. */
  bodyNames?: Record<string, string>;
  id: string;
  name: string;
  /** Flat face that each body lies on when it is printed. */
  printFaces?: Record<string, FaceRef>;
  suppressed?: boolean;
};

export type FeatureOf<Type extends FeatureType> = Extract<
  Feature,
  { type: Type }
>;

export type FeatureType = Feature['type'];

export type FileFormat = '3mf' | 'step' | 'stl';

/** What moves with a body. */
export type Followers = {
  /** Whether its group does. */
  isWhole?: boolean;
  /** The rest of the group. Undefined for the bodies of a file, which may have others later. */
  otherBodyIds?: string[];
};

/** Where a hole starts on a flat face. */
export type Hole = {
  face: FaceRef;
  /** On the plane of the face, once what it is placed from no longer exists. */
  point: Point2;
  sizes?: [HoleSize, HoleSize];
};

export type HoleKind =
  'counterbore' | 'countersunk' | 'insert' | 'nut' | 'plain';

/**
 * Distance of a hole from a straight edge. From a round edge or from a point of a
 * sketch, the first one is horizontal and the second one is vertical.
 */
export type HoleSize = {
  /** Its sign is the side of the hole. */
  distance: number;
  from: EdgeRef | SketchPointRef;
};

export type MaterialId =
  | 'aluminium'
  | 'brass'
  | 'copper'
  | 'glass'
  | 'matte'
  | 'plastic'
  | 'rubber'
  | 'steel';

/** Where a part of the library, or a model of another site, comes from. */
export type PartCredit = {
  /** In the catalogue: the models of the other sites have none. */
  id?: string;
  licence?: string;
  name: string;
  source: string;
  /** Of the model, or of the file that the part was made from when the catalogue tells it. */
  sourceUrl?: string;
};

/** Goes through the origin, or through what was picked on a body. */
export type PatternAxis = 'X' | 'Y' | 'Z' | SeatRef;

export type PatternSource = { id: string; kind: 'body' | 'feature' };

/** Closed line made of straight lines and of smooth curves. */
export type PictureOutline = {
  /** Positions of the points where the direction changes. A single curve goes through the ones in between. */
  corners: number[];
  points: Point2[];
};

export type Point2 = [number, number];

export type Point3 = [number, number, number];

export type Position = { x: number; y: number; z: number };

/**
 * One of the axes of the sketch, one of its lines, the one of another sketch, or
 * a straight edge or a round part of a body. It is projected on the profile.
 */
export type RevolveAxis =
  'horizontal' | 'vertical' | SeatRef | SketchEntity | SketchLineRef;

export type ScrewHead = 'button' | 'cap' | 'countersunk' | 'hex';

export type ScrewSize = 'M2' | 'M2.5' | 'M3' | 'M4' | 'M5';

/** Any face, or the edge of a circle: where a body can be assembled. */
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

/** Line of a sketch that is not the one of the profile. */
export type SketchLineRef = SketchEntity & { sketchId: string };

/** The count is the one of the shapes of the sketch. */
export type SketchPointRef = SketchEntity & { count: number; sketchId: string };

/** What a solid is made from. */
export type SketchProfile = {
  /** Used with it. They all go the way of the first one. */
  otherProfiles?: { profiles?: number[]; sketchId: string }[];
  /**
   * Areas of the sketch to fill, without the ones they contain. By default, what
   * its shapes cover except their holes.
   */
  profiles?: number[];
  sketchId: string;
};

export type SketchShape = {
  /** Only there to place the other shapes, or as an axis. */
  construction?: boolean;
  /** Bounds what is filled although it follows a body. */
  isDrawn?: boolean;
  /** Edge of a body it follows: it is only there to be measured from by default. */
  source?: EdgeRef;
} & (
  | { diameter: number; type: 'circle'; x: number; y: number }
  | { height: number; type: 'rectangle'; width: number; x: number; y: number }
  /** The height is the one above the line of its two ends, positive on its left. */
  | { height: number; points: Point2[]; type: 'arc' }
  | {
      /** Control points of the sides that are Bézier curves, only in the areas of a sketch. */
      controls?: ([Point2, Point2] | undefined)[];
      /** Heights of the sides that are arcs, only in the areas of a sketch. */
      heights?: number[];
      points: Point2[];
      /** Always closed. */
      type: 'polyline';
    }
  | {
      /** What was traced, from the first point: the second one is at [1, 0]. */
      outlines: PictureOutline[];
      /** Both ends of the bottom of its frame. */
      points: Point2[];
      /** Height of its frame for a width of 1. */
      ratio: number;
      type: 'picture';
    }
  | {
      isClosed?: boolean;
      /** The smooth curve goes through all of them. */
      points: Point2[];
      type: 'spline';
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
  /** Bodies that are changed too. A join makes a single body of all of them. */
  otherTargetIds?: string[];
  targetId: string;
};

/** The holes that the app makes are only for the first ones. */
export type ThreadSize = 'M6' | 'M8' | ScrewSize;
