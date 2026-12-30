import { type CataloguePart } from '../../types/CataloguePart';
import { type Feature, type PartCredit } from '../../types/Feature';
import { getPartName } from './partNames';

/** Where the catalogue tells which licence goes with which source. */
export const LICENCES_URL =
  'https://github.com/earthtojake/step.parts/blob/main/THIRD_PARTY_NOTICES.md';

const ID = /^[a-z0-9_]{1,200}$/;
const MAX_LENGTH = 300;

/** The catalogue gives a licence to each of them, rather than to each part. */
const SOURCES = [
  {
    licence: 'CC BY-SA 4.0 with the KiCad exception',
    source: 'KiCad',
    url: 'https://gitlab.com/kicad/libraries/kicad-packages3D/',
  },
  {
    licence: 'CC BY 3.0',
    source: 'FreeCAD library',
    url: 'https://raw.githubusercontent.com/FreeCAD/FreeCAD-library/',
  },
  {
    licence: 'MIT',
    source: 'Adafruit CAD Parts',
    url: 'https://raw.githubusercontent.com/adafruit/Adafruit_CAD_Parts/',
  },
  {
    licence: 'CC BY 4.0',
    source: 'SparkFun KiCad Libraries',
    url: 'https://raw.githubusercontent.com/sparkfun/SparkFun-KiCad-Libraries/',
  },
  {
    licence: 'CC BY-SA 4.0',
    source: 'SparkFun 3D Models',
    url: 'https://raw.githubusercontent.com/sparkfun/3D_Models/',
  },
];

/** Undefined for any other address. */
export function checkUrl(
  value: unknown,
  allowedUrls: string[],
): string | undefined {
  const url =
    typeof value === 'string' &&
    value.length <= MAX_LENGTH &&
    URL.canParse(value)
      ? new URL(value).href
      : '';

  return allowedUrls.some((allowedUrl) => url.startsWith(allowedUrl))
    ? url
    : undefined;
}

export function createCredit(part: CataloguePart): PartCredit {
  const { id, licence, source, sourceUrl } = part;

  return { id, licence, name: getPartName(part), source, sourceUrl };
}

/** One line for each part of the project. */
export function formatCredits(credits: PartCredit[]): string {
  return credits
    .map(({ id, licence, name, source, sourceUrl }) =>
      [
        name,
        source,
        `licence: ${licence}`,
        getPartUrl(id),
        ...(sourceUrl ? [`from ${sourceUrl}`] : []),
      ].join(', '),
    )
    .join('\n');
}

/** Each part once, however many times it is used. */
export function getCredits(features: Feature[]): PartCredit[] {
  return [
    ...new Map(
      features.flatMap((feature) =>
        feature.type === 'import' && feature.part
          ? [[feature.part.id, feature.part] as const]
          : [],
      ),
    ).values(),
  ];
}

/** Page of the catalogue. */
export function getPartUrl(id: string): string {
  return `https://www.step.parts/parts/${id}`;
}

export function getSource(
  value: unknown,
): Pick<PartCredit, 'licence' | 'source' | 'sourceUrl'> {
  if (value === undefined || value === null) {
    return { licence: 'MIT, the default of step.parts', source: 'step.parts' };
  }
  const sourceUrl = checkUrl(
    value,
    SOURCES.map(({ url }) => url),
  );
  const { licence = 'Not stated', source = 'Its maker' } =
    SOURCES.find(({ url }) => sourceUrl?.startsWith(url)) ?? {};

  return { licence, source, sourceUrl };
}

export function isPartId(value: unknown): value is string {
  return typeof value === 'string' && ID.test(value);
}

/** Undefined when a file does not hold what the app has written. */
export function parseCredit(value: unknown): PartCredit | undefined {
  const { id, licence, name, source, sourceUrl } = (value ??
    {}) as Partial<PartCredit>;

  if (isPartId(id) && isText(licence) && isText(name) && isText(source)) {
    return {
      id,
      licence,
      name,
      source,
      sourceUrl: checkUrl(
        sourceUrl,
        SOURCES.map(({ url }) => url),
      ),
    };
  }
}

function isText(value: unknown): value is string {
  return (
    typeof value === 'string' && value !== '' && value.length <= MAX_LENGTH
  );
}
