import { describe, expect, it } from 'vitest';

import { findFollowing, type PlacedItem } from './findFollowing';

describe('findFollowing', () => {
  type NamedItem = PlacedItem & { name: string };

  const COLUMN = 240;
  const OTHER = 310;
  const SPACING = 12;

  /** Of lines of 10 points, the first one at a baseline. */
  const write = (
    name: string,
    x: number,
    baseline: number,
    { count = 1, width = COLUMN } = {},
  ): NamedItem[] =>
    Array.from({ length: count }, (_, index) => ({
      box: {
        height: 9.5,
        width,
        x,
        y: baseline + index * SPACING - 7.5,
      },
      line: { baseline: baseline + index * SPACING, size: 10, text: name },
      name,
      type: 'text',
    }));

  const draw = (
    name: string,
    x: number,
    y: number,
    width: number,
    height: number,
    type: PlacedItem['type'] = 'drawing',
  ): NamedItem => ({ box: { height, width, x, y }, name, type });

  /** How far goes what moves under a paragraph whose last line is at 200, on a page of 600 by 800. */
  const getRooms = (...items: (NamedItem | NamedItem[])[]) => {
    const rooms = findFollowing(
      {
        baseline: 200,
        box: { height: 45.5, width: COLUMN, x: 50, y: 156.5 },
        size: 10,
        spacing: SPACING,
      },
      items.flat(),
      { height: 800, width: 600, x: 0, y: 0 },
    );

    return (
      rooms &&
      Object.fromEntries([...rooms].map(([{ name }, room]) => [name, room]))
    );
  };

  const getMoved = (...items: (NamedItem | NamedItem[])[]) => {
    const rooms = getRooms(...items);
    return rooms && Object.keys(rooms).toSorted();
  };

  it('moves what is under the paragraph in its column', () => {
    expect(
      getMoved(
        draw('background', 0, 0, 600, 800),
        write('header', 50, 50),
        write('text above', 50, 100, { count: 3 }),
        write('text', 50, 224, { count: 4 }),
        draw('link', 60, 215, 40, 12, 'mark'),
        draw('picture', 80, 300, 150, 100),
        write('caption', 100, 415, { width: 100 }),
        write('other column', OTHER, 100, { count: 40 }),
        draw('link beside', OTHER + 10, 215, 40, 12, 'mark'),
        draw('picture between the columns', 292, 180, 10, 60),
        draw('rule of the footer', 50, 740, 500, 1),
        write('footer', 50, 755),
        write('12', 295, 755, { width: 10 }),
      ),
    ).toEqual(['caption', 'link', 'picture', 'text']);
    // The number of the page is higher than most footers, the logo is in the margin
    expect(
      getMoved(
        write('text', 50, 224, { count: 4 }),
        draw('logo', 540, 230, 30, 60),
        write('12', 295, 640, { width: 10 }),
      ),
    ).toEqual(['text']);
  });

  it('moves the short texts that go with the lines, such as dates', () => {
    expect(
      getMoved(
        write('date', 500, 164, { width: 40 }),
        write('job', 50, 224),
        write('date of the job', 500, 224, { width: 40 }),
        write('tasks', 60, 240, { count: 3 }),
        draw('bullet', 52, 235, 3, 3),
        draw('thin line', 48, 216, 0, 10),
      ),
    ).toEqual(['bullet', 'date of the job', 'job', 'tasks', 'thin line']);
  });

  it('moves nothing when the page is not a simple column', () => {
    const next = write('text', 50, 224, { count: 4 });

    // A cell of a table, then the next row
    expect(
      getMoved(
        write('cell', OTHER, 164, { count: 4 }),
        next,
        write('next cell', OTHER, 224, { count: 4 }),
      ),
    ).toBeUndefined();
    // A text around a picture
    expect(
      getMoved(
        draw('picture', 300, 150, 200, 120),
        next,
        write('text under both', 50, 284, { width: 500 }),
      ),
    ).toBeUndefined();
    // A watermark
    expect(
      getMoved(next, { ...draw('turned', 100, 200, 100, 100), type: 'text' }),
    ).toBeUndefined();
    // Under the end of the last line
    expect(getMoved(draw('line', 60, 195, 20, 30), next)).toBeUndefined();
  });

  it('uses the white space above the footer, by whole lines', () => {
    const next = write('text', 50, 224, { count: 4 });
    const footer = write('footer', 50, 755);

    // From 262 to the letters of the footer at 747.5, one size above
    expect(getRooms(next, footer)).toEqual({ text: 468 });
    expect(getRooms(write('text', 50, 224, { count: 43 }), footer)).toEqual({
      text: 0,
    });
    // Down to the margin of the page, the same as on the left
    expect(getRooms(draw('banner', 0, 0, 600, 90), next)).toEqual({
      text: 480,
    });
  });

  it('makes a blank smaller once what is under it can no longer move', () => {
    expect(
      getRooms(
        write('text', 50, 224, { count: 4 }),
        write('signature', 50, 400),
        write('text of the bottom', 50, 460, { count: 20 }),
        write('footer', 50, 755),
      ),
    ).toEqual({ signature: 84, text: 192, 'text of the bottom': 48 });
  });

  it('stays in the frame of the paragraph', () => {
    const next = write('text', 50, 224, { count: 4 });
    const frame = draw('frame', 40, 140, 260, 160);

    expect(getRooms(frame, next, write('text under it', 50, 340))).toEqual({
      text: 24,
    });
    // The frame does not hold all of it
    expect(
      getMoved(frame, next, draw('picture', 60, 280, 100, 60)),
    ).toBeUndefined();
  });
});
