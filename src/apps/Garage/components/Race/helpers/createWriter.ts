type Style = {
  align?: CanvasTextAlign;
  color?: string;
  weight?: number;
};

/** What writes on a canvas with a font, each time in a size. */
export function createWriter(font: string, defaults: Style = {}) {
  return (
    context: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    size: number,
    style: Style = {},
  ): void => {
    const { align = 'center', color, weight = 400 } = { ...defaults, ...style };

    if (color) {
      context.fillStyle = color;
    }
    context.font = `${weight} ${size}px ${font}`;
    context.textAlign = align;
    context.fillText(text, x, y);
  };
}
