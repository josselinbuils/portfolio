import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type Music } from '../../interfaces/Music';
import { AudioController, type AudioState } from './AudioController';

describe('AudioController', () => {
  class FakeAudio extends EventTarget {
    currentTime = 0;
    duration = Number.NaN;
    paused = true;
    src = '';
    constructor() {
      super();
      audio = this;
    }
    load(): void {
      this.paused = true;
    }
    pause(): void {
      this.paused = true;
    }
    play(): Promise<void> {
      this.paused = false;
      return Promise.resolve();
    }
  }

  let audio: FakeAudio;
  let controller: AudioController;

  function createPlaylist(): Music[] {
    return ['a', 'b', 'c', 'd', 'e'].map((id) => ({ audio: id, id }) as Music);
  }

  function getState() {
    let state;
    controller.audioStateSubject.subscribe((value) => (state = value))();
    return state as unknown as AudioState;
  }

  function getId(): string | undefined {
    return getState().currentMusic?.id;
  }

  function fail(): void {
    audio.dispatchEvent(new Event('error'));
    vi.runAllTimers();
  }

  /** Ids of the musics reached with a button. */
  function press(button: 'next' | 'prev', count: number) {
    return Array.from({ length: count }, () => {
      controller[button]();
      return getId();
    });
  }

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('Audio', FakeAudio);
    vi.stubGlobal('AudioContext', EventTarget);
    vi.stubGlobal('window', globalThis);
    controller = new AudioController();
    controller.setPlaylist(createPlaylist());
  });

  it('keeps playing a music chosen twice', () => {
    const [, music] = createPlaylist();

    controller.playMusic(music);
    controller.playMusic(music);

    expect(getState()).toMatchObject({ currentMusic: music, paused: false });
  });

  it('goes on from the current music once its list is loaded again', () => {
    controller.playMusic(createPlaylist()[2]);
    controller.setPlaylist(createPlaylist());

    expect(press('next', 3)).toEqual(['d', 'e', 'a']);
    expect(press('prev', 2)).toEqual(['e', 'd']);
  });

  it('shuffles without repeating, and goes back', () => {
    controller.toggleRandom();
    controller.togglePlay();

    const ids = [getId(), ...press('next', 4)];

    expect(new Set(ids).size).toBe(5);
    expect(press('prev', 4)).toEqual(ids.slice(0, 4).toReversed());
  });

  it('goes back from a music chosen while shuffling', () => {
    controller.toggleRandom();
    controller.togglePlay();

    const [previous, chosen] = press('next', 4).slice(-2).toReversed();
    controller.playMusic({ audio: '', id: chosen } as Music);

    expect(press('prev', 1)).toEqual([previous]);
  });

  it('counts the failures again from a chosen music', () => {
    const [first, , third] = createPlaylist();

    controller.playMusic(first);
    fail();
    fail();
    controller.playMusic(first);
    fail();
    fail();

    expect(getState()).toMatchObject({ currentMusic: third, paused: false });
  });

  it('skips the musics that cannot be loaded, until too many fail in a row', () => {
    controller.togglePlay();
    fail();
    fail();
    expect(getState()).toMatchObject({ message: undefined, paused: false });
    expect(getId()).toBe('c');

    audio.dispatchEvent(new Event('playing'));
    fail();
    fail();
    expect(getId()).toBe('e');

    fail();
    expect(getState()).toMatchObject({
      message: 'Unavailable, stopped',
      paused: true,
    });
    expect(getId()).toBe('e');
  });

  it('moves in the music, without leaving it', () => {
    function seekBy(seconds: number): number {
      controller.seekBy(seconds);
      return audio.currentTime;
    }

    expect(seekBy(5)).toBe(0);
    audio.duration = 20.5;

    expect([5, 5, -5, -50, 50].map(seekBy)).toEqual([5, 10, 5, 0, 19.5]);
  });

  it('does not skip once paused', () => {
    controller.togglePlay();
    audio.dispatchEvent(new Event('error'));
    controller.togglePlay();
    vi.runAllTimers();

    expect(getState()).toMatchObject({ message: undefined, paused: true });
    expect(getId()).toBe('a');
  });
});
