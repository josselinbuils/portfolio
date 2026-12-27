import { type CompressionSettings } from '../../types/Document';

type Level = { name: string; settings: CompressionSettings };

const SETTINGS = {
  areAttachmentsRemoved: false,
  isMetadataRemoved: false,
};

export const LEVELS: Level[] = [
  { name: 'Light', settings: { ...SETTINGS, dpi: 200, quality: 0.85 } },
  { name: 'Balanced', settings: { ...SETTINGS, dpi: 150, quality: 0.75 } },
  {
    name: 'Smallest',
    settings: {
      ...SETTINGS,
      dpi: 100,
      isMetadataRemoved: true,
      quality: 0.5,
    },
  },
];

/** Nothing once a setting of a level was changed. */
export function findLevel(settings: CompressionSettings): Level | undefined {
  return LEVELS.find((level) =>
    (Object.keys(settings) as (keyof CompressionSettings)[]).every(
      (key) => level.settings[key] === settings[key],
    ),
  );
}
