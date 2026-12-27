import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useEffect, useState } from 'preact/hooks';

import { type LUTComponent } from '../../interfaces/LUTComponent';
import { type Viewport } from '../../models/Viewport';
import classes from './ColorPalette.module.css';
import { BarPreview } from './components/BarPreview/BarPreview';
import { GraphPreview } from './components/GraphPreview/GraphPreview';
import { LUTComponentList } from './components/LUTComponentList/LUTComponentList';

const baseLUTComponents = [
  { color: [0, 0, 255], end: 65, id: '0', start: 0 },
  { color: [0, 255, 0], end: 150, id: '1', start: 45 },
  { color: [255, 0, 0], end: 135, id: '2', start: 10 },
] as LUTComponent[];

export type ColorPaletteProps = {
  className?: string;
  open: boolean;
  viewport: Viewport;
};

export const ColorPalette: FunctionComponent<ColorPaletteProps> = ({
  className,
  open,
  viewport,
}) => {
  const [activeLUTComponentID, setActiveLUTComponentID] = useState<string>();
  const [lutComponents, setLUTComponents] = useState<LUTComponent[]>([]);

  useEffect(() => {
    setLUTComponents(
      structuredClone(viewport.lutComponents ?? baseLUTComponents),
    );
  }, [viewport]);

  useEffect(() => {
    if (!open) {
      return;
    }
    // oxlint-disable-next-line react-hooks/immutability
    viewport.lutComponents = lutComponents;

    return () => {
      viewport.lutComponents = undefined;
    };
  }, [lutComponents, open, viewport]);

  function addLUTComponent(): void {
    setLUTComponents([
      ...lutComponents,
      {
        color: [255, 255, 255],
        end: 85,
        id: Date.now().toString(),
        start: 0,
      },
    ]);
  }

  function deleteLUTComponent(componentId: string): void {
    setLUTComponents(
      lutComponents.filter((component) => component.id !== componentId),
    );
  }

  function dragLUTComponent(
    downEvent: PointerEvent,
    previewWidth: number,
    componentId: string,
  ): void {
    const targetLUTComponent = lutComponents.find(
      ({ id }) => id === componentId,
    );

    if (targetLUTComponent === undefined) {
      throw new Error('Unable to find target LUT component');
    }

    setActiveLUTComponentID(componentId);

    const baseStart = targetLUTComponent.start;
    const baseEnd = targetLUTComponent.end;
    const lutComponentWidth = baseEnd - baseStart;

    function pointerMoveListener(moveEvent: PointerEvent): void {
      const offset = Math.round(
        ((moveEvent.clientX - downEvent.clientX) / previewWidth) * 256,
      );
      let newStart = baseStart + offset;
      let newEnd = baseEnd + offset;

      if (newEnd < 5) {
        newEnd = 5;
        newStart = newEnd - lutComponentWidth;
      } else if (newStart > 250) {
        newStart = 250;
        newEnd = newStart + lutComponentWidth;
      }

      (targetLUTComponent as LUTComponent).start = newStart;
      (targetLUTComponent as LUTComponent).end = newEnd;
      setLUTComponents(lutComponents.slice());
    }

    function pointerUpListener(): void {
      window.removeEventListener('pointermove', pointerMoveListener);
      window.removeEventListener('pointerup', pointerUpListener);
      window.removeEventListener('pointercancel', pointerUpListener);
      setActiveLUTComponentID(undefined);
    }

    window.addEventListener('pointermove', pointerMoveListener);
    window.addEventListener('pointerup', pointerUpListener);
    window.addEventListener('pointercancel', pointerUpListener);
  }

  function setLUTComponentColor(componentId: string, color: number[]): void {
    const targetLUTComponent = lutComponents.find(
      ({ id }) => id === componentId,
    );

    if (targetLUTComponent === undefined) {
      throw new Error('Unable to find target LUT component');
    }

    targetLUTComponent.color = color;
    setLUTComponents(lutComponents.slice());
  }

  if (!open) {
    return null;
  }

  return (
    <div className={cn(classes.colorPalette, className)}>
      <GraphPreview
        activeLUTComponentID={activeLUTComponentID}
        className={classes.graphPreview}
        lutComponents={lutComponents}
        onLUTComponentDrag={dragLUTComponent}
      />
      <BarPreview
        className={classes.barPreview}
        lutComponents={lutComponents}
      />
      <LUTComponentList
        lutComponents={lutComponents}
        onLUTComponentAdd={addLUTComponent}
        onLUTComponentColorChange={setLUTComponentColor}
        onLUTComponentDelete={deleteLUTComponent}
      />
    </div>
  );
};
