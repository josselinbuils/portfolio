import {
  type BitmapHandle,
  type DocumentHandle,
  type PageHandle,
  type Pointer,
  type TextPageHandle,
} from './handles';

/** Functions of the wasm that the core uses. Booleans are numbers, 0 being false. */
export type CoreFunctions = {
  EPDF_GetPageUserUnitByIndex: (
    document: DocumentHandle,
    index: number,
    unit: Pointer,
  ) => number;
  EPDF_IsEncrypted: (document: DocumentHandle) => number;
  EPDF_UnlockOwnerPermissions: (
    document: DocumentHandle,
    password: Pointer,
  ) => number;
  EPDFDoc_GetPageObjectNumberByIndex: (
    document: DocumentHandle,
    index: number,
  ) => number;
  /** Reads nothing of the page until something of its content is asked for. */
  EPDFDoc_StartLoadPageByObjectNumber: (
    document: DocumentHandle,
    objectNumber: number,
    isUpright: number,
  ) => PageHandle;
  EPDFText_GetPageGeometry: (
    textPage: TextPageHandle,
    start: number,
    count: number,
    geometry: Pointer,
  ) => number;
  FPDF_CloseDocument: (document: DocumentHandle) => void;
  FPDF_ClosePage: (page: PageHandle) => void;
  FPDF_GetDocPermissions: (document: DocumentHandle) => number;
  FPDF_GetFormType: (document: DocumentHandle) => number;
  FPDF_GetLastError: () => number;
  FPDF_GetMetaText: (
    document: DocumentHandle,
    tag: Pointer,
    buffer: Pointer,
    size: number,
  ) => number;
  FPDF_GetPageBoundingBox: (page: PageHandle, rectangle: Pointer) => number;
  FPDF_GetPageCount: (document: DocumentHandle) => number;
  FPDF_GetPageSizeByIndexF: (
    document: DocumentHandle,
    index: number,
    size: Pointer,
  ) => number;
  FPDF_GetSecurityHandlerRevision: (document: DocumentHandle) => number;
  FPDF_GetSignatureCount: (document: DocumentHandle) => number;
  FPDF_InitLibraryWithConfig: (config: Pointer) => void;
  FPDF_LoadCustomDocument: (
    fileAccess: Pointer,
    password: Pointer,
  ) => DocumentHandle;
  FPDF_LoadPage: (document: DocumentHandle, index: number) => PageHandle;
  FPDF_RenderPageBitmap: (
    bitmap: BitmapHandle,
    page: PageHandle,
    x: number,
    y: number,
    width: number,
    height: number,
    rotation: number,
    flags: number,
  ) => void;
  FPDFBitmap_Create: (
    width: number,
    height: number,
    hasAlpha: number,
  ) => BitmapHandle;
  FPDFBitmap_Destroy: (bitmap: BitmapHandle) => void;
  FPDFBitmap_FillRect: (
    bitmap: BitmapHandle,
    x: number,
    y: number,
    width: number,
    height: number,
    color: number,
  ) => number;
  FPDFBitmap_GetBuffer: (bitmap: BitmapHandle) => Pointer;
  FPDFPage_GetRotation: (page: PageHandle) => number;
  FPDFText_ClosePage: (textPage: TextPageHandle) => void;
  FPDFText_CountChars: (textPage: TextPageHandle) => number;
  FPDFText_GetUnicode: (textPage: TextPageHandle, charIndex: number) => number;
  FPDFText_IsHyphen: (textPage: TextPageHandle, charIndex: number) => number;
  FPDFText_LoadPage: (page: PageHandle) => TextPageHandle;
};
