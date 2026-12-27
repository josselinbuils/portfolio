import { type Engine } from '../../core/Engine';
import { type Field } from './readForm';
import { writeContent } from './setFieldValue';

/** What is written of a field, whatever its places. */
export type FieldState = Pick<
  Field,
  | 'checked'
  | 'defaultContent'
  | 'flags'
  | 'options'
  | 'selectedIndexes'
  | 'type'
  | 'valueKind'
  | 'values'
>;

/** Without what is drawn. Only writes what is not the same as in `previous`. */
export function writeField(
  engine: Engine,
  field: Field,
  previous: FieldState,
): void {
  const {
    document: { handle },
    pdfium,
  } = engine;
  const { defaultContent, flags, id, options, values } = field;

  if (flags !== previous.flags) {
    pdfium.EPDFForm_SetFieldFlags(
      handle,
      id,
      flags & ~previous.flags,
      previous.flags & ~flags,
    );
  }
  if (options !== previous.options) {
    pdfium.withMemory((allocator) => {
      const [labels, exports] = (['label', 'value'] as const).map((key) =>
        allocator.ints(options.map((option) => allocator.utf16(option[key]))),
      );
      pdfium.EPDFForm_SetFieldOptions(
        handle,
        id,
        labels,
        exports,
        options.length,
      );
    });
  }
  if (defaultContent !== previous.defaultContent) {
    pdfium.withMemory((allocator) =>
      pdfium.EPDFForm_SetFieldDefaultValue(
        handle,
        id,
        defaultContent.valueKind,
        allocator.ints(
          defaultContent.values.map((value) => allocator.utf16(value)),
        ),
        defaultContent.values.length,
      ),
    );
  }
  if (values !== previous.values) {
    writeContent(engine, field, field);
  }
}
