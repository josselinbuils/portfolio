import { describe, expect, it } from 'vitest';

import { type PageContent } from '../store/PDFApp';
import { type Annotation } from '../types/Annotation';
import { type PageObject } from '../types/PageObject';
import { findItem } from './selection';

describe('findItem', () => {
  const createObject = (
    id: string,
    type: 'drawing' | 'text',
    size: number,
  ): PageObject => ({
    frame: { angle: 0, height: size, width: size, x: 0, y: 0 },
    id,
    ...(type === 'text' ? { lineIds: [0], type } : { type }),
  });
  const createContent = (changes: Partial<PageContent>): PageContent => ({
    annotations: [],
    fields: [],
    lines: [],
    links: [],
    objects: [],
    version: 0,
    ...changes,
  });
  const createAnnotation = (changes: Partial<Annotation>): Annotation => ({
    author: '',
    box: { height: 50, width: 50, x: 0, y: 0 },
    color: '#ffffff',
    id: 7,
    isLocked: false,
    lineWidth: 1,
    pageId: 0,
    text: '',
    type: 'highlight',
    ...changes,
  });
  const findId = (content: PageContent, x: number, isTextFirst = false) => {
    const item = findItem(content, { x, y: 25 }, 2, isTextFirst);
    return (
      item && (item.type === 'objects' ? item.object.id : item.annotation.id)
    );
  };

  it('takes the text rather than the drawing in front of it', () => {
    const objects = [
      createObject('text', 'text', 50),
      createObject('small', 'drawing', 30),
    ];

    expect(findId(createContent({ objects }), 5)).toBe('text');
  });

  it('takes the smallest drawing, then the one in front', () => {
    const objects = [
      createObject('small', 'drawing', 30),
      createObject('back', 'drawing', 50),
      createObject('front', 'drawing', 50),
    ];

    expect(findId(createContent({ objects }), 5)).toBe('small');
    expect(findId(createContent({ objects }), 40)).toBe('front');
  });

  it('takes the annotations first, unless a text is wanted', () => {
    const content = createContent({
      annotations: [createAnnotation({})],
      objects: [createObject('text', 'text', 50)],
    });

    expect(findId(content, 5)).toBe(7);
    expect(findId(content, 5, true)).toBe('text');
  });

  it.each(['ellipse', 'rectangle'] as const)(
    'only takes the line of an empty %s',
    (type) => {
      const objects = [createObject('text', 'text', 50)];
      const annotations = [createAnnotation({ type })];
      const content = createContent({ annotations, objects });

      expect(findId(content, -1)).toBe(7);
      expect(findId(content, 2)).toBe(7);
      expect(findId(content, 25)).toBe('text');
      expect(
        findId(
          createContent({
            annotations: [createAnnotation({ fillColor: '#ffffff', type })],
            objects,
          }),
          25,
        ),
      ).toBe(7);
    },
  );

  it('takes the nearest text', () => {
    const [first, second] = [0, 12].map((x) => ({
      ...createObject(`text ${x}`, 'text', 10),
      frame: { angle: 0, height: 10, width: 10, x, y: 20 },
    }));

    expect(findId(createContent({ objects: [first, second] }), 10)).toBe(
      'text 0',
    );
  });

  it('accepts a point that is a little out', () => {
    const content = createContent({
      objects: [createObject('text', 'text', 30)],
    });

    expect(findId(content, 31)).toBe('text');
    expect(findId(content, 33)).toBeUndefined();
  });
});
