import { useState } from 'preact/hooks';

import { VIEW_TYPES_3D } from '../../../constants';
import { useAvailableViewTypes } from '../../../hooks/useAvailableViewTypes';
import { type MouseTool } from '../../../interfaces/MouseTool';
import { type ViewType } from '../../../interfaces/ViewType';
import { Viewport } from '../../../models/Viewport';
import { getDefaultTool } from '../../../utils/getDefaultTool';
import { switchViewType } from '../../../utils/switchViewType';
import { getCrossing } from '../helpers/planes';
import { type ReadingRoomProps } from '../interfaces/ReadingRoomProps';
import { usePanes } from './usePanes';

type ToolSelection = {
  left?: MouseTool;
  right?: MouseTool;
  viewport: Viewport;
};

/** What the reading room does, whatever its size. */
export function useReadingRoom({
  onViewportChange,
  viewport,
}: Pick<ReadingRoomProps, 'onViewportChange' | 'viewport'>) {
  const { dataset } = viewport;
  const panes = usePanes(viewport);
  const [firstPane] = panes;
  const isLinked = panes.length > 1;
  // The planes linked to an oblique slice belong to its view
  const { viewType } = firstPane;
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const [selection, setSelection] = useState<ToolSelection>({
    viewport: firstPane,
  });

  const isSlice = !viewport.is3D();
  const viewTypes = useAvailableViewTypes(dataset);
  const viewTypes3D = viewTypes.filter((type) => VIEW_TYPES_3D.includes(type));

  // A new view gets the default tools
  const currentSelection: ToolSelection =
    selection.viewport === firstPane ? selection : { viewport: firstPane };
  const { left = getDefaultTool(viewport), right = 'zoom' } = currentSelection;

  function selectView(newViewType: ViewType): void {
    onViewportChange(
      isLinked && newViewType === viewType
        ? firstPane
        : switchViewType(
            firstPane,
            newViewType,
            isLinked ? getCrossing(panes.slice(1)) : undefined,
          ),
    );
  }

  return {
    /** Unlike the default ones. */
    chosenTool: currentSelection.left,
    isLinked,
    isPaletteOpen,
    isSlice,
    left,
    panes,
    resetView: () => onViewportChange(Viewport.create(dataset, viewType)),
    right,
    select3D: () => {
      if (isSlice) {
        selectView(dataset.last3DViewport?.viewType ?? viewTypes3D[0]);
      }
    },
    selectTools: (tools: Partial<ToolSelection>) =>
      setSelection({ ...currentSelection, ...tools }),
    selectView,
    sliceTypes: viewTypes.filter((type) => !VIEW_TYPES_3D.includes(type)),
    togglePalette: () => setIsPaletteOpen(!isPaletteOpen),
    viewType,
    viewTypes,
    viewTypes3D,
  };
}
