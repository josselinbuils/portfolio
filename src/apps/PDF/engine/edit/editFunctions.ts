import {
  type BitmapHandle,
  type DocumentHandle,
  type FontHandle,
  type Handle,
  type PageHandle,
  type PageObjectHandle,
  type Pointer,
  type TextPageHandle,
} from '../core/handles';

/** Functions of the wasm that the edits use. Booleans are numbers, 0 being false. */
export type EditFunctions = {
  EPDF_GetMetaKeyCount: (
    document: DocumentHandle,
    isCustomOnly: number,
  ) => number;
  EPDF_GetMetaKeyName: (
    document: DocumentHandle,
    index: number,
    isCustomOnly: number,
    buffer: Pointer,
    size: number,
  ) => number;
  EPDF_PNG_EncodeRGBA: (
    pixels: Pointer,
    width: number,
    height: number,
    stride: number,
    compression: number,
    result: Pointer,
  ) => number;
  EPDFImageObj_SetJpeg: SetPicture;
  EPDFImageObj_SetPng: SetPicture;
  EPDFOutline_SetTitle: (
    document: DocumentHandle,
    objectNumber: number,
    title: Pointer,
  ) => number;
  EPDFText_RedactInQuads: (
    page: PageHandle,
    quads: Pointer,
    count: number,
    areFormsRead: number,
    areAreasBlack: number,
  ) => number;
  FPDF_ImportPagesByIndex: (
    target: DocumentHandle,
    source: DocumentHandle,
    indexes: Pointer,
    count: number,
    targetIndex: number,
  ) => number;
  FPDFClipPath_CountPaths: (clip: ClipHandle) => number;
  FPDFClipPath_CountPathSegments: (clip: ClipHandle, index: number) => number;
  FPDFClipPath_GetPathSegment: (
    clip: ClipHandle,
    pathIndex: number,
    segmentIndex: number,
  ) => PathSegmentHandle;
  FPDFDoc_GetAttachmentCount: (document: DocumentHandle) => number;
  FPDFFont_GetBaseFontName: (
    font: FontHandle,
    buffer: Pointer,
    size: number,
  ) => number;
  FPDFFont_GetFlags: (font: FontHandle) => number;
  FPDFFont_GetGlyphPath: (
    font: FontHandle,
    letter: number,
    size: number,
  ) => GlyphPathHandle;
  FPDFFont_GetIsEmbedded: (font: FontHandle) => number;
  FPDFFormObj_CountObjects: (form: PageObjectHandle) => number;
  FPDFFormObj_GetObject: (
    form: PageObjectHandle,
    index: number,
  ) => PageObjectHandle;
  FPDFFormObj_RemoveObject: (
    form: PageObjectHandle,
    object: PageObjectHandle,
  ) => number;
  FPDFGlyphPath_CountGlyphSegments: (path: GlyphPathHandle) => number;
  FPDFGlyphPath_GetGlyphPathSegment: (
    path: GlyphPathHandle,
    index: number,
  ) => PathSegmentHandle;
  FPDFImageObj_GetImageDataRaw: (
    object: PageObjectHandle,
    buffer: Pointer,
    size: number,
  ) => number;
  FPDFImageObj_GetImageFilter: (
    object: PageObjectHandle,
    index: number,
    buffer: Pointer,
    size: number,
  ) => number;
  FPDFImageObj_GetImageFilterCount: (object: PageObjectHandle) => number;
  FPDFImageObj_GetImageMetadata: (
    object: PageObjectHandle,
    page: PageHandle,
    metadata: Pointer,
  ) => number;
  FPDFImageObj_GetImagePixelSize: (
    object: PageObjectHandle,
    width: Pointer,
    height: Pointer,
  ) => number;
  FPDFImageObj_GetRenderedBitmap: (
    document: DocumentHandle,
    page: PageHandle,
    object: PageObjectHandle,
  ) => BitmapHandle;
  FPDFPage_CountObjects: (page: PageHandle) => number;
  FPDFPage_Delete: (document: DocumentHandle, index: number) => void;
  FPDFPage_GenerateContent: (page: PageHandle) => number;
  FPDFPage_GetObject: (page: PageHandle, index: number) => PageObjectHandle;
  FPDFPage_InsertObjectAtIndex: (
    page: PageHandle,
    object: PageObjectHandle,
    index: number,
  ) => number;
  FPDFPage_New: (
    document: DocumentHandle,
    index: number,
    width: number,
    height: number,
  ) => PageHandle;
  FPDFPage_RemoveObject: (page: PageHandle, object: PageObjectHandle) => number;
  FPDFPageObj_AddMark: (object: PageObjectHandle, name: Pointer) => MarkHandle;
  FPDFPageObj_CountMarks: (object: PageObjectHandle) => number;
  FPDFPageObj_CreateNewRect: (
    left: number,
    bottom: number,
    width: number,
    height: number,
  ) => PageObjectHandle;
  FPDFPageObj_CreateTextObj: (
    document: DocumentHandle,
    font: FontHandle,
    size: number,
  ) => PageObjectHandle;
  FPDFPageObj_Destroy: (object: PageObjectHandle) => void;
  FPDFPageObj_GetBounds: (
    object: PageObjectHandle,
    left: Pointer,
    bottom: Pointer,
    right: Pointer,
    top: Pointer,
  ) => number;
  FPDFPageObj_GetClipPath: (object: PageObjectHandle) => ClipHandle;
  FPDFPageObj_GetFillColor: GetColor;
  FPDFPageObj_GetMark: (object: PageObjectHandle, index: number) => MarkHandle;
  FPDFPageObj_GetMatrix: (object: PageObjectHandle, matrix: Pointer) => number;
  FPDFPageObj_GetRenderedFillPattern: DrawPattern;
  FPDFPageObj_GetRenderedStrokePattern: DrawPattern;
  FPDFPageObj_GetStrokeColor: GetColor;
  FPDFPageObj_GetType: (object: PageObjectHandle) => number;
  FPDFPageObj_NewImageObj: (document: DocumentHandle) => PageObjectHandle;
  FPDFPageObj_RemoveMark: (
    object: PageObjectHandle,
    mark: MarkHandle,
  ) => number;
  FPDFPageObj_SetFillColor: SetColor;
  FPDFPageObj_SetMatrix: (object: PageObjectHandle, matrix: Pointer) => number;
  FPDFPageObj_SetStrokeColor: SetColor;
  FPDFPageObj_TransformClipPath: (
    object: PageObjectHandle,
    a: number,
    b: number,
    c: number,
    d: number,
    e: number,
    f: number,
  ) => void;
  FPDFPageObj_TransformF: (object: PageObjectHandle, matrix: Pointer) => number;
  FPDFPageObjMark_GetName: (
    mark: MarkHandle,
    buffer: Pointer,
    size: number,
    writtenSize: Pointer,
  ) => number;
  FPDFPageObjMark_GetParamIntValue: (
    mark: MarkHandle,
    key: Pointer,
    value: Pointer,
  ) => number;
  FPDFPageObjMark_GetParamStringValue: (
    mark: MarkHandle,
    key: Pointer,
    buffer: Pointer,
    size: number,
    writtenSize: Pointer,
  ) => number;
  FPDFPageObjMark_GetParamValueType: (mark: MarkHandle, key: Pointer) => number;
  FPDFPageObjMark_SetIntParam: (
    document: DocumentHandle,
    object: PageObjectHandle,
    mark: MarkHandle,
    key: Pointer,
    value: number,
  ) => number;
  FPDFPath_GetDrawMode: (
    path: PageObjectHandle,
    fillMode: Pointer,
    isStroked: Pointer,
  ) => number;
  FPDFPath_SetDrawMode: (
    path: PageObjectHandle,
    fillMode: number,
    isStroked: number,
  ) => number;
  FPDFPathSegment_GetPoint: (
    segment: PathSegmentHandle,
    x: Pointer,
    y: Pointer,
  ) => number;
  FPDFText_GetCharOrigin: (
    textPage: TextPageHandle,
    charIndex: number,
    x: Pointer,
    y: Pointer,
  ) => number;
  FPDFText_GetTextObject: (
    textPage: TextPageHandle,
    charIndex: number,
  ) => PageObjectHandle;
  FPDFText_IsGenerated: (textPage: TextPageHandle, charIndex: number) => number;
  FPDFText_LoadFont: (
    document: DocumentHandle,
    data: Pointer,
    size: number,
    type: number,
    isCid: number,
  ) => FontHandle;
  FPDFText_LoadStandardFont: (
    document: DocumentHandle,
    name: Pointer,
  ) => FontHandle;
  FPDFText_SetCharcodes: (
    object: PageObjectHandle,
    codes: Pointer,
    count: number,
  ) => number;
  FPDFText_SetPositions: (
    object: PageObjectHandle,
    positions: Pointer,
    count: number,
  ) => number;
  FPDFText_SetText: (object: PageObjectHandle, text: Pointer) => number;
  FPDFTextObj_GetFont: (object: PageObjectHandle) => FontHandle;
  FPDFTextObj_GetFontSize: (object: PageObjectHandle, size: Pointer) => number;
  FPDFTextObj_GetTextRenderMode: (object: PageObjectHandle) => number;
  FPDFTextObj_SetTextRenderMode: (
    object: PageObjectHandle,
    mode: number,
  ) => number;
};

export type MarkHandle = Handle<'mark'>;

type ClipHandle = Handle<'clip'>;
/** Gives nothing without a drawing repeated like tiles. */
type DrawPattern = (
  document: DocumentHandle,
  object: PageObjectHandle,
) => BitmapHandle | 0;
type GetColor = (
  object: PageObjectHandle,
  red: Pointer,
  green: Pointer,
  blue: Pointer,
  alpha: Pointer,
) => number;
type GlyphPathHandle = Handle<'glyphPath'>;
type PathSegmentHandle = Handle<'pathSegment'>;

type SetColor = (
  object: PageObjectHandle,
  red: number,
  green: number,
  blue: number,
  alpha: number,
) => number;

type SetPicture = (
  pages: Pointer,
  count: number,
  object: PageObjectHandle,
  data: Pointer,
  size: number,
) => number;
