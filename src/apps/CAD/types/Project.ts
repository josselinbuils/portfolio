/** Kept on the server. */
export type Project = {
  id: string;
  /** Number of the last version. */
  latestVersion: number;
  name: string;
  /** Version that the visitors see. They do not see the project without it. */
  sampleVersion?: number;
  savedAt: string;
  trashedAt?: string;
};

export type ProjectChange = {
  isTrashed?: boolean;
  name?: string;
  /** Null when it is not a sample anymore. */
  sampleVersion?: number | null;
};

/** What is sent to add a version to a project. */
export type ProjectContent = {
  /** Content of a project file. */
  document: string;
  /** WebP or PNG, in base 64. */
  picture?: string;
};

export type ProjectVersion = {
  number: number;
  savedAt: string;
  stepCount: number;
};

/** Project that anyone can open. */
export type Sample = { id: string; name: string; version: number };
