import { Subject } from '@josselinbuils/utils/Subject';

import { type Music } from '../../interfaces/Music';
import { formatDuration } from '../../utils/formatDuration';

export type AudioState = {
  currentMusic?: Music;
  currentTime: string;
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
  private playlist: Music[] = [];
  private progress = 0;
  private random = false;
  private repeat = false;
  private get paused(): boolean {
    return this.audioElement.paused;
  }

  constructor() {
    this.audioElement.addEventListener('ended', this.musicEndListener);
    this.audioElement.addEventListener('timeupdate', this.timeUpdateListener);
    this.audioStateSubject = new Subject(this.getState());
  }

  clear(): void {
    this.audioElement.removeEventListener('ended', this.musicEndListener);
    this.audioElement.removeEventListener(
      'timeupdate',
      this.timeUpdateListener,
    );
    this.audioElement.pause();
    void this.audioContext.close();
  }

  /** @returns 0 -> 1 */
  getProgress = (): number =>
    this.audioElement.currentTime / this.audioElement.duration || 0;

  next = async (): Promise<void> => {
    if (this.currentMusic === undefined) {
      return;
    }

    if (this.random) {
      return this.rand();
    }

    let newIndex = this.playlist.indexOf(this.currentMusic) + 1;

    if (newIndex >= this.playlist.length) {
      newIndex = 0;
    }

    const { paused } = this;

    this.loadMusic(this.playlist[newIndex]);

    if (!paused) {
      await this.play();
    }
  };

  play = async (): Promise<void> => {
    if (this.currentMusic === undefined) {
      if (this.playlist.length === 0) {
        return;
      }
      this.loadMusic(this.playlist[0]);
    }

    let promise = Promise.resolve();

    if (this.paused) {
      promise = this.audioElement.play();
    } else {
      this.audioElement.pause();
    }
    this.publishState();
    await promise;
  };

  playMusic = async (music: Music): Promise<void> => {
    if (this.currentMusic === undefined || music.id !== this.currentMusic.id) {
      this.loadMusic(music);
    }
    await this.play();
  };

  prev = async (): Promise<void> => {
    if (this.currentMusic === undefined) {
      return;
    }

    if (this.random) {
      return this.rand();
    }

    let newIndex = this.playlist.indexOf(this.currentMusic) - 1;

    if (newIndex < 0) {
      newIndex = this.playlist.length - 1;
    }

    const { paused } = this;

    this.loadMusic(this.playlist[newIndex]);

    if (!paused) {
      await this.play();
    }
  };

  /**
   * @param value 0 -> 1
   */
  setCurrentTime = (value: number): void => {
    const { duration } = this.audioElement;

    if (Number.isNaN(duration)) {
      return;
    }

    this.audioElement.currentTime = Math.min(
      Math.round(value * duration),
      duration - 1,
    );
  };

  setPlaylist = (playlist: Music[]): void => {
    this.playlist = playlist;
    this.publishState();
  };

  toggleRandom = (): void => {
    this.random = !this.random;
    this.publishState();
  };

  toggleRepeat = (): void => {
    this.repeat = !this.repeat;
    this.publishState();
  };

  private getState(): AudioState {
    return {
      currentMusic: this.currentMusic,
      currentTime: this.currentTime,
      paused: this.paused,
      playlist: this.playlist,
      progress: this.progress,
      random: this.random,
      repeat: this.repeat,
      sampleRateHz: this.audioContext.sampleRate,
    };
  }

  private loadMusic(music: Music): void {
    if (!this.playlist.includes(music)) {
      throw new Error('playlist does not contain the given music');
    }
    this.currentMusic = music;
    this.audioElement.src = music.audio;
    this.audioElement.load();
    this.currentTime = formatDuration(0);
    this.progress = 0;
    this.publishState();
  }

  private readonly musicEndListener = (): void => {
    void (async () => {
      if (!this.repeat) {
        await this.next();
      }
      await this.play();
    })();
  };

  private publishState(): void {
    this.audioStateSubject.next(this.getState());
  }

  private readonly rand = async (): Promise<void> => {
    const newIndex = Math.floor(this.playlist.length * Math.random());
    const { paused } = this.audioElement;

    this.loadMusic(this.playlist[newIndex]);

    if (!paused) {
      await this.play();
    }
  };

  private readonly timeUpdateListener = () => {
    this.currentTime = formatDuration(
      Math.round(this.audioElement.currentTime),
    );
    this.progress = Math.round(this.getProgress() * 10000) / 100;
    this.publishState();
  };
}
