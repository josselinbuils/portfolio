import { type IconDefinition } from '@fortawesome/fontawesome-svg-core';
import {
  faArrowRightArrowLeft,
  faCircleHalfStroke,
  faCropSimple,
  faFont,
  faGauge,
  faMagnifyingGlassPlus,
  faVolumeHigh,
} from '@fortawesome/free-solid-svg-icons';
import { type ComponentChildren } from 'preact';

import { Choice } from '../components/Choice';
import { Slider } from '../components/Slider';
import { TextField } from '../components/TextField';
import { edit, editSelected } from '../store/filmActions';
import {
  useFilm,
  useMedia,
  useVideoApp,
  useVideoState,
} from '../store/VideoApp';
import {
  type Clip,
  type Film,
  type FilmText,
  type Music,
  type Ratio,
  type TextSize,
} from '../types/Film';
import { type Media } from '../types/Media';
import { FADE_S, TEXT_LENGTH_MIN } from '../utils/editFilm';
import { getFrameSize, getZoomMin } from '../utils/frame';
import { getFilmLength } from '../utils/places';
import classes from './useSettings.module.css';

export type Setting = {
  control: ComponentChildren;
  /** Its control already tells its name. */
  hasLabel?: boolean;
  icon: IconDefinition;
  isWide?: boolean;
  label: string;
  name: string;
  /** For the phones. */
  shortLabel?: string;
};

const FADE_MAX = 5;
const NAME_LENGTH_MAX = 40;
const RATIOS: { label: string; value: Ratio }[] = [
  { label: 'Landscape', value: '16:9' },
  { label: 'Square', value: '1:1' },
  { label: 'Portrait', value: '9:16' },
];
const SPEEDS = [
  { content: '½×', value: 0.5 },
  { content: '1×', value: 1 },
  { content: '2×', value: 2 },
  { content: '4×', value: 4 },
];
const TEXT_LENGTH_MAX = 8;
const TEXT_SIZES: TextSize[] = ['S', 'M', 'L'];
const WORDS_LENGTH_MAX = 60;
const ZOOM_MAX = 3;

export function formatLength(length: number): string {
  return `${length.toFixed(1)} s`;
}

