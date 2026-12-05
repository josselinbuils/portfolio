import { type Reducer } from 'preact/hooks';

import { type Action } from '../interfaces/Action';
import { type ActionManager } from '../interfaces/ActionManager';

export function createReducer<State>(
  actionManagers: ActionManager<State, any>[],
): Reducer<State, Action<any>> {
  const reducers = Object.fromEntries(
    actionManagers.map(({ reduce, type }) => [type, reduce]),
  );
  return (state, action) =>
    Object.hasOwn(reducers, action[0])
      ? reducers[action[0]](state, action)
      : state;
}
