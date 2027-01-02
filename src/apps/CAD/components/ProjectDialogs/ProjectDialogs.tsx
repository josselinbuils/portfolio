import { type FunctionComponent } from 'preact';

import { SignInDialog } from '@/platform/components/SignInDialog/SignInDialog';

import {
  changeProject,
  copyCurrentProject,
  createCurrentProject,
  getCurrentProject,
  signIn,
} from '../../store/projectActions';
import { useProjectStore } from '../../store/useProjectStore';
import { ConflictDialog } from './components/ConflictDialog';
import { LeaveDialog } from './components/LeaveDialog';
import { NameDialog } from './components/NameDialog';
import { ProjectsDialog } from './components/ProjectsDialog';
import { VersionsDialog } from './components/VersionsDialog';

/** Everything about the projects saved online. */
export const ProjectDialogs: FunctionComponent = () => {
  const { dialog, projects } = useProjectStore();
  const findProject = (projectId: string) =>
    projects.find(({ id }) => id === projectId);

  switch (dialog?.kind) {
    case 'conflict': {
      const { version } = dialog;
      const project = findProject(version.projectId);

      return project ? (
        <ConflictDialog
          onClose={close}
          project={project}
          unsentVersion={version}
        />
      ) : null;
    }
    case 'copy':
      return (
        <NameDialog
          action="Save"
          name={`${getCurrentProject()?.name ?? 'Project'} copy`}
          onClose={close}
          onSubmit={copyCurrentProject}
          title="Save a copy"
        />
      );
    case 'create':
      return (
        <NameDialog
          action="Save"
          hasPicture
          hasSampleSwitch
          name=""
          onClose={close}
          onSubmit={createCurrentProject}
          title="Save online"
        />
      );
    case 'leave':
      return <LeaveDialog next={dialog.next} onClose={close} />;
    case 'projects':
      return <ProjectsDialog onClose={close} />;
    case 'rename': {
      const project = findProject(dialog.projectId);

      return project ? (
        <NameDialog
          action="Rename"
          name={project.name}
          onClose={close}
          onSubmit={async (name) => {
            await changeProject(project.id, { name });
            close();
          }}
          title="Rename"
        />
      ) : null;
    }
    case 'signIn':
      return (
        <SignInDialog
          note="To save your projects online. Your work stays open."
          onClose={close}
          signIn={signIn}
        />
      );
    case undefined:
      return null;
    case 'versions': {
      const project = findProject(dialog.projectId);

      return project ? (
        <VersionsDialog onClose={close} project={project} />
      ) : null;
    }
  }
};

function close(): void {
  useProjectStore.setState({ dialog: undefined });
}
