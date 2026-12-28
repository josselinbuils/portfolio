import { type FunctionComponent } from 'preact';
import { Suspense } from 'preact/compat';

import { lazy } from '@/platform/utils/lazy';

import { type ColorPaletteProps } from '../../ColorPalette/ColorPalette';

const ColorPalette = lazy(
  async () => (await import('../../ColorPalette/ColorPalette')).ColorPalette,
);

export const Palette: FunctionComponent<ColorPaletteProps> = (props) => (
  <Suspense fallback={null}>
    <ColorPalette {...props} />
  </Suspense>
);
