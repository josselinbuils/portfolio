export type ColorName =
  'black' | 'blue' | 'cyan' | 'green' | 'magenta' | 'red' | 'white' | 'yellow';

export type Palette = Record<ColorName, string>;

/** The 8 colors of the Minitel, and the greys most of the screens showed. */
export const palettes = {
  color: {
    black: '#000000',
    blue: '#1a1aff',
    cyan: '#4dffff',
    green: '#3dff66',
    magenta: '#ff66ff',
    red: '#ff4d4d',
    white: '#ffffff',
    yellow: '#fff04d',
  },
  grey: {
    black: '#000000',
    blue: '#666666',
    cyan: '#cccccc',
    green: '#b3b3b3',
    magenta: '#999999',
    red: '#808080',
    white: '#ffffff',
    yellow: '#e6e6e6',
  },
} satisfies Record<string, Palette>;
