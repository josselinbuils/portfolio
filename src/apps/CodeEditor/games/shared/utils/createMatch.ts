import { createStore, type StoreApi } from 'zustand/vanilla';

import { type Sandbox, type SandboxGame } from '../../../utils/sandbox/Sandbox';
import {
  type GameDefinition,
  type Level,
  type PlayedGame,
  type Referee,
} from '../interfaces';
import { formatTime } from './formatTime';
import { getShownGame } from './getShownGame';
import { loadProgress, saveProgress } from './helpers/progress';
import { getScore, getSlowestTime, playSeries } from './playSeries';

const GAME_END_MS = 1500;
/** Fast players make more moves than what can be displayed. */
const PROGRESS_INTERVAL_MS = 16;

/** Series of games played by the code of the user, shared by both layouts. */
export type Match = SandboxGame &
  StoreApi<MatchState> & {
    definition: GameDefinition;
    replay: (gameIndex?: number) => void;
    selectLevel: (id: number) => void;
    selectMove: (moveCount: number) => void;
    toggleFullSpeed: () => void;
  };

export type MatchState = {
  beatenLevelIds: number[];
  /** Games of the current series, the last one being in progress if running. */
  games: PlayedGame[];
  /** Moves are played as soon as they are known. */
  isFullSpeed: boolean;
  isRunning: boolean;
  level: Level;
  /** Game chosen by the user, the last move being shown if there is none. */
  view?: MatchView;
};

export type MatchView = {
  gameIndex: number;
  isReplaying: boolean;
  moveCount: number;
};

export function createMatch(
  definition: GameDefinition,
  sandbox: Sandbox,
): Match {
  const { api, levels, moveIntervalMs, storageKey } = definition;
  const progress = loadProgress(storageKey);

  const store = createStore<MatchState>(() => ({
    beatenLevelIds: progress.beatenLevelIds,
    games: [],
    isFullSpeed: false,
    isRunning: false,
    level: levels.find(({ id }) => id === progress.levelId) ?? levels[0],
  }));
  const { getState, setState } = store;

  let endPause: (() => void) | undefined;
  let replayIntervalId: ReturnType<typeof setInterval> | undefined;

  function save(): void {
    const { beatenLevelIds, level } = getState();
    saveProgress(storageKey, { beatenLevelIds, levelId: level.id });
  }

  function show(view: MatchView | undefined): void {
    clearInterval(replayIntervalId);
    setState({ view });

    if (view?.isReplaying) {
      replayIntervalId = setInterval(showNextMove, moveIntervalMs);
    }
  }

  function showNextMove(): void {
    const { games, isRunning, view } = getState();

    if (view && view.moveCount < games[view.gameIndex].game.history.length) {
      setState({ view: { ...view, moveCount: view.moveCount + 1 } });
    } else {
      show(view && !isRunning ? { ...view, isReplaying: false } : undefined);
    }
  }

  function replay(gameIndex = getShownGame(getState()).gameIndex): void {
    const played = getState().games.at(gameIndex);

    if (played !== undefined) {
      const isReplaying = !matchMedia('(prefers-reduced-motion: reduce)')
        .matches;

      show({
        gameIndex,
        isReplaying,
        moveCount: isReplaying ? 0 : played.game.history.length,
      });
    }
  }

  function selectLevel(id: number): void {
    if (getState().isRunning) {
      sandbox.stop();
    }
    show(undefined);
    setState({ games: [], level: levels.find((level) => level.id === id) });
    save();
  }

  function selectMove(moveCount: number): void {
    const { gameIndex } = getShownGame(getState());
    show({ gameIndex, isReplaying: false, moveCount });
  }

  function toggleFullSpeed(): void {
    setState(({ isFullSpeed }) => ({ isFullSpeed: !isFullSpeed }));
    endPause?.();
  }

  async function pause({ result }: Referee<unknown>): Promise<void> {
    if (!getState().isFullSpeed) {
      await new Promise<void>((resolve) => {
        endPause = resolve;
        setTimeout(resolve, result ? GAME_END_MS : moveIntervalMs);
      });
    }
  }

  function logGame(played: PlayedGame, index: number): void {
    const { history, result } = played.game;

    sandbox.log(
      `Game ${index + 1} ${result} in ${history.length} moves, slowest ${formatTime(getSlowestTime([played]))}`,
      () => {
        if (getState().games[index] === played) {
          replay(index);
        }
      },
    );
  }

  function endSeries(level: Level, games: PlayedGame[]): void {
    const { beatenLevelIds } = getState();
    const score = getScore(games);
    const isBeaten = level.isBeaten(score);
    const nextLevel = levels.find(({ id }) => id === level.id + 1);
    const lostIndex = games.findIndex(({ game }) => game.result === 'lost');
    const gameIndex = lostIndex === -1 ? games.length - 1 : lostIndex;

    if (isBeaten && !beatenLevelIds.includes(level.id)) {
      setState({ beatenLevelIds: [...beatenLevelIds, level.id] });
      save();
    }
    if (getState().view === undefined) {
      show({
        gameIndex,
        isReplaying: false,
        moveCount: games[gameIndex].game.history.length,
      });
    }
    sandbox.log(
      `Level ${level.id} ${isBeaten ? '' : 'not '}beaten: ${score.won} won, ${score.drawn} drawn, ${score.lost} lost, slowest move ${formatTime(getSlowestTime(games))}.${
        isBeaten && nextLevel !== undefined
          ? ` Next: ${nextLevel.name.toLowerCase()}.`
          : ''
      }`,
    );
  }

  async function play(signal: AbortSignal): Promise<void> {
    const { level } = getState();
    const computer = definition.createComputer(level);
    let currentGames: PlayedGame[] = [];
    let loggedGameCount = 0;
    let progressTimeoutId: ReturnType<typeof setTimeout> | undefined;

    function showProgress(): void {
      clearTimeout(progressTimeoutId);
      progressTimeoutId = undefined;
      setState({ games: currentGames });
    }

    show(undefined);
    setState({ games: [], isRunning: true });
    signal.addEventListener('abort', () => {
      // A run is also aborted by the next one, long after its series
      if (getState().isRunning) {
        showProgress();
        setState({ isRunning: false });
      }
    });
    sandbox.log(
      `Level ${level.id}, ${level.name.toLowerCase()}: ${level.goal}`,
    );

    try {
      const playedGames = await playSeries({
        level,
        onProgress: (games) => {
          currentGames = games;
          progressTimeoutId ??= setTimeout(showProgress, PROGRESS_INTERVAL_MS);

          while (games[loggedGameCount]?.game.result !== undefined) {
            logGame(games[loggedGameCount], loggedGameCount);
            loggedGameCount++;
          }
        },
        pause,
        players: {
          computer: computer.askMove,
          user: (game) => definition.askUser(game, level, sandbox.ask),
        },
        signal,
        startGame: definition.createSeries(level),
      });

      showProgress();
      setState({ isRunning: false });
      endSeries(level, playedGames);
    } catch (error) {
      if (!signal.aborted) {
        sandbox.fail((error as Error).message);
      }
    } finally {
      computer.stop();
    }
  }

  return {
    ...store,
    api,
    definition,
    play,
    replay,
    selectLevel,
    selectMove,
    toggleFullSpeed,
  };
}
