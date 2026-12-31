import { type CataloguePart, type PartValue } from '../../types/CataloguePart';
import { checkUrl, getSource, isPartId } from './partCredit';

const FILES_URL =
  'https://media.githubusercontent.com/media/earthtojake/step.parts/';
const MAX_LENGTH = 200;
const PREVIEWS_URL = 'https://files.step.parts/';
const SHA_256 = /^[0-9a-f]{64}$/;

/** The parts that cannot be used are left out. Throws when this is not a page of results. */
export function parsePage(value: unknown): {
  hasNextPage: boolean;
  parts: CataloguePart[];
} {
  const { hasNextPage, items } = toRecord(value);

  if (!Array.isArray(items)) {
    throw new TypeError('The answer of the catalogue cannot be read.');
  }
  return {
    hasNextPage: hasNextPage === true,
    parts: items.flatMap((item) => parsePart(item) ?? []),
  };
}

/** Undefined when it cannot be used. */
export function parsePart(value: unknown): CataloguePart | undefined {
  const {
    attributes,
    byteSize,
    family,
    glbUrl,
    id,
    name,
    pngUrl,
    sha256,
    standard,
    stepSource,
    stepUrl,
    tags,
  } = toRecord(value);
  const fileUrl = checkUrl(stepUrl, [FILES_URL]);

  if (
    !isPartId(id) ||
    !isText(name) ||
    !fileUrl ||
    typeof byteSize !== 'number' ||
    typeof sha256 !== 'string' ||
    !SHA_256.test(sha256)
  ) {
    return;
  }
  const { designation } = toRecord(standard);

  return {
    ...getSource(stepSource),
    attributes: Object.fromEntries(
      Object.entries(toRecord(attributes)).filter(
        (entry): entry is [string, PartValue] =>
          isText(entry[1]) || ['boolean', 'number'].includes(typeof entry[1]),
      ),
    ),
    family: isText(family) ? family : '',
    fileSize: byteSize,
    fileUrl,
    id,
    name,
    pictureUrl: checkUrl(pngUrl, [PREVIEWS_URL]),
    sha256,
    shapeUrl: checkUrl(glbUrl, [PREVIEWS_URL]),
    standard: isText(designation) ? designation : undefined,
    tags: Array.isArray(tags) ? tags.filter(isText) : [],
  };
}

function isText(value: unknown): value is string {
  return (
    typeof value === 'string' && value !== '' && value.length <= MAX_LENGTH
  );
}

function toRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)
    : {};
}
