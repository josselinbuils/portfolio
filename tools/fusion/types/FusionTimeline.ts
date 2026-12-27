import { type Point3 } from '@/apps/CADEditor/types/Feature';

export type FusionAppearance = {
  /** Red, green, blue and opacity, up to 255. */
  color: number[] | null;
  name: string;
};

export type FusionBody = FusionOwner & {
  area: number;
  boundingBox: { max: Point3; min: Point3 };
  isVisible: boolean | null;
  volume: number;
};

/** Constraint or dimension of a sketch. Its other keys name the points and the curves of the sketch. */
export type FusionConstraint = Partial<Record<string, unknown>> & {
  type: string;
};

export type FusionCurve =
  | {
      center: Point3;
      endAngle: number;
      endPoint: Point3;
      normal: Point3;
      radius: number;
      /** Direction of the angle 0. */
      referenceVector: Point3;
      startAngle: number;
      startPoint: Point3;
      type: 'Arc3D';
    }
  | {
      center: Point3;
      endAngle: number;
      majorAxis: Point3;
      majorRadius: number;
      minorRadius: number;
      normal: Point3;
      startAngle: number;
      type: 'EllipticalArc3D';
    }
  | {
      center: Point3;
      majorAxis: Point3;
      majorRadius: number;
      minorRadius: number;
      normal: Point3;
      type: 'Ellipse3D';
    }
  | {
      controlPoints: Point3[];
      degree: number;
      knots: number[];
      type: 'NurbsCurve3D';
      /** Only for the rational ones. */
      weights?: number[];
    }
  | { center: Point3; normal: Point3; radius: number; type: 'Circle3D' }
  | { endPoint: Point3; startPoint: Point3; type: 'Line3D' };

export type FusionDimension = FusionConstraint & {
  isDriving?: boolean;
  orientation?: string;
  textPosition: Point3;
  value: number;
};

export type FusionEdge = {
  body: FusionOwner;
  end: Point3 | null;
  geometry: FusionCurve;
  length: number;
  middle: Point3;
  start: Point3 | null;
  type: 'BRepEdge';
};

export type FusionEdgeSet = {
  distance?: FusionParameter;
  distanceTwo?: FusionParameter;
  edges?: (FusionEdge | FusionFace)[];
  radius?: FusionParameter;
  type: string;
};

export type FusionExtent =
  | { direction: string; type: 'AllExtentDefinition' }
  | {
      distance: FusionParameter;
      isFullLength?: boolean;
      type: 'SymmetricExtentDefinition';
    }
  | { distance: FusionParameter; type: 'DistanceExtentDefinition' }
  | {
      entity: FusionExtentEntity;
      offset: FusionParameter | null;
      type: 'ToEntityExtentDefinition';
    }
  | { isPositiveDirection: boolean; type: 'ThroughAllExtentDefinition' };

export type FusionExtentEntity = FusionFace | FusionPlane | FusionVertex;

export type FusionFace = {
  area: number;
  body: FusionOwner;
  centroid: Point3;
  geometry: { type: string };
  loops?: { edges: FusionCurve[] }[];
  /** At the point, out of the body. */
  normal: Point3 | null;
  /** Somewhere on the face, unlike its centroid. */
  point: Point3;
  type: 'BRepFace';
};

export type FusionLookedBody = FusionBody & {
  appearance?: string | null;
  material?: string | null;
};

/** Where to find a sketch, a feature or a body. */
export type FusionOwner = {
  /** Of its step in the timeline. */
  index?: number;
  name: string;
};

export type FusionParameter = { value: number };

export type FusionPlane = FusionOwner & {
  geometry: { normal: Point3; origin: Point3 };
  type: 'ConstructionPlane';
};

export type FusionProfile = {
  area: number;
  centroid: Point3;
  loops: { curves: { geometry: FusionCurve }[] }[];
  sketch: FusionOwner & { index: number };
  type: 'Profile';
};

export type FusionProfiles =
  FusionFace | FusionProfile | (FusionFace | FusionProfile)[] | null;

/** In its own space, except its origin and its directions. */
export type FusionSketch = {
  constraints: FusionConstraint[];
  curves: FusionSketchCurve[];
  dimensions: FusionDimension[];
  isVisible: boolean | null;
  origin: Point3;
  originPoint: string | null;
  points: { geometry: Point3; id: string }[];
  referencePlane:
    FusionFace | FusionPlane | { type: 'Profile' | 'Sketch' } | null;
  texts: unknown[];
  xDirection: Point3;
  yDirection: Point3;
};

