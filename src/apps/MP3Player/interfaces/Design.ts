export type Design = {
  /** Styles of every part of the player. Contains one class by skin id. */
  classes: Record<string, string>;
  id: string;
  minHeight: number;
  minWidth: number;
  name: string;
  skins: Skin[];
};

export type Skin = {
  id: string;
  name: string;
  swatch: string;
};
