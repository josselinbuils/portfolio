import { type FormField } from '../../../types/FormField';
import { type PageId } from '../../../types/Page';
import { type Engine } from '../../core/Engine';
import { type AnnotationHandle } from '../../core/handles';
import { type Pdfium } from '../../core/loadPdfium';
import { FLAG_HIDDEN, FLAG_NO_VIEW } from '../annotations/flags';
import { mapAnnotations } from '../annotations/mapAnnotations';
import { readAnnotationBox } from '../annotations/readAnnotationBox';
import {
  FLAG_COMBO_BOX,
  FLAG_EDITABLE,
  FLAG_MULTILINE,
  FLAG_MULTIPLE,
  FLAG_PASSWORD,
  FLAG_READ_ONLY,
  FLAG_REQUIRED,
} from './fieldFlags';
import { type Field, readForm } from './readForm';
import { sortFields } from './sortFields';

type WithoutCommonKeys<Type> = Type extends unknown
  ? Omit<Type, Exclude<keyof FormField, 'type'>>
  : never;

export function readFields(engine: Engine, pageId: PageId): FormField[] {
  const { document, pdfium } = engine;
  const widgets = new Map(
    readForm(engine).flatMap((field) =>
      field.widgets.map(({ number }, index) => [number, { field, index }]),
    ),
  );

  return sortFields(
    mapAnnotations(pdfium, document.handle, pageId, (annotation) => {
      const widget = widgets.get(pdfium.EPDFAnnot_GetObjectNumber(annotation));

      return widget &&
        !(pdfium.FPDFAnnot_GetFlags(annotation) & (FLAG_HIDDEN | FLAG_NO_VIEW))
        ? [
            {
              field: {
                ...readState(pdfium, annotation, widget),
                box: readAnnotationBox(engine, pageId, annotation),
                id: widget.field.id,
                isReadOnly: (widget.field.flags & FLAG_READ_ONLY) !== 0,
                isRequired: (widget.field.flags & FLAG_REQUIRED) !== 0,
                label: widget.field.label,
                pageId,
              },
              structurePosition: readStructurePosition(pdfium, annotation),
            },
          ]
        : [];
    }),
    pdfium.readText('utf-8', (buffer, size) =>
      pdfium.EPDF_GetPageTabOrderByIndex(document.handle, pageId, buffer, size),
    ),
  );
}

function readFontSize(pdfium: Pdfium, annotation: AnnotationHandle): number {
  return pdfium.withMemory((allocator) => {
    const values = allocator.empty(20);

    pdfium.EPDFAnnot_GetDefaultAppearance(
      annotation,
      values,
      values + 4,
      values + 8,
      values + 12,
      values + 16,
    );
    return pdfium.readFloats(values + 4, 1)[0];
  });
}

function readState(
  pdfium: Pdfium,
  annotation: AnnotationHandle,
  { field, index }: { field: Field; index: number },
): WithoutCommonKeys<FormField> {
  const { checked, flags, maxLength, options, selectedIndexes, type, values } =
    field;
  const hasFlag = (flag: number) => (flags & flag) !== 0;

  switch (type) {
    case 'checkbox':
    case 'radio':
      return {
        isChecked: checked[index],
        option: field.widgets[index].option,
        type,
      };
    case 'choice': {
      const isEditable = hasFlag(FLAG_COMBO_BOX) && hasFlag(FLAG_EDITABLE);

      return {
        isEditable,
        isMultiple: !hasFlag(FLAG_COMBO_BOX) && hasFlag(FLAG_MULTIPLE),
        options,
        type,
        values:
          isEditable && selectedIndexes.length === 0
            ? values
            : selectedIndexes.map((option) => options[option].value),
      };
    }
    case 'text':
      return {
        fontSize: readFontSize(pdfium, annotation),
        isMultiline: hasFlag(FLAG_MULTILINE),
        isPassword: hasFlag(FLAG_PASSWORD),
        maxLength: maxLength || undefined,
        type,
        value: (values[0] ?? '').replace(/\r\n?/g, '\n'),
      };
    default:
      return { type };
  }
}

function readStructurePosition(
  pdfium: Pdfium,
  annotation: AnnotationHandle,
): number[] {
  const count = pdfium.EPDFAnnot_GetStructurePosition(annotation, 0, 0);

  return pdfium.withMemory((allocator) => {
    const buffer = allocator.empty(4 * count);
    pdfium.EPDFAnnot_GetStructurePosition(annotation, buffer, count);
    return pdfium.readInts(buffer, count);
  });
}