export type FusionSketchCurve = {
  centerSketchPoint?: string;
  endSketchPoint?: string;
  fitPoints?: string[];
  geometry: FusionCurve;
  id: string;
  isConstruction?: boolean;
  /** Projected from something else. */
  isReference?: boolean;
  referencedEntity?: FusionEdge | FusionFace | { type: 'SketchEntity' };
  startSketchPoint?: string;
};

/** In the space of the component. */
export type FusionSketchPoint = {
  geometry: Point3;
  sketch: FusionOwner & { index: number };
};

/** Read with the timeline just before it, except its bodies. */
export type FusionStep =
  | Step<'ChamferFeature', { chamferType: string; edgeSets: FusionEdgeSet[] }>
  | Step<'CopyPasteBody', { sourceBody: FusionBody[] }>
  | Step<'DeleteFaceFeature', { deletedFaces: FusionFace[] }>
  | Step<'ExtrudeFeature', FusionExtrusion>
  | Step<'FilletFeature', { edgeSets: FusionEdgeSet[] }>
  | Step<'HoleFeature', FusionHole>
  | Step<
      'MirrorFeature',
      {
        inputEntities: (FusionBody & { type: string })[];
        isCombine: boolean;
        mirrorPlane: FusionFace | FusionPlane;
      }
    >
  | Step<
      'MoveFeature',
      { inputEntities: (FusionBody & { type: string })[]; transform: number[] }
    >
  | Step<'RemoveFeature', { itemToRemove: FusionOwner & { type: string } }>
  | Step<'RevolveFeature', FusionRevolution>
  | Step<
      'SplitBodyFeature',
      { splitBodies: FusionBody[]; splittingTool: FusionExtentEntity }
    >
  | Step<'ThreadFeature', { isModeled: boolean }>
  | Step<OtherStepType, unknown>
  | (StepBase & { sketch: FusionSketch; type: 'Sketch' });

export type FusionStepOf<Type extends FusionStep['type']> = Extract<
  FusionStep,
  { type: Type }
>;

/** What ExportTimeline.py writes: names of the Fusion API, centimetres and radians. */
export type FusionTimeline = {
  appearances?: FusionAppearance[];
  components: { bodies: FusionLookedBody[] }[];
  format: string;
  timeline: FusionStep[];
  version: number;
};

export type FusionVertex = {
  body: FusionOwner;
  geometry: Point3;
  type: 'BRepVertex';
};

type FusionExtrusion = {
  extentOne: FusionExtent;
  extentTwo: FusionExtent | null;
  isThinExtrude: boolean;
  operation: string;
  participantBodies: FusionBody[];
  profile: FusionProfiles;
  startExtent: {
    entity?: FusionExtentEntity;
    offset?: FusionParameter | null;
  } | null;
  taperAngleOne: FusionParameter | null;
  taperAngleTwo: FusionParameter | null;
};

type FusionHole = {
  counterboreDepth: FusionParameter | null;
  counterboreDiameter: FusionParameter | null;
  countersinkAngle: FusionParameter | null;
  countersinkDiameter: FusionParameter | null;
  /** Into the body. */
  direction: Point3;
  extentDefinition: FusionExtent;
  holeDiameter: FusionParameter;
  holePositionDefinition: {
    sketchPoint?: FusionSketchPoint;
    sketchPoints?: FusionSketchPoint[];
  } | null;
  holeTapType: string;
  holeType: string;
  participantBodies: FusionBody[];
  position: Point3;
  tipAngle: FusionParameter | null;
};

type FusionRevolution = {
  axis:
    | FusionEdge
    | FusionFace
    | {
        geometry: Extract<FusionCurve, { type: 'Line3D' }>;
        id: string;
        sketch: FusionOwner & { index: number };
        type: 'SketchLine';
      }
    | {
        geometry: { direction: Point3; origin: Point3 };
        type: 'ConstructionAxis';
      };
  extentDefinition: {
    angle: FusionParameter;
    isSymmetric: boolean;
    type: string;
  };
  operation: string;
  participantBodies: FusionBody[];
  profile: FusionProfiles;
};

/** What CADEditor has nothing for. */
type OtherStepType =
  | 'Canvas'
  | 'ConstructionPlane'
  | 'Feature'
  | 'MeshConvertFeature'
  | 'MeshGenerateFaceGroupsFeature';

type Step<Type extends string, Inputs> = StepBase & {
  inputs: Inputs;
  type: Type;
};

type StepBase = {
  /** The ones it made or changed, as they are after it. */
  bodies?: FusionBody[] | null;
  index: number;
  isSuppressed?: boolean;
  name: string;
};
