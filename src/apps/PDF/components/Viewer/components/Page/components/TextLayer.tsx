import { type FunctionComponent } from 'preact';
import { memo } from 'preact/compat';

import { type TextLine } from '../../../../../types/Text';
import { LINE_ATTRIBUTE } from '../../../../../utils/nativeSelection';
import { getFrameStyle } from '../helpers/getFrameStyle';
import { getWords } from '../helpers/getWords';
import classes from '../Page.module.css';

export type TextLayerProps = { lines: TextLine[] };

/** Part of the height of a line, so that no letter is cut. */
const FONT_SIZE = 0.8;

let context: CanvasRenderingContext2D | null;

/** Transparent text over the page, for the selection of the browser and the screen readers. */
export const TextLayer: FunctionComponent<TextLayerProps> = memo(
  ({ lines }) => (
    <div className={classes.text}>
      {lines.map((line, index) => {
        const fontSize = line.height * FONT_SIZE;

        return (
          <p
            {...{ [LINE_ATTRIBUTE]: index }}
            key={line.id}
            style={{
              ...getFrameStyle(line),
              fontSize,
              lineHeight: `${line.height}px`,
            }}
          >
            {getWords(line).map(({ text, width }, wordIndex) => (
              <span
                // oxlint-disable-next-line react/no-array-index-key -- They have nothing else
                key={wordIndex}
                style={{
                  letterSpacing:
                    (width - measureText(text, fontSize)) /
                    Array.from(text).length,
                }}
              >
                {text}
              </span>
            ))}
          </p>
        );
      })}
    </div>
  ),
);
TextLayer.displayName = 'TextLayer';

/** With the font of the layer. */
function measureText(text: string, fontSize: number): number {
  context ??= document.createElement('canvas').getContext('2d');

  if (!context) {
    return 0;
  }
  // At a fixed size, as the browser is slow to change of font
  context.font = '100px Arial, sans-serif';
  return (context.measureText(text).width * fontSize) / 100;
}
