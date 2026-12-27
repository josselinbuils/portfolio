import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import { exportDocument, exportProject } from '../../store/actions';
import { getCurrentProject } from '../../store/projectActions';
import { type FileFormat } from '../../types/Feature';
import { PROJECT_EXTENSION } from '../../utils/savedDocument';
import { Icon } from '../Icon';
import { PopoverItem, PopoverMenu } from '../PopoverMenu/PopoverMenu';
import classes from './ExportButton.module.css';

export type ExportButtonProps = {
  /** All the visible bodies are exported by default. */
  bodyId?: string;
  className?: string;
  label?: string;
  title: string;
};

const USES: {
  formats: { format: FileFormat; note: string }[];
  title: string;
}[] = [
  {
    formats: [
      { format: '3mf', note: 'With the colors, for a recent slicer' },
      { format: 'stl', note: 'Shapes only, read by every slicer' },
    ],
    title: 'To print',
  },
  {
    formats: [{ format: 'step', note: 'Exact shapes, with the colors' }],
    title: 'To another CAD app',
  },
];

/** Opens the list of the formats. */
export const ExportButton: FunctionComponent<ExportButtonProps> = ({
  bodyId,
  children,
  className,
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
    {USES.map(({ formats, title: use }) => (
      <section key={use}>
        <h2 className={classes.use}>{use}</h2>
        {formats.map(({ format, note }) => (
          <PopoverItem
            detail={`.${format}`}
            icon={<Icon name={format} />}
            key={format}
            note={note}
            onClick={() =>
              void exportDocument(format, {
                bodyId,
                projectName: getCurrentProject()?.name,
              })
            }
          >
            {format.toUpperCase()}
          </PopoverItem>
        ))}
      </section>
    ))}
    {/* A single body does not have its own history */}
    {bodyId === undefined && (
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
