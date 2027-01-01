import { type Film } from '../types/Film';
import { type MediaList } from '../types/Media';
import { paintFilm, type Picture } from '../utils/paintFilm';
import {
  continuesPlace,
  getFilmLength,
  getPlaces,
  getPlacesAt,
  getSourceTime,
  type Place,
} from '../utils/places';
import { getClipVolume, getMusicVolume } from '../utils/volumes';
import { isReady, load, play, type Screen } from './helpers/screens';
import { type Thumbnails } from './Thumbnails';

/** In seconds, between what plays and where it should be, before jumping to it. */
const DRIFT_MAX = 0.25;
/** In seconds, for a picture to be the right one. */
const PICTURE_DRIFT_MAX = 0.35;
/** In seconds, before a clip starts. */
const PRELOAD = 1.5;
/** One for each clip of a fade, the next one, and one to go back to. */
const SCREEN_COUNT = 4;
/** In seconds, for the film to follow a picture that is late. */
const STEP_MAX = 0.1;

export type PlayerState = {
  film: Film;
  isMuted: boolean;
  isPlaying: boolean;
  media: MediaList;
  time: number;
};

type Output = { context: AudioContext; volume: GainNode };

/** Plays the film, and shows it on a canvas. */
export class Player {
  private canvas?: HTMLCanvasElement;
  private frame = 0;
  /** The time was changed by something else. */
  private hasJumped = false;
  private lastTime = 0;
  private lastUpdate?: number;
  private readonly music: Screen;
  private output?: Output;
  private readonly screens: Screen[];

  constructor(
    private readonly getState: () => PlayerState,
    private readonly onTimeChange: (time: number) => void,
    private readonly onEnd: () => void,
    private readonly thumbnails: Thumbnails,
  ) {
    this.music = this.createScreen('audio');
    this.screens = Array.from({ length: SCREEN_COUNT }, () =>
      this.createScreen('video'),
    );
  }

  /** Shows the film there. Returns how to stop it. */
  attach(canvas: HTMLCanvasElement): () => void {
    this.canvas = canvas;
    this.update();

    return () => {
      this.canvas = undefined;
    };
  }

  close(): void {
    cancelAnimationFrame(this.frame);

    for (const { element } of [...this.screens, this.music]) {
      element.pause();
      element.removeAttribute('src');
      element.load();
    }
    void this.output?.context.close();
  }

  /** A picture of the film, instead of the one of its time. */
  show(image: HTMLCanvasElement | OffscreenCanvas): void {
    const canvas = this.canvas;

    canvas
      ?.getContext('2d')
      ?.drawImage(image, 0, 0, canvas.width, canvas.height);
  }

  /** To call on a click, otherwise some browsers refuse to play any sound. */
  start(): void {
    const allScreens = [...this.screens, this.music];

    if (!this.output) {
      const context = new AudioContext();
      const volume = new GainNode(context);

      volume.connect(context.destination);
      this.output = { context, volume };

      for (const screen of allScreens) {
        screen.volume = new GainNode(context, { gain: 0 });
        context
          .createMediaElementSource(screen.element)
          .connect(screen.volume)
          .connect(volume);
        play(screen.element);
      }
    }
    void this.output.context.resume();
    this.update();
  }

  /** On the next frame, whatever has changed. */
  update(): void {
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame((now) => this.showFrame(now));
  }

  private createScreen(tagName: 'audio' | 'video'): Screen {
    const element = document.createElement(tagName);

    element.preload = 'auto';
    element.setAttribute('playsinline', '');

    for (const type of ['canplay', 'error', 'loadeddata', 'seeked'] as const) {
      element.addEventListener(type, () => this.update());
    }
    return { element, lastUse: 0 };
  }

  private getPicture(place: Place): Picture | undefined {
    const { media: medias, time } = this.getState();
    const media = medias[place.clip.mediaId];

    if (!media) {
      return undefined;
    }
    const { height, width } = media;
    const sourceTime = getSourceTime(place, time);
    const screen = this.screens.find(({ clipId }) => clipId === place.clip.id);
    const image =
      media.image ??
      (screen &&
      isReady(screen.element) &&
      Math.abs(screen.element.currentTime - sourceTime) < PICTURE_DRIFT_MAX
        ? (screen.element as HTMLVideoElement)
        : this.thumbnails.getClosest(media, sourceTime));

    return image && { height, image, width };
  }

  /** The one of the clip, or else the one that will be ready first. */
  private getScreen({ clip }: Place, time: number, used: Screen[]): Screen {
    const free = this.screens.filter((screen) => !used.includes(screen));
    const sameFile = free.filter(({ mediaId }) => mediaId === clip.mediaId);

    return (
      free.find(({ clipId }) => clipId === clip.id) ??
      sameFile.find(
        ({ element }) =>
          Math.abs(element.currentTime - time) < PICTURE_DRIFT_MAX,
      ) ??
      sameFile.at(0) ??
      free.toSorted((a, b) => a.lastUse - b.lastUse)[0]
    );
  }

