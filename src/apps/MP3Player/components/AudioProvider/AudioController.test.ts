import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type Music } from '../../interfaces/Music';
import { AudioController } from './AudioController';

describe('AudioController', () => {
  class FakeAudio extends EventTarget {
    paused = true;
    src = '';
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

  let controller: AudioController;

  function createPlaylist(): Music[] {
    return ['a', 'b', 'c', 'd', 'e'].map((id) => ({ audio: id, id }) as Music);
  }

  function getState() {
    let state;
    controller.audioStateSubject.subscribe((value) => (state = value))();
    return state as unknown as { currentMusic?: Music; paused: boolean };
  }

  function getId(): string | undefined {
    return getState().currentMusic?.id;
  }

  /** Ids of the musics reached with a button. */
  function press(button: 'next' | 'prev', count: number) {
    return Array.from({ length: count }, () => {
      controller[button]();
      return getId();
    });
  }

  beforeEach(() => {
    vi.stubGlobal('Audio', FakeAudio);
    vi.stubGlobal('AudioContext', EventTarget);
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
});
