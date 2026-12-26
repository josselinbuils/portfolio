import { Subject } from '@josselinbuils/utils/Subject';

import { noop } from '@/platform/utils/noop';

import { type Music } from '../../interfaces/Music';
import { formatDuration } from '../../utils/formatDuration';
import { shuffle } from './helpers/shuffle';

/** The player stops after as many failures in a row, from the music chosen. */
const FAILURES_MAX = 3;
const SKIP_DELAY_MS = 2000;

export type AudioState = {
  currentMusic?: Music;
  currentTime: string;
  /** What happens to the current music, unless it just plays. */
  message?: string;
  paused: boolean;
  playlist: Music[];
  progress: number;
  random: boolean;
  repeat: boolean;
  sampleRateHz: number;
};

export class AudioController {
  audioStateSubject: Subject<AudioState>;

  private readonly audioContext = new AudioContext();
  private readonly audioElement = new Audio();
  private currentMusic?: Music;
  private currentTime = '00:00';
  private failureCount = 0;
  private readonly listenersController = new AbortController();
  private message?: string;
  private playlist: Music[] = [];
  private progress = 0;
  /** The playlist in the order it is played. */
  private queue: Music[] = [];
  private random = false;
  private repeat = false;
  private skipTimeoutId?: number;
  private get paused(): boolean {
    return this.audioElement.paused;
  }

  constructor() {
    const { signal } = this.listenersController;

    Object.entries({
      ended: this.musicEndListener,
      error: this.errorListener,
      playing: this.playingListener,
      timeupdate: this.timeUpdateListener,
      waiting: this.waitingListener,
    }).forEach(([type, listener]) =>
      this.audioElement.addEventListener(type, listener, { signal }),
    );
    this.audioStateSubject = new Subject(this.getState());
  }

  clear(): void {
    this.listenersController.abort();
    window.clearTimeout(this.skipTimeoutId);
    this.audioElement.pause();
    void this.audioContext.close();
  }

  /** In seconds, undefined until the duration is known. */
  getPosition = (): MediaPositionState | undefined => {
    const { currentTime, duration } = this.audioElement;
    return duration
      ? { duration, position: Math.min(currentTime, duration) }
      : undefined;
  };

  /** @returns 0 -> 1 */
  getProgress = (): number =>
    this.audioElement.currentTime / this.audioElement.duration || 0;

  next = (): void => this.skip(1);

  /** Keeps playing the current music when it is given again. */
  playMusic = (music: Music): void => {
    const isOther = music.id !== this.currentMusic?.id;

    if (isOther) {
      this.failureCount = 0;

      if (this.random) {
        this.queueNext(music);
      }
    }
    if (isOther || this.audioElement.error) {
      this.loadMusic(music);
    }
    // The failures have their own event, and loading another music is not one
    this.audioElement.play().catch(noop);
    this.publishState();
  };

  prev = (): void => this.skip(-1);

  seekBy = (seconds: number): void =>
    this.seekTo(this.audioElement.currentTime + seconds);

  /** Stops a second before the end, where the next music would start. */
  seekTo = (seconds: number): void => {
    const { duration } = this.audioElement;

    if (!Number.isNaN(duration)) {
      this.audioElement.currentTime = Math.min(
        Math.max(seconds, 0),
        duration - 1,
      );
    }
  };

  /**
   * @param value 0 -> 1
   */
  setCurrentTime = (value: number): void =>
    this.seekTo(value * this.audioElement.duration);

  setPlaylist = (playlist: Music[]): void => {
    if (playlist !== this.playlist) {
      this.playlist = playlist;
      this.fillQueue();
    }
  };

  /**
   * @param volume 0 -> 1
   */
  setVolume = (volume: number): void => {
    this.audioElement.volume = volume;
  };

  togglePlay = (): void => {
    const music = this.currentMusic ?? this.queue.at(0);

    if (!this.paused) {
      this.audioElement.pause();
      this.setMessage();
    } else if (music) {
      this.playMusic(music);
    }
  };

  toggleRandom = (): void => {
    this.random = !this.random;
    this.fillQueue();
  };

  toggleRepeat = (): void => {
    this.repeat = !this.repeat;
    this.publishState();
  };

  private readonly errorListener = (): void => {
    this.failureCount++;

    if (this.paused || this.failureCount === FAILURES_MAX) {
      this.failureCount = 0;
      this.audioElement.pause();
      this.setMessage('Unavailable, stopped');
    } else {
      this.setMessage('Unavailable, skipping…');
      this.skipTimeoutId = window.setTimeout(this.next, SKIP_DELAY_MS);
    }
  };

  private fillQueue(): void {
    this.queue = this.random ? shuffle(this.playlist) : this.playlist;
    this.publishState();
  }

  /** The lists are loaded again at each visit, so the musics are compared by id. */
  private findCurrentIndex(musics: Music[]): number {
    return musics.findIndex(({ id }) => id === this.currentMusic?.id);
  }

  private getState(): AudioState {
    return {
      currentMusic: this.currentMusic,
      currentTime: this.currentTime,
      message: this.message,
      paused: this.paused,
      playlist: this.playlist,
      progress: this.progress,
      random: this.random,
      repeat: this.repeat,
      sampleRateHz: this.audioContext.sampleRate,
    };
  }

  private loadMusic(music: Music): void {
    this.currentMusic = music;
    this.audioElement.src = music.audio;
    this.audioElement.load();
    this.currentTime = formatDuration(0);
    this.progress = 0;
    this.setMessage();
  }

  private readonly musicEndListener = (): void => {
    if (!this.repeat) {
      this.next();
    }
    this.togglePlay();
  };

  private readonly playingListener = (): void => {
    this.failureCount = 0;
    this.setMessage();
  };

  private publishState(): void {
    this.audioStateSubject.next(this.getState());
  }

  /** Moves a music right after the current one. */
  private queueNext(music: Music): void {
    const queue = this.queue.filter(({ id }) => id !== music.id);
    queue.splice(this.findCurrentIndex(queue) + 1, 0, music);
    this.queue = queue;
  }

  /** Also gives up skipping the current music. */
  private setMessage(message?: string): void {
    window.clearTimeout(this.skipTimeoutId);
    this.message = message;
    this.publishState();
  }

  private skip(step: -1 | 1): void {
    const { paused, queue } = this;
    const index = this.findCurrentIndex(queue);

    if (index === -1) {
      return;
    }
    const music = queue.at((index + step) % queue.length) as Music;

    this.loadMusic(music);

    if (!paused) {
      this.playMusic(music);
    }
  }

  private readonly timeUpdateListener = () => {
    this.currentTime = formatDuration(
      Math.round(this.audioElement.currentTime),
    );
    this.progress = Math.round(this.getProgress() * 10000) / 100;
    this.publishState();
  };

  private readonly waitingListener = (): void => {
    if (!this.paused && !this.audioElement.error) {
      this.setMessage('Loading…');
    }
  };
}
