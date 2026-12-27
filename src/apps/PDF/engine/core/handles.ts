export type ActionHandle = Handle<'action'>;
export type AnnotationHandle = Handle<'annotation'>;
export type BitmapHandle = Handle<'bitmap'>;
export type BookmarkHandle = Handle<'bookmark'>;
export type DestinationHandle = Handle<'destination'>;
export type DocumentHandle = Handle<'document'>;
export type FontHandle = Handle<'font'>;
export type FormHandle = Handle<'form'>;

/** The name keeps from giving a page where a document is expected. */
export type Handle<Name extends string> = Pointer & { readonly name: Name };

export type LinkHandle = Handle<'link'>;
export type PageHandle = Handle<'page'>;
export type PageObjectHandle = Handle<'object'>;

/** Address in the memory of the wasm, 0 being none. */
export type Pointer = number;

export type TextPageHandle = Handle<'text'>;
