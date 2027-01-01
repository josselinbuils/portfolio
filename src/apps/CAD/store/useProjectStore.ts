import { create } from 'zustand/react';

import { type Project } from '../types/Project';

/** Version that a document comes from. */
export type OpenedVersion = {
  /** Last version when it was opened or saved: a newer one comes from another computer. */
  baseVersion: number;
  /** Its content, unknown when it was changed before the page was loaded. */
  json?: string;
  version: number;
};

export type ProjectDialog =
  | { kind: 'conflict'; version: UnsentVersion }
  | { kind: 'copy' | 'projects' }
  | {
      kind: 'create';
      /** What was asked before saving. */
      next?: () => unknown;
    }
  | {
      kind: 'leave';
      /** Replaces the open document. */
      next: () => unknown;
    }
  | { kind: 'rename' | 'versions'; projectId: string }
  | {
      kind: 'signIn';
      /** What was asked before signing in. */
      next?: () => unknown;
    };

/** In base 64 for the picture. */
export type UnsentVersion = {
  document: string;
  picture?: string;
  projectId: string;
};

type ProjectState = {
  dialog?: ProjectDialog;
  /** Once the projects are loaded. */
  isSignedIn: boolean;
  openedVersions: Record<string, OpenedVersion | undefined>;
  /** Also the ones in the trash. */
  projects: Project[];
  /** The offline ones are sent again a bit later. */
  saving?: 'offline' | 'running';
};

export const useProjectStore = create<ProjectState>(() => ({
  isSignedIn: false,
  openedVersions: {},
  projects: [],
}));
