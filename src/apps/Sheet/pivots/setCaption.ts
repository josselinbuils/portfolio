import { type PivotDefinition, type TypedCaption } from '../types/PivotTable';
import {
  CAPTIONS,
  getTakenNames,
  getUsualCaption,
  getValueCaptions,
} from './captions';
import { type FieldPlace, replaceField } from './changeFields';

/** Field, or text of the table, whose name can be typed. */
export type CaptionOwner = FieldPlace | { text: TypedCaption };

/** The one that Excel accepts. */
export const CAPTION_LENGTH_MAX = 255;

/**
 * An empty name gives the usual one back.
 * @throws when another field has this name.
 */
export function setCaption(
  definition: PivotDefinition,
  owner: CaptionOwner,
  text: string,
): PivotDefinition {
  const caption = text.trim() === '' ? undefined : text;

  if (text.length > CAPTION_LENGTH_MAX) {
    throw new Error(`A name has at most ${CAPTION_LENGTH_MAX} characters.`);
  }
  if ('text' in owner) {
    const { [owner.text]: _, ...others } = definition.ownCaptions ?? {};

    return {
      ...definition,
      captions: {
        ...definition.captions,
        [owner.text]: caption ?? CAPTIONS[owner.text],
      },
      ownCaptions:
        caption === undefined ? others : { ...others, [owner.text]: caption },
    };
  }
  const { index, zone } = owner;
  const { caption: _, ...field } = definition[zone][index];
  const unnamed = replaceField(definition, owner, field);

  if (caption === undefined || caption === getUsualCaption(field)) {
    return unnamed;
  }
  const names = getTakenNames(unnamed);
  const otherNames = [
    ...(zone === 'values'
      ? names
      : names.filter((name) => name !== field.name)),
    ...getValueCaptions(unnamed).filter(
      (_name, valueIndex) => zone !== 'values' || valueIndex !== index,
    ),
  ];

  if (otherNames.some((name) => name.toLowerCase() === caption.toLowerCase())) {
    throw new Error(`“${caption}” is already the name of another field.`);
  }
  return replaceField(definition, owner, { ...field, caption });
}
