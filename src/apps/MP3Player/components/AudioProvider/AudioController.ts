import { Subject } from '@josselinbuils/utils/Subject';

import { noop } from '@/platform/utils/noop';

import { type Music } from '../../interfaces/Music';
import { formatDuration } from '../../utils/formatDuration';
import { shuffle } from './helpers/shuffle';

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
  /** The playlist in the order it is played. */
  private queue: Music[] = [];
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

  next = (): void => this.skip(1);

  /** Keeps playing the current music when it is given again. */
  playMusic = (music: Music): void => {
    if (music.id !== this.currentMusic?.id) {
      if (this.random) {
        this.queueNext(music);
      }
      this.loadMusic(music);
    }
    // Loading another music interrupts it
    this.audioElement.play().catch(noop);
    this.publishState();
  };

  prev = (): void => this.skip(-1);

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
    if (playlist !== this.playlist) {
      this.playlist = playlist;
      this.fillQueue();
    }
  };

  togglePlay = (): void => {
    const music = this.currentMusic ?? this.queue.at(0);

    if (!this.paused) {
      this.audioElement.pause();
      this.publishState();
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
    this.publishState();
  }

  private readonly musicEndListener = (): void => {
    if (!this.repeat) {
      this.next();
    }
    this.togglePlay();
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
}
