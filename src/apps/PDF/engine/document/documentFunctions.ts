import {
  type ActionHandle,
  type AnnotationHandle,
  type BookmarkHandle,
  type DestinationHandle,
  type DocumentHandle,
  type FormHandle,
  type LinkHandle,
  type PageHandle,
  type PageObjectHandle,
  type Pointer,
} from '../core/handles';

/** Functions of the wasm that the pages, forms, annotations and saving use. Booleans are numbers, 0 being false. */
export type DocumentFunctions = {
  EPDF_FreeBuffer: (buffer: Pointer) => void;
  EPDF_GetPageRotateByIndex: (
    document: DocumentHandle,
    index: number,
    rotation: Pointer,
  ) => number;
  EPDF_GetPageTabOrderByIndex: (
    document: DocumentHandle,
    index: number,
    buffer: Pointer,
    size: number,
  ) => number;
  EPDF_SaveDocumentToOwnedBuffer: (
    document: DocumentHandle,
    flags: number,
    size: Pointer,
  ) => Pointer;
  EPDF_SetMetaText: (
    document: DocumentHandle,
    tag: Pointer,
    text: Pointer,
  ) => number;
  EPDFAction_CreateGoTo: (
    document: DocumentHandle,
    destination: DestinationHandle,
  ) => ActionHandle;
  EPDFAnnot_ClearColor: (annotation: AnnotationHandle, type: number) => number;
  EPDFAnnot_ClearRectangleDifferences: (annotation: AnnotationHandle) => number;
  EPDFAnnot_ExportAppearance: (
    annotation: AnnotationHandle,
    angle: number,
    box: Pointer,
  ) => DocumentHandle;
  EPDFAnnot_GenerateAppearance: (annotation: AnnotationHandle) => number;
  EPDFAnnot_GenerateFormFieldAP: (annotation: AnnotationHandle) => number;
  EPDFAnnot_GetBorderStyle: (
    annotation: AnnotationHandle,
    width: Pointer,
  ) => number;
  EPDFAnnot_GetColor: (
    annotation: AnnotationHandle,
    type: number,
    red: Pointer,
    green: Pointer,
    blue: Pointer,
  ) => number;
  EPDFAnnot_GetDefaultAppearance: (
    annotation: AnnotationHandle,
    font: Pointer,
    size: Pointer,
    red: Pointer,
    green: Pointer,
    blue: Pointer,
  ) => number;
  EPDFAnnot_GetLineEndings: (
    annotation: AnnotationHandle,
    start: Pointer,
    end: Pointer,
  ) => number;
  EPDFAnnot_GetMKColor: (
    annotation: AnnotationHandle,
    type: number,
    red: Pointer,
    green: Pointer,
    blue: Pointer,
  ) => number;
  EPDFAnnot_GetMKRotation: (annotation: AnnotationHandle) => number;
  EPDFAnnot_GetMKText: (
    annotation: AnnotationHandle,
    type: number,
    buffer: Pointer,
    size: number,
  ) => number;
  EPDFAnnot_GetObjectNumber: (annotation: AnnotationHandle) => number;
  EPDFAnnot_GetOpacity: (
    annotation: AnnotationHandle,
    opacity: Pointer,
  ) => number;
  EPDFAnnot_GetRect: (
    annotation: AnnotationHandle,
    rectangle: Pointer,
  ) => number;
  EPDFAnnot_GetRectangleDifferences: (
    annotation: AnnotationHandle,
    left: Pointer,
    bottom: Pointer,
    right: Pointer,
    top: Pointer,
  ) => number;
  EPDFAnnot_GetStructurePosition: (
    annotation: AnnotationHandle,
    buffer: Pointer,
    count: number,
  ) => number;
  EPDFAnnot_GetTextAlignment: (annotation: AnnotationHandle) => number;
  EPDFAnnot_HasAppearanceStream: (
    annotation: AnnotationHandle,
    mode: number,
  ) => number;
  EPDFAnnot_RemoveDest: (annotation: AnnotationHandle) => number;
  EPDFAnnot_RemoveKey: (annotation: AnnotationHandle, key: Pointer) => number;
  EPDFAnnot_SetAction: (
    annotation: AnnotationHandle,
    action: ActionHandle,
  ) => number;
  EPDFAnnot_SetAppearanceFromPage: (
    annotation: AnnotationHandle,
    source: DocumentHandle,
    index: number,
  ) => number;
  EPDFAnnot_SetBorderStyle: (
    annotation: AnnotationHandle,
    style: number,
    width: number,
  ) => number;
  EPDFAnnot_SetColor: (
    annotation: AnnotationHandle,
    type: number,
    red: number,
    green: number,
    blue: number,
  ) => number;
  EPDFAnnot_SetDefaultAppearance: (
    annotation: AnnotationHandle,
    font: number,
    size: number,
    red: number,
    green: number,
    blue: number,
  ) => number;
  EPDFAnnot_SetLine: (
    annotation: AnnotationHandle,
    start: Pointer,
    end: Pointer,
  ) => number;
  EPDFAnnot_SetLineEndings: (
    annotation: AnnotationHandle,
    start: number,
    end: number,
  ) => number;
  EPDFAnnot_SetMKColor: (
    annotation: AnnotationHandle,
    type: number,
    red: number,
    green: number,
    blue: number,
  ) => number;
  EPDFAnnot_SetMKRotation: (
    annotation: AnnotationHandle,
    degrees: number,
  ) => number;
  EPDFAnnot_SetMKText: (
    annotation: AnnotationHandle,
    type: number,
    text: Pointer,
  ) => number;
  EPDFAnnot_SetName: (annotation: AnnotationHandle, name: Pointer) => number;
  EPDFAnnot_SetOpacity: (
    annotation: AnnotationHandle,
    opacity: number,
  ) => number;
  EPDFAnnot_SetRect: (
    annotation: AnnotationHandle,
    rectangle: Pointer,
  ) => number;
  EPDFAnnot_SetTextAlignment: (
    annotation: AnnotationHandle,
    alignment: number,
  ) => number;
  EPDFAnnot_SetVertices: (
    annotation: AnnotationHandle,
    points: Pointer,
    count: number,
  ) => number;
  EPDFCatalog_GetMetadata: (
    document: DocumentHandle,
    buffer: Pointer,
    size: number,
  ) => number;
  EPDFCatalog_SetMetadata: (
    document: DocumentHandle,
    data: Pointer,
    size: number,
  ) => number;
  EPDFDest_CreateViewByObjectNumber: (
    document: DocumentHandle,
    pageNumber: number,
    view: number,
    parameters: Pointer,
    count: number,
  ) => DestinationHandle;
  EPDFDest_CreateXYZByObjectNumber: (
    document: DocumentHandle,
    pageNumber: number,
    hasX: number,
    x: number,
    hasY: number,
    y: number,
    hasZoom: number,
    zoom: number,
  ) => DestinationHandle;
  EPDFDest_GetViewNullParams: (destination: DestinationHandle) => number;
  EPDFDoc_ClearMissingCharacters: (document: DocumentHandle) => void;
  EPDFDoc_GetImportFieldRoots: (
    document: DocumentHandle,
    indexes: Pointer,
    count: number,
    buffer: Pointer,
    size: number,
  ) => number;
  EPDFDoc_GetMissingCharacter: (
    document: DocumentHandle,
    index: number,
    buffer: Pointer,
    size: number,
  ) => number;
  EPDFDoc_GetPageLabelSectionAt: (
    document: DocumentHandle,
    index: number,
    prefix: Pointer,
    size: number,
    firstPage: Pointer,
    style: Pointer,
    firstNumber: Pointer,
  ) => number;
  EPDFDoc_GetPageLabelSectionCount: (document: DocumentHandle) => number;
  EPDFDoc_ImportPages: (
    target: DocumentHandle,
    source: DocumentHandle,
    indexes: Pointer,
    count: number,
    targetIndex: number,
    objectNumbers: Pointer,
  ) => number;
  EPDFDoc_SetFontEmbeddingPolicy: (
    document: DocumentHandle,
    policy: number,
  ) => number;
  EPDFDoc_SetPageLabelSections: (
    document: DocumentHandle,
    firstPages: Pointer,
    styles: Pointer,
    firstNumbers: Pointer,
    prefixes: Pointer,
    count: number,
  ) => number;
  EPDFDoc_SetPageRotationByObjectNumber: (
    document: DocumentHandle,
    objectNumber: number,
    rotation: number,
  ) => number;
  EPDFFont_AddFallbackFont: (font: number, tier: number) => number;
  EPDFFont_ClearFallbackFonts: () => void;
  EPDFFont_RegisterMemFont: (
    family: Pointer,
    weight: number,
    isItalic: number,
    data: Pointer,
    size: number,
  ) => number;
  EPDFForm_AttachWidget: (
    document: DocumentHandle,
    fieldNumber: number,
    widgetNumber: number,
    state: Pointer,
    value: Pointer,
    splitNumber: number,
  ) => number;
  EPDFForm_CloseModel: (form: FormHandle) => void;
  EPDFForm_CountFieldDefaultValues: (form: FormHandle, field: number) => number;
  EPDFForm_CountFieldOptions: (form: FormHandle, field: number) => number;
  EPDFForm_CountFields: (form: FormHandle) => number;
  EPDFForm_CountFieldValues: (form: FormHandle, field: number) => number;
  EPDFForm_CountFieldWidgets: (form: FormHandle, field: number) => number;
  EPDFForm_CreateField: (
    document: DocumentHandle,
    family: number,
    name: Pointer,
    objectNumber: number,
  ) => number;
  EPDFForm_GetFieldAlternateName: (
    form: FormHandle,
    field: number,
    buffer: Pointer,
    size: number,
  ) => number;
  EPDFForm_GetFieldDefaultValueAt: (
    form: FormHandle,
    field: number,
    value: number,
    buffer: Pointer,
    size: number,
  ) => number;
  EPDFForm_GetFieldDefaultValueKind: (
    form: FormHandle,
    field: number,
  ) => number;
  EPDFForm_GetFieldFamily: (form: FormHandle, field: number) => number;
  EPDFForm_GetFieldFlags: (form: FormHandle, field: number) => number;
  EPDFForm_GetFieldIndexByObjNum: (
    form: FormHandle,
    objectNumber: number,
  ) => number;
  EPDFForm_GetFieldMaxLen: (form: FormHandle, field: number) => number;
  EPDFForm_GetFieldName: (
    form: FormHandle,
    field: number,
    buffer: Pointer,
    size: number,
  ) => number;
  EPDFForm_GetFieldObjNum: (form: FormHandle, field: number) => number;
  EPDFForm_GetFieldOptionLabel: (
    form: FormHandle,
    field: number,
    option: number,
    buffer: Pointer,
    size: number,
  ) => number;
  EPDFForm_GetFieldOptionValue: (
    form: FormHandle,
    field: number,
    option: number,
    buffer: Pointer,
    size: number,
  ) => number;
  EPDFForm_GetFieldPartialName: (
    document: DocumentHandle,
    objectNumber: number,
    buffer: Pointer,
    size: number,
  ) => number;
  EPDFForm_GetFieldValueAt: (
    form: FormHandle,
    field: number,
    value: number,
    buffer: Pointer,
    size: number,
  ) => number;
  EPDFForm_GetFieldValueKind: (form: FormHandle, field: number) => number;
  EPDFForm_GetFieldWidgetObjNum: (
    form: FormHandle,
    field: number,
    widget: number,
  ) => number;
  EPDFForm_GetFieldWidgetOnState: (
    form: FormHandle,
    field: number,
    widget: number,
    buffer: Pointer,
    size: number,
  ) => number;
  EPDFForm_GetFieldWidgetPageObjNum: (
    form: FormHandle,
    field: number,
    widget: number,
  ) => number;
  EPDFForm_GetFieldWidgetRect: (
    form: FormHandle,
    field: number,
    widget: number,
    rectangle: Pointer,
  ) => number;
  EPDFForm_GetNeedAppearances: (form: FormHandle) => number;
  EPDFForm_IsFieldOptionSelected: (
    form: FormHandle,
    field: number,
    option: number,
  ) => number;
  EPDFForm_IsFieldWidgetChecked: (
    form: FormHandle,
    field: number,
    widget: number,
  ) => number;
  EPDFForm_LoadModel: (document: DocumentHandle) => FormHandle;
  EPDFForm_SetFieldDefaultValue: (
    document: DocumentHandle,
    objectNumber: number,
    kind: number,
    values: Pointer,
    count: number,
  ) => number;
  EPDFForm_SetFieldFlags: (
    document: DocumentHandle,
    objectNumber: number,
    addedFlags: number,
    removedFlags: number,
  ) => number;
  EPDFForm_SetFieldMaxLen: (
    document: DocumentHandle,
    objectNumber: number,
    length: number,
  ) => number;
  EPDFForm_SetFieldName: (
    document: DocumentHandle,
    objectNumber: number,
    name: Pointer,
  ) => number;
  EPDFForm_SetFieldOptions: (
    document: DocumentHandle,
    objectNumber: number,
    labels: Pointer,
    values: Pointer,
    count: number,
  ) => number;
  EPDFForm_SetFieldSelectedIndices: (
    document: DocumentHandle,
    objectNumber: number,
    indexes: Pointer,
    count: number,
  ) => number;
  EPDFForm_SetFieldValue: (
    document: DocumentHandle,
    objectNumber: number,
    kind: number,
    values: Pointer,
    count: number,
  ) => number;
  EPDFForm_SetFieldWidgetsChecked: (
    document: DocumentHandle,
    objectNumber: number,
    states: Pointer,
    stateCount: number,
    widgets: Pointer,
    size: number,
    count: Pointer,
  ) => number;
  EPDFOutline_CreateItem: (
    document: DocumentHandle,
    objectNumber: number,
    parent: number,
    previous: number,
    title: Pointer,
  ) => number;
  EPDFOutline_DeleteItem: (
    document: DocumentHandle,
    objectNumber: number,
  ) => number;
  EPDFOutline_GetObjectNumber: (bookmark: BookmarkHandle) => number;
  EPDFOutline_SetAction: (
    document: DocumentHandle,
    objectNumber: number,
    action: ActionHandle,
  ) => number;
  EPDFOutline_SetOpen: (
    document: DocumentHandle,
    objectNumber: number,
    isOpen: number,
  ) => number;
  EPDFPage_CreateAnnotRaw: (
    document: DocumentHandle,
    page: number,
    type: number,
    objectNumber: number,
  ) => AnnotationHandle;
  EPDFPage_GetAnnotCountRaw: (document: DocumentHandle, page: number) => number;
  EPDFPage_GetAnnotIndexByObjectNumberRaw: (
    document: DocumentHandle,
    page: number,
    objectNumber: number,
  ) => number;
  EPDFPage_GetAnnotRaw: (
    document: DocumentHandle,
    page: number,
    index: number,
  ) => AnnotationHandle;
  EPDFPage_InsertBlankRaw: (
    document: DocumentHandle,
    index: number,
    width: number,
    height: number,
    objectNumber: number,
  ) => number;
  EPDFPage_MoveAnnotsRaw: (
    document: DocumentHandle,
    page: number,
    indexes: Pointer,
    count: number,
    index: number,
  ) => number;
  EPDFPage_PromoteInlineAnnotsRaw: (
    document: DocumentHandle,
    page: number,
  ) => number;
  EPDFPage_ResetRenderCache: (page: PageHandle) => number;
  FPDF_GetFileVersion: (document: DocumentHandle, version: Pointer) => number;
  FPDFAction_GetDest: (
    document: DocumentHandle,
    action: ActionHandle,
  ) => DestinationHandle;
  FPDFAction_GetType: (action: ActionHandle) => number;
  FPDFAction_GetURIPath: (
    document: DocumentHandle,
    action: ActionHandle,
    buffer: Pointer,
    size: number,
  ) => number;
  FPDFAnnot_AddInkStroke: (
    annotation: AnnotationHandle,
    points: Pointer,
    count: number,
  ) => number;
  FPDFAnnot_AppendAttachmentPoints: (
    annotation: AnnotationHandle,
    points: Pointer,
  ) => number;
  FPDFAnnot_AppendObject: (
    annotation: AnnotationHandle,
    object: PageObjectHandle,
  ) => number;
  FPDFAnnot_CountAttachmentPoints: (annotation: AnnotationHandle) => number;
  FPDFAnnot_GetAttachmentPoints: (
    annotation: AnnotationHandle,
    index: number,
    points: Pointer,
  ) => number;
  FPDFAnnot_GetFlags: (annotation: AnnotationHandle) => number;
  FPDFAnnot_GetInkListCount: (annotation: AnnotationHandle) => number;
  FPDFAnnot_GetInkListPath: (
    annotation: AnnotationHandle,
    index: number,
    points: Pointer,
    count: number,
  ) => number;
  FPDFAnnot_GetLine: (
    annotation: AnnotationHandle,
    start: Pointer,
    end: Pointer,
  ) => number;
  FPDFAnnot_GetLink: (annotation: AnnotationHandle) => LinkHandle;
  FPDFAnnot_GetLinkedAnnot: (
    annotation: AnnotationHandle,
    key: Pointer,
  ) => AnnotationHandle;
  FPDFAnnot_GetStringValue: (
    annotation: AnnotationHandle,
    key: Pointer,
    buffer: Pointer,
    size: number,
  ) => number;
  FPDFAnnot_GetSubtype: (annotation: AnnotationHandle) => number;
  FPDFAnnot_GetVertices: (
    annotation: AnnotationHandle,
    points: Pointer,
    count: number,
  ) => number;
  FPDFAnnot_HasKey: (annotation: AnnotationHandle, key: Pointer) => number;
  FPDFAnnot_RemoveInkList: (annotation: AnnotationHandle) => number;
  FPDFAnnot_SetAttachmentPoints: (
    annotation: AnnotationHandle,
    index: number,
    points: Pointer,
  ) => number;
  FPDFAnnot_SetFlags: (annotation: AnnotationHandle, flags: number) => number;
  FPDFAnnot_SetStringValue: (
    annotation: AnnotationHandle,
    key: Pointer,
    text: Pointer,
  ) => number;
  FPDFAttachment_SetFile: (
    attachment: Pointer,
    document: DocumentHandle,
    data: Pointer,
    size: number,
  ) => number;
  FPDFBookmark_GetAction: (bookmark: BookmarkHandle) => ActionHandle;
  FPDFBookmark_GetCount: (bookmark: BookmarkHandle) => number;
  FPDFBookmark_GetDest: (
    document: DocumentHandle,
    bookmark: BookmarkHandle,
  ) => DestinationHandle;
  FPDFBookmark_GetFirstChild: (
    document: DocumentHandle,
    bookmark: BookmarkHandle | 0,
  ) => BookmarkHandle;
  FPDFBookmark_GetNextSibling: (
    document: DocumentHandle,
    bookmark: BookmarkHandle,
  ) => BookmarkHandle;
  FPDFBookmark_GetTitle: (
    bookmark: BookmarkHandle,
    buffer: Pointer,
    size: number,
  ) => number;
  FPDFDest_GetDestPageIndex: (
    document: DocumentHandle,
    destination: DestinationHandle,
  ) => number;
  FPDFDest_GetLocationInPage: (
    destination: DestinationHandle,
    hasX: Pointer,
    hasY: Pointer,
    hasZoom: Pointer,
    x: Pointer,
    y: Pointer,
    zoom: Pointer,
  ) => number;
  FPDFDest_GetView: (
    destination: DestinationHandle,
    count: Pointer,
    parameters: Pointer,
  ) => number;
  FPDFDoc_AddAttachment: (document: DocumentHandle, name: Pointer) => Pointer;
  FPDFLink_GetAction: (link: LinkHandle) => ActionHandle;
  FPDFLink_GetDest: (
    document: DocumentHandle,
    link: LinkHandle,
  ) => DestinationHandle;
  FPDFPage_CloseAnnot: (annotation: AnnotationHandle) => void;
  FPDFPage_SetRotation: (page: PageHandle, rotation: number) => void;
};
