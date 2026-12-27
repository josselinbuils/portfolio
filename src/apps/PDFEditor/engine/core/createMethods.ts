import { createDocumentMethods } from '../document/documentMethods';
import { createEditMethods } from '../edit/editMethods';
import { createCoreMethods } from './coreMethods';
import { type Engine } from './Engine';

export type EngineMethods = ReturnType<typeof createMethods>;

/** Everything that the page can ask to the worker. */
export function createMethods(engine: Engine) {
  return {
    ...createCoreMethods(engine),
    ...createDocumentMethods(engine),
    ...createEditMethods(engine),
  };
}
