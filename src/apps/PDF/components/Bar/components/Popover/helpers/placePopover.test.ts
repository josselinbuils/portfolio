import { describe, expect, it } from 'vitest';

import { placePopover } from './placePopover';

describe('placePopover', () => {
  const OPTIONS = {
    anchor: { height: 32, left: 800, top: 9, width: 46 },
    avoided: undefined,
    current: undefined,
    side: 'right' as const,
    size: { height: 200, width: 232 },
    viewport: { height: 720, width: 1160 },
  };

  it('is under its anchor, on the side that is asked for', () => {
    expect(placePopover(OPTIONS)).toEqual({ left: 614, top: 50 });
    expect(placePopover({ ...OPTIONS, side: 'left' })).toEqual({
      left: 800,
      top: 50,
    });
  });

  it('stays on the screen', () => {
    const anchor = { ...OPTIONS.anchor, left: 1100 };

    expect(placePopover({ ...OPTIONS, anchor, side: 'left' })).toEqual({
      left: 920,
      top: 50,
    });
    expect(
      placePopover({ ...OPTIONS, viewport: { height: 240, width: 300 } }),
    ).toEqual({ left: 60, top: 32 });
  });

  it('does not hide what is avoided when it can go elsewhere', () => {
    const avoid = (left: number, top: number, width: number, height: number) =>
      placePopover({ ...OPTIONS, avoided: { height, left, top, width } });

    expect(avoid(300, 400, 500, 30)).toEqual({ left: 614, top: 50 });
    expect(avoid(700, 100, 200, 30)).toEqual({ left: 460, top: 50 });
    expect(avoid(400, 100, 300, 30)).toEqual({ left: 708, top: 50 });
    expect(avoid(100, 100, 1000, 30)).toEqual({ left: 614, top: 138 });
    expect(avoid(100, 100, 1000, 600)).toEqual({ left: 614, top: 50 });
  });

  it('stays where it is while it hides nothing', () => {
    const current = { left: 460, top: 50 };
    const avoided = { height: 30, left: 300, top: 400, width: 500 };

    expect(placePopover({ ...OPTIONS, avoided, current })).toEqual(current);
    expect(placePopover({ ...OPTIONS, current })).toEqual(current);
    expect(
      placePopover({
        ...OPTIONS,
        avoided: { height: 30, left: 500, top: 100, width: 100 },
        current,
      }),
    ).toEqual({ left: 614, top: 50 });
  });
});
