import { HTTP_BAD_REQUEST } from '@/platform/api/constants';
import { HttpError } from '@/platform/api/HttpError';

import { type ProjectChange } from '../../types/Project';
import { parseDocument } from '../../utils/savedDocument';
import { getPictureType } from './picture';
import { type NewVersion } from './projectStore';

const MAX_NAME_LENGTH = 80;
const MAX_PICTURE_SIZE = 500_000;

export function parseChange(body: unknown): ProjectChange {
  const { isTrashed, name, sampleVersion } = toRecord(body);

  if (
    (isTrashed !== undefined && typeof isTrashed !== 'boolean') ||
    (sampleVersion !== undefined &&
      sampleVersion !== null &&
      !isVersion(sampleVersion))
  ) {
    throw new HttpError(HTTP_BAD_REQUEST, 'Invalid change');
  }
  return {
    isTrashed,
    name: name === undefined ? undefined : parseName(name),
    sampleVersion,
  };
}

export function parseContent(body: unknown): NewVersion {
  const { document, picture } = toRecord(body);

  if (typeof document !== 'string') {
    throw new HttpError(HTTP_BAD_REQUEST, 'The document is missing');
  }
  return {
    document,
    picture: picture === undefined ? undefined : parsePicture(picture),
    stepCount: getStepCount(document),
  };
}

export function parseName(name: unknown): string {
  const trimmedName = typeof name === 'string' ? name.trim() : '';

  if (
    trimmedName === '' ||
    trimmedName.length > MAX_NAME_LENGTH ||
    /\p{Cc}/u.test(trimmedName)
  ) {
    throw new HttpError(HTTP_BAD_REQUEST, 'Invalid name');
  }
  return trimmedName;
}

export function parseOrder(body: unknown): string[] {
  const { ids } = toRecord(body);

  if (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string')) {
    throw new HttpError(HTTP_BAD_REQUEST, 'Invalid order');
  }
  return ids as string[];
}

export function parseVersion(version: unknown): number {
  const number = typeof version === 'string' ? Number(version) : version;

  if (!isVersion(number)) {
    throw new HttpError(HTTP_BAD_REQUEST, 'Invalid version');
  }
  return number;
}

export function toRecord(body: unknown): Record<string, unknown> {
  return typeof body === 'object' && body !== null
    ? (body as Record<string, unknown>)
    : {};
}

/** Also checks that the app can open it. */
function getStepCount(document: string): number {
  let stepCount: number | undefined;

  try {
    stepCount = parseDocument(document)?.features.length;
  } catch {
    // Handled like an unknown content
  }
  if (stepCount === undefined) {
    throw new HttpError(HTTP_BAD_REQUEST, 'This is not a project of this app');
  }
  return stepCount;
}

function isVersion(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) > 0;
}

function parsePicture(picture: unknown): NewVersion['picture'] {
  const content = Buffer.from(
    typeof picture === 'string' ? picture : '',
    'base64',
  );
  const type = getPictureType(content);

  if (!type || content.length > MAX_PICTURE_SIZE) {
    throw new HttpError(HTTP_BAD_REQUEST, 'Invalid picture');
  }
  return { content, type };
}
