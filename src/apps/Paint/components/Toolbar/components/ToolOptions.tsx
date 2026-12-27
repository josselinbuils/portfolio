import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import { Select } from '@/platform/components/Select/Select';

import { FONT_OPTIONS, LINE_WIDTHS } from '../../../constants';
import { usePolygonStarStore } from '../../../tools/draw/polygonStar';
import { useRectStore } from '../../../tools/draw/shapes';
import { useDrawStore } from '../../../tools/draw/useDrawStore';
import { useTextStore } from '../../../tools/text';
import { type Tool } from '../../../tools/tools';
import { hasStroke } from '../helpers/hasStroke';
import classes from '../Toolbar.module.css';

export type ToolOptionsProps = { tool: Tool };

export const ToolOptions: FunctionComponent<ToolOptionsProps> = ({ tool }) => {
  const isPolygonOrStar = ['polygon', 'star'].includes(tool);
  const isShape = isPolygonOrStar || ['circle', 'rect'].includes(tool);
  const cornerRadius = useRectStore((state) => state.cornerRadius);
  const sides = usePolygonStarStore((state) => state.sides);
  const { fontFamily, fontSize } = useTextStore();
  const { isFilled, isRegular, lineWidth } = useDrawStore();

  return (
    <>
      {(hasStroke(tool) || tool === 'text') && (
        <div aria-label="Tool options" className={classes.group} role="group">
          {hasStroke(tool) && (
            <>
              <input
                aria-label="Stroke width"
                aria-valuetext={`${lineWidth}px`}
                className={classes.slider}
                max={LINE_WIDTHS.length - 1}
                min={0}
                onInput={(event) =>
                  useDrawStore.setState({
                    lineWidth: LINE_WIDTHS[event.currentTarget.valueAsNumber],
                  })
                }
                title="Stroke width ([ and ])"
                type="range"
                value={LINE_WIDTHS.indexOf(lineWidth)}
              />
              <span aria-hidden="true" className={classes.sliderValue}>
                {lineWidth} px
              </span>
            </>
          )}
          {tool === 'rect' && (
            <>
              <span aria-hidden="true" className={classes.label}>
                Radius
              </span>
              <input
                aria-label="Corner radius"
                className={classes.numberInput}
                min={0}
                onInput={(event) => {
                  useRectStore.setState({
                    cornerRadius: +(event.target as HTMLInputElement).value,
                  });
                }}
                type="number"
                value={cornerRadius}
              />
            </>
          )}
          {isPolygonOrStar && (
            <>
              <span aria-hidden="true" className={classes.label}>
                {tool === 'polygon' ? 'Sides' : 'Branches'}
              </span>
              <input
                aria-label="Number of sides"
                className={classes.numberInput}
                max={12}
                min={3}
                onInput={(event) => {
                  usePolygonStarStore.setState({
                    sides: +(event.target as HTMLInputElement).value,
                  });
                }}
                type="number"
                value={sides}
              />
            </>
          )}
          {tool === 'text' && (
            <>
              <span aria-hidden="true" className={classes.label}>
                Size
              </span>
              <input
                aria-label="Font size"
                className={classes.numberInput}
                max={200}
                min={8}
                onInput={(event) => {
                  useTextStore.setState({
                    fontSize: +(event.target as HTMLInputElement).value,
                  });
                }}
                type="number"
                value={fontSize}
              />
              <span aria-hidden="true" className={classes.label}>
                Font
              </span>
              <Select
                className={classes.selectInput}
                label="Font family"
                onChange={(newFamily) =>
                  useTextStore.setState({ fontFamily: newFamily })
                }
                options={FONT_OPTIONS}
                value={fontFamily}
              />
            </>
          )}
        </div>
      )}
      {isShape && (
        <div
          aria-label="Mouse button hints"
          className={cn(classes.group, classes.mouseOnly)}
          role="group"
        >
          <span aria-label="Right click" className={classes.mouseIcon}>
            <span className={cn(classes.mouseHalf, classes.mouseHalfLeft)} />
            <span className={cn(classes.mouseHalf, classes.mouseHalfRight)} />
          </span>
          <span className={classes.fillTipLabel}>Fill</span>
        </div>
      )}
      {isShape && (
        <div
          aria-label="Shape options"
          className={cn(classes.group, classes.touchOnly)}
          role="group"
        >
          <button
            aria-pressed={isFilled}
            className={cn(classes.actionBtn, classes.toggle)}
            onClick={() => useDrawStore.setState({ isFilled: !isFilled })}
            type="button"
          >
            Fill
          </button>
          {['circle', 'rect'].includes(tool) && (
            <button
              aria-label="Same width and height"
              aria-pressed={isRegular}
              className={cn(classes.actionBtn, classes.toggle)}
              onClick={() => useDrawStore.setState({ isRegular: !isRegular })}
              type="button"
            >
              1:1
            </button>
          )}
        </div>
      )}
    </>
  );
};
