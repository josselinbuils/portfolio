import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import { exportDocument, exportProject } from '../../store/actions';
import { getVisibleBodies } from '../../store/getVisibleBodies';
import { getCurrentProject } from '../../store/projectActions';
import { useCADStore } from '../../store/useCADStore';
import { type FileFormat } from '../../types/Feature';
import { getPrintDirection } from '../../utils/printFaces';
import { PROJECT_EXTENSION } from '../../utils/savedDocument';
import { Icon } from '../Icon';
import { PopoverItem, PopoverMenu } from '../PopoverMenu/PopoverMenu';
import classes from './ExportButton.module.css';

export type ExportButtonProps = {
  /** All the visible bodies are exported by default. */
  bodyIds?: string[];
  className?: string;
  /** The name of the bodies by default, or the one of the project when they all are exported. */
  fileName?: string;
  label?: string;
  title: string;
};

const USES: {
  formats: { format: FileFormat; note: string }[];
  /** Whether the bodies lie on the sides chosen in the print check. */
  isLaid?: boolean;
  title: string;
}[] = [
  {
    formats: [
      { format: '3mf', note: 'With the colors, for a recent slicer' },
      { format: 'stl', note: 'Shapes only, read by every slicer' },
    ],
    isLaid: true,
    title: 'To print',
  },
  {
    formats: [{ format: 'step', note: 'Exact shapes, with the colors' }],
    title: 'To another CAD app',
  },
];

/** Opens the list of the formats. */
export const ExportButton: FunctionComponent<ExportButtonProps> = ({
  bodyIds,
  children,
  className,
  fileName,
  label,
  title,
}) => (
  <PopoverMenu
    button={children}
    buttonClassName={cn(classes.button, className)}
    className={classes.menu}
    label={label}
    title={title}
  >
    {USES.map(({ formats, isLaid = false, title: use }) => (
      <section key={use}>
        <h2 className={classes.use}>
          {use}
          {isLaid && <LaidNote bodyIds={bodyIds} />}
        </h2>
        {formats.map(({ format, note }) => (
          <PopoverItem
            detail={`.${format}`}
            icon={<Icon name={format} />}
            key={format}
            note={note}
            onClick={() =>
              void exportDocument(format, {
                bodyIds,
                name: bodyIds ? fileName : getCurrentProject()?.name,
              })
            }
          >
            {format.toUpperCase()}
          </PopoverItem>
        ))}
      </section>
    ))}
    {/* A part of the bodies does not have its own history */}
    {!bodyIds && (
      <div className={classes.project}>
        <PopoverItem
          detail={PROJECT_EXTENSION}
          icon={<Icon name="projectFile" />}
          note="Everything, to edit it here again"
          onClick={() => exportProject(getCurrentProject()?.name)}
        >
          Project
        </PopoverItem>
      </div>
    )}
  </PopoverMenu>
);

const LaidNote: FunctionComponent<Pick<ExportButtonProps, 'bodyIds'>> = ({
  bodyIds,
}) => {
  const isShown = useCADStore((state) => {
    const { history, model } = state;

    return (
      // Each body has this button
      history.present.some(({ printFaces }) => printFaces) &&
      (bodyIds
        ? (model?.bodies ?? []).filter(({ id }) => bodyIds.includes(id))
        : getVisibleBodies(state)
      ).some((body) => getPrintDirection(history.present, body))
    );
  });

  return isShown && ', laid on the bed';
};
