import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useCallback, useEffect, useState } from 'preact/hooks';

import { useMediaQuery } from '@/platform/hooks/useMediaQuery';
import { useStoredState } from '@/platform/hooks/useStoredState';

import { type Point2 } from '../../../../../../types/Feature';
import { Scene3D } from '../../../../../Viewport/helpers/Scene3D';
import { type LaidPart } from '../../helpers/layPart';
import { PartSizes } from './components/PartSizes';
import classes from './PartView.module.css';

export type PartViewProps = {
  /** The part is the one of the size before. */
  isOld: boolean;
  part: LaidPart | undefined;
};

/** Room for the sizes around the part, in pixels. */
const SIZES_MARGIN: Point2 = [96, 72];

/** A part that can be turned, with its sizes. The children take its place until it is there. */
export const PartView: FunctionComponent<PartViewProps> = ({
  children,
  isOld,
  part,
}) => {
  const [scene, setScene] = useState<Scene3D>();
  const [theme] = useStoredState('cad-editor-theme');
  const isTouched = useMediaQuery('(pointer: coarse)');

  const attachScene = useCallback((container: HTMLDivElement | null) => {
    if (!container) {
      return;
    }
    try {
      const newScene = new Scene3D(container);
      newScene.hideGrid();
      setScene(newScene);

      return () => newScene.dispose();
    } catch (error) {
      console.error(error);
    }
  }, []);

  useEffect(() => {
    if (scene && part) {
      scene.setBodies(part.bodies, [], false);
      scene.fitBox(part.size, SIZES_MARGIN);
    }
  }, [part, scene]);

  useEffect(() => {
    scene?.setTheme(theme === 'light' ? 'light' : 'dark');
  }, [scene, theme]);

  return (
    <div className={cn(classes.view, { [classes.old]: isOld })}>
      <div className={classes.canvas} ref={attachScene} />
      {scene && part ? (
        <>
          <PartSizes scene={scene} size={part.size} />
          <p className={classes.hint}>
            Drag to turn it, {isTouched ? 'pinch' : 'scroll'} to zoom
          </p>
        </>
      ) : (
        children
      )}
    </div>
  );
};
