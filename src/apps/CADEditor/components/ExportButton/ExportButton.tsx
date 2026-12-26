import { type FunctionComponent } from 'preact';

import { useMenu } from '@/platform/components/Menu/useMenu';
import { ROOT_FONT_SIZE_PX } from '@/platform/constants';

import { exportDocument, exportProject } from '../../store/actions';
import { type FileFormat } from '../../types/Feature';
import classes from './ExportButton.module.css';

export type ExportButtonProps = {
  /** All the visible bodies are exported by default. */
  bodyId?: string;
  className?: string;
  label?: string;
  title: string;
};

const FORMATS: { format: FileFormat; title: string }[] = [
  { format: 'step', title: 'STEP: exact shapes' },
  { format: 'stl', title: 'STL: triangles' },
  { format: '3mf', title: '3MF: triangles and colors' },
];
const MENU_WIDTH_PX = 190;

/** Opens the list of the formats. */
export const ExportButton: FunctionComponent<ExportButtonProps> = ({
  bodyId,
  children,
  className,
  label,
  title,
}) => {
  const { menuElement, showMenu } = useMenu();

  return (
    <>
      <button
        aria-haspopup="menu"
        aria-label={label}
        className={className}
        onClick={({ currentTarget }) => {
          const { bottom, left } = currentTarget.getBoundingClientRect();

          showMenu({
            className: classes.menu,
            items: [
              ...FORMATS.map((item) => ({
                onClick: () => void exportDocument(item.format, bodyId),
                title: item.title,
              })),
              // A single body does not have its own history
              ...(bodyId
                ? []
                : [
                    {
                      onClick: exportProject,
                      title: 'Project: to edit it again',
                    },
                  ]),
            ],
            position: {
              // The button may be too close to the edge of the screen
              x: Math.min(left, innerWidth - MENU_WIDTH_PX - 10),
              y: bottom,
            },
            style: { width: `${MENU_WIDTH_PX / ROOT_FONT_SIZE_PX}rem` },
          });
        }}
        title={title}
        type="button"
      >
        {children}
      </button>
      {menuElement}
    </>
  );
};