  /** Nothing moves while a picture is not ready. */
  private getTime(now: number, duration: number): number {
    const { film, isPlaying, media, time } = this.getState();
    const step =
      Math.min(now - (this.lastUpdate ?? now), STEP_MAX * 1000) / 1000;
    this.lastUpdate = isPlaying ? now : undefined;

    if (!isPlaying) {
      return time;
    }
    const screens = getPlacesAt(getPlaces(film.clips), time)
      .filter(({ clip }) => media[clip.mediaId]?.kind === 'video')
      .map((place) => ({
        place,
        screen: this.screens.find(({ clipId }) => clipId === place.clip.id),
      }));

    if (
      this.hasJumped ||
      screens.some(({ screen }) => !screen || !isReady(screen.element))
    ) {
      return time;
    }
    const nextTime = time + step;
    const main = screens.at(-1);

    if (!main?.screen || main.screen.element.paused) {
      return Math.min(nextTime, duration);
    }
    const { clip, from } = main.place;
    const drift =
      from +
      (main.screen.element.currentTime - clip.start) / clip.speed -
      nextTime;

    // Slowly enough not to be seen
    return Math.min(
      nextTime + (Math.abs(drift) < DRIFT_MAX ? drift * 0.1 : 0),
      duration,
    );
  }

  private paint(film: Film, time: number): void {
    const context = this.canvas?.getContext('2d');

    if (context) {
      paintFilm(context, film, time, (place) => this.getPicture(place));
    }
  }

  private showFrame(now: number): void {
    const state = this.getState();
    const { film, isMuted, isPlaying, media } = state;
    const duration = getFilmLength(film);
    this.hasJumped = state.time !== this.lastTime;
    const time = this.getTime(now, duration);

    if (time !== state.time) {
      this.onTimeChange(time);
    }
    this.syncScreens(film, media, time, isPlaying);
    this.syncMusic(film, media, time, isPlaying);
    this.lastTime = time;

    if (this.output) {
      this.output.volume.gain.value = isMuted ? 0 : 1;
    }
    this.paint(film, time);

    if (isPlaying) {
      if (time >= duration) {
        this.onEnd();
      } else {
        this.update();
      }
    }
  }

  /** Puts the element where it has to be. */
  private syncElement(
    { element, volume }: Screen,
    time: number,
    isPlaying: boolean,
    speed: number,
    loudness: number,
  ): void {
    const driftMax = isPlaying && !this.hasJumped ? DRIFT_MAX : 0.01;

    if (volume) {
      volume.gain.value = loudness;
    }
    if (element.readyState === HTMLMediaElement.HAVE_NOTHING) {
      return;
    }
    if (!element.seeking && Math.abs(element.currentTime - time) > driftMax) {
      element.currentTime = time;
    }
    if (isPlaying && !element.ended) {
      element.playbackRate = speed;
      element.preservesPitch = false;
      play(element);
    } else {
      element.pause();
    }
  }

  private syncMusic(
    film: Film,
    medias: MediaList,
    time: number,
    isPlaying: boolean,
  ): void {
    const { music } = film;
    const media = music && medias[music.mediaId];

    if (!media) {
      this.music.element.pause();
      return;
    }
    load(this.music, media);
    this.syncElement(
      this.music,
      Math.min(time, media.duration),
      isPlaying && time < media.duration,
      1,
      getMusicVolume(music, film, media.duration, time),
    );
  }

  private syncScreens(
    film: Film,
    medias: MediaList,
    time: number,
    isPlaying: boolean,
  ): void {
    const places = getPlaces(film.clips);
    const shown = getPlacesAt(places, time);
    const used: Screen[] = [];
    const sync = (place: Place, isNow: boolean) => {
      const media = medias[place.clip.mediaId];

      if (media?.kind !== 'video') {
        return;
      }
      const { clip } = place;
      const sourceTime = isNow ? getSourceTime(place, time) : clip.start;
      const screen = this.getScreen(place, sourceTime, used);

      used.push(screen);
      screen.clipId = clip.id;
      screen.lastUse = performance.now();
      load(screen, media);
      this.syncElement(
        screen,
        sourceTime,
        isNow && isPlaying,
        clip.speed,
        isNow
          ? getClipVolume(place, places[places.indexOf(place) + 1], time)
          : 0,
      );
    };
    shown.forEach((place) => sync(place, true));

    const next = places.find(({ from }) => from > time);

    if (
      next &&
      next.from - time < PRELOAD &&
      !continuesPlace(next, shown.at(-1))
    ) {
      sync(next, false);
    }
    for (const screen of this.screens) {
      if (!used.includes(screen)) {
        screen.element.pause();

        if (screen.volume) {
          screen.volume.gain.value = 0;
        }
      }
    }
  }
}
