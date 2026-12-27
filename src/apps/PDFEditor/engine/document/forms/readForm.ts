import { type DocumentState } from '../../../types/Document';
import { type FieldId, type FormField } from '../../../types/FormField';
import { type PageId } from '../../../types/Page';
import { type Engine } from '../../core/Engine';
import { type FormHandle } from '../../core/handles';
import { type Pdfium } from '../../core/loadPdfium';
import { readAnnotationText } from '../annotations/annotationProperties';
import { openAnnotation } from '../annotations/openAnnotation';
import { getPendingChanges } from '../getPendingChanges';
import { FLAG_READ_ONLY } from './fieldFlags';
import { withForm } from './withForm';

/** The places of a field are its widgets. */
export type Field = FieldContent & {
  defaultContent: Pick<FieldContent, 'valueKind' | 'values'>;
  flags: number;
  id: FieldId;
  label: string;
  /** 0 for no limit. */
  maxLength: number;
  name: string;
  options: { label: string; value: string }[];
  type: FormField['type'];
  widgets: Widget[];
};

/** What a field holds, as it is in the file. */
export type FieldContent = {
  /** For each place of the field. */
  checked: boolean[];
  /** By place in the options. */
  selectedIndexes: number[];
  valueKind: number;
  values: string[];
};

export type Widget = {
  /** The number of its object, as for the annotations. */
  number: number;
  /** Value of the field when this place is checked. */
  option: string;
  /** Without one, it is not in the document. */
  pageId?: PageId;
};

/** By number that PDFium gives to the kinds of fields. */
const TYPES: Partial<Record<number, FormField['type']>> = {
  1: 'button',
  2: 'checkbox',
  3: 'radio',
  4: 'text',
  5: 'choice',
  6: 'choice',
  7: 'signature',
};

const KIND_TEXT = 1;
const KIND_UNKNOWN = 3;

const forms = new WeakMap<DocumentState, Field[]>();

/** Reads the text of a field in its place, when it is one with it. */
export function readFieldText(
  engine: Engine,
  { id, widgets }: Field,
  key: string,
): string {
  const { pageId } = widgets.find(({ number }) => number === id) ?? {};

  return pageId === undefined
    ? ''
    : openAnnotation(engine, pageId, id, (annotation) =>
        readAnnotationText(engine.pdfium, annotation, key),
      );
}

/** Without the fields that are not objects of their own, in which nothing could be written. */
export function readForm(engine: Engine): Field[] {
  const { document, pdfium } = engine;
  const fields = forms.get(document.state);

  if (fields) {
    return fields;
  }
  const { handle, state } = document;
  const { deletedAnnotations } = getPendingChanges(document);
  const pageIds = new Map(
    Array.from({ length: pdfium.FPDF_GetPageCount(handle) }, (_, id) => {
      // The widgets are known by the number of their object, that some do not have
      pdfium.EPDFPage_PromoteInlineAnnotsRaw(handle, id);
      return [pdfium.EPDFDoc_GetPageObjectNumberByIndex(handle, id), id];
    }),
  );
  const newFields = withForm(pdfium, handle, (form) =>
    Array.from({ length: pdfium.EPDFForm_CountFields(form) }, (_, index) =>
      readField(pdfium, form, index, pageIds),
    )
      .filter((field) => field !== undefined && field.id !== 0)
      .map((field) =>
        removeWidgets(readLongText(engine, field as Field), ({ number }) =>
          deletedAnnotations.has(number),
        ),
      ),
  );

  if (newFields) {
    forms.set(state, newFields);
  }
  return newFields ?? [];
}

/** The field without some of its places. */
export function removeWidgets(
  field: Field,
  isRemoved: (widget: Widget) => boolean,
): Field {
  const isKept = (_: unknown, index: number) =>
    !isRemoved(field.widgets[index]);

  return {
    ...field,
    checked: field.checked.filter(isKept),
    widgets: field.widgets.filter(isKept),
  };
}

function readField(
  pdfium: Pdfium,
  form: FormHandle,
  field: number,
  pageIds: Map<number, PageId>,
): Field | undefined {
  const type = TYPES[pdfium.EPDFForm_GetFieldFamily(form, field)];
  const map = <Result>(
    count: number,
    callback: (index: number) => Result,
  ): Result[] => Array.from({ length: count }, (_, index) => callback(index));
  const options = map(
    pdfium.EPDFForm_CountFieldOptions(form, field),
    (index) => ({
      label: pdfium.readText('utf-16le', (buffer, size) =>
        pdfium.EPDFForm_GetFieldOptionLabel(form, field, index, buffer, size),
      ),
      value: pdfium.readText('utf-16le', (buffer, size) =>
        pdfium.EPDFForm_GetFieldOptionValue(form, field, index, buffer, size),
      ),
    }),
  );

  const widgets = map(
    pdfium.EPDFForm_CountFieldWidgets(form, field),
    (index) => ({
      number: pdfium.EPDFForm_GetFieldWidgetObjNum(form, field, index),
      option: pdfium.readText('utf-8', (buffer, size) =>
        pdfium.EPDFForm_GetFieldWidgetOnState(form, field, index, buffer, size),
      ),
      pageId: pageIds.get(
        pdfium.EPDFForm_GetFieldWidgetPageObjNum(form, field, index),
      ),
    }),
  );

  const name = pdfium.readText('utf-16le', (buffer, size) =>
    pdfium.EPDFForm_GetFieldName(form, field, buffer, size),
  );

  return (
    type && {
      checked: widgets.map(
        (_, index) =>
          pdfium.EPDFForm_IsFieldWidgetChecked(form, field, index) !== 0,
      ),
      defaultContent: {
        valueKind: pdfium.EPDFForm_GetFieldDefaultValueKind(form, field),
        values: map(
          pdfium.EPDFForm_CountFieldDefaultValues(form, field),
          (index) =>
            pdfium.readText('utf-16le', (buffer, size) =>
              pdfium.EPDFForm_GetFieldDefaultValueAt(
                form,
                field,
                index,
                buffer,
                size,
              ),
            ),
        ),
      },
      flags: pdfium.EPDFForm_GetFieldFlags(form, field),
      id: pdfium.EPDFForm_GetFieldObjNum(form, field),
      label:
        pdfium.readText('utf-16le', (buffer, size) =>
          pdfium.EPDFForm_GetFieldAlternateName(form, field, buffer, size),
        ) || name,
      maxLength: pdfium.EPDFForm_GetFieldMaxLen(form, field),
      name,
      options,
      selectedIndexes: [...options.keys()].filter((index) =>
        pdfium.EPDFForm_IsFieldOptionSelected(form, field, index),
      ),
      type,
      valueKind: pdfium.EPDFForm_GetFieldValueKind(form, field),
      values: map(pdfium.EPDFForm_CountFieldValues(form, field), (index) =>
        pdfium.readText('utf-16le', (buffer, size) =>
          pdfium.EPDFForm_GetFieldValueAt(form, field, index, buffer, size),
        ),
      ),
      widgets,
    }
  );
}

/** The form does not give the long texts, that some apps keep in a stream. */
function readLongText(engine: Engine, field: Field): Field {
  if (field.type === 'signature' || field.valueKind !== KIND_UNKNOWN) {
    return field;
  }
  const text = field.type === 'text' ? readFieldText(engine, field, 'V') : '';

  return text
    ? { ...field, valueKind: KIND_TEXT, values: [text] }
    : // What it holds would be lost
      { ...field, flags: field.flags | FLAG_READ_ONLY };
}
