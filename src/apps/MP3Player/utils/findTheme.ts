import { designs } from '../designs';
import { type Design, type Skin } from '../interfaces/Design';

export type Theme = { design: Design; skin: Skin };

/**
 * @param themeId `<design id>/<skin id>`, unknown ids fall back to the first
 * ones.
 */
export function findTheme(themeId: string | null): Theme {
  const [designId, skinId] = themeId?.split('/') ?? [];
  const design = designs.find(({ id }) => id === designId) ?? designs[0];
  const skin = design.skins.find(({ id }) => id === skinId) ?? design.skins[0];

  return { design, skin };
}