/** What can be set on what is selected, or on the film. */
export function useSettings(): Setting[] {
  const app = useVideoApp();
  const film = useFilm((present) => present);
  const selection = useVideoState((state) => state.selection);
  const clip = film.clips.find(({ id }) => isSelected('clip', id));
  const text = film.texts.find(({ id }) => isSelected('text', id));
  const media = useMedia(clip?.mediaId);

  if (clip) {
    return [
      ...(media?.kind === 'picture'
        ? []
        : [getSpeed(clip), getVolume('volume', clip)]),
      getZoom(clip),
      ...(clip === film.clips[0] ? [] : [getTransition(clip)]),
    ];
  }
  if (text) {
    return getTextSettings(text);
  }
  if (selection?.kind === 'music' && film.music) {
    return [
      getVolume('musicVolume', film.music),
      getMusicFade('fadeIn', 'Fade in', film.music),
      getMusicFade('fadeOut', 'Fade out', film.music),
    ];
  }
  return getFilmSettings(film);

  function change(
    name: string,
    value: Partial<Clip> | Partial<FilmText> | Partial<Music>,
  ): void {
    editSelected(app, value, name);
  }

  function getFilmSettings({ name, ratio }: Film): Setting[] {
    return [
      {
        control: (
          <TextField
            label="Name"
            maxLength={NAME_LENGTH_MAX}
            onChange={(newName) =>
              edit(app, (present) => ({ ...present, name: newName }), 'name')
            }
            value={name}
          />
        ),
        icon: faFont,
        isWide: true,
        label: 'Name',
        name: 'name',
      },
      {
        control: (
          <Choice
            label="Format"
            onChange={(newRatio) =>
              edit(app, (present) => ({ ...present, ratio: newRatio }))
            }
            options={RATIOS.map(({ label, value }) => ({
              content: (
                <>
                  <i
                    className={classes.ratio}
                    style={{ aspectRatio: value.replace(':', '/') }}
                  />
                  {label}
                </>
              ),
              value,
            }))}
            value={ratio}
          />
        ),
        icon: faCropSimple,
        isWide: true,
        label: 'Format',
        name: 'ratio',
      },
    ];
  }

  function getMusicFade(
    name: 'fadeIn' | 'fadeOut',
    label: string,
    music: Music,
  ): Setting {
    return {
      control: (
        <Slider
          label={label}
          max={FADE_MAX}
          min={0}
          onChange={(value) => change(name, { [name]: value })}
          step={0.5}
          text={formatLength(music[name])}
          value={music[name]}
        />
      ),
      hasLabel: true,
      icon: faCircleHalfStroke,
      label,
      name,
    };
  }

  function getSpeed({ speed }: Clip): Setting {
    return {
      control: (
        <Choice
          label="Speed"
          onChange={(value) => editSelected(app, { speed: value })}
          options={SPEEDS}
          value={speed}
        />
      ),
      icon: faGauge,
      label: 'Speed',
      name: 'speed',
    };
  }

  function getTextSettings({ at, length, size, text: words }: FilmText) {
    return [
      {
        control: (
          <TextField
            label="Words"
            maxLength={WORDS_LENGTH_MAX}
            onChange={(value) => change('text', { text: value })}
            value={words}
          />
        ),
        icon: faFont,
        isWide: true,
        label: 'Words',
        name: 'text',
      },
      {
        control: (
          <Slider
            label="Length"
            max={Math.max(
              Math.min(TEXT_LENGTH_MAX, getFilmLength(film) - at),
              length,
            )}
            min={TEXT_LENGTH_MIN}
            onChange={(value) => change('length', { length: value })}
            step={0.1}
            text={formatLength(length)}
            value={length}
          />
        ),
        hasLabel: true,
        icon: faArrowRightArrowLeft,
        label: 'Length',
        name: 'length',
      },
      {
        control: (
          <Choice
            label="Size"
            onChange={(value) => editSelected(app, { size: value })}
            options={TEXT_SIZES.map((value) => ({ content: value, value }))}
            value={size}
          />
        ),
        icon: faMagnifyingGlassPlus,
        label: 'Size',
        name: 'size',
      },
    ];
  }

  function getTransition({ fade }: Clip): Setting {
    return {
      control: (
        <Choice
          label="Transition"
          onChange={(value) => editSelected(app, { fade: value })}
          options={[
            { content: 'Cut', value: 0 },
            { content: 'Fade', value: FADE_S },
          ]}
          value={fade}
        />
      ),
      icon: faCircleHalfStroke,
      label: 'Transition',
      name: 'fade',
      shortLabel: 'Fade',
    };
  }

  function getVolume(name: string, { volume }: Clip | Music): Setting {
    return {
      control: (
        <Slider
          label="Volume"
          max={100}
          min={0}
          onChange={(value) => change(name, { volume: value })}
          step={1}
          text={`${volume}%`}
          value={volume}
        />
      ),
      hasLabel: true,
      icon: faVolumeHigh,
      label: 'Volume',
      name,
    };
  }

  function getZoom({ zoom }: Clip): Setting {
    return {
      control: (
        <Slider
          label="Zoom"
          max={ZOOM_MAX}
          min={media ? getZoomFloor(media, film.ratio) : 1}
          onChange={(value) => change('zoom', { zoom: value })}
          step={0.01}
          text={`${zoom.toFixed(1)}×`}
          value={zoom}
        />
      ),
      hasLabel: true,
      icon: faMagnifyingGlassPlus,
      label: 'Zoom',
      name: 'zoom',
    };
  }

  function isSelected(kind: 'clip' | 'text', id: number): boolean {
    return selection?.kind === kind && selection.id === id;
  }
}

/** Shows the whole picture, and lets the slider stop exactly at 1. */
function getZoomFloor(media: Media, ratio: Ratio): number {
  return Math.floor(getZoomMin(media, getFrameSize(ratio, 720)) * 100) / 100;
}
