import { type BufferGeometry, type Matrix4, PlaneGeometry } from 'three';

import { type Part } from '../createParts';
import { createPicturePart, type Draw } from './pictures';

type Label = {
  columns: number;
  draw: Draw;
  geometry: BufferGeometry;
  pixels: number;
  rows: number;
};

const MARGIN = 2;
const PIXELS_PER_MILLIMETRE = 3.2;

/** All that is printed in a cabin, on a single picture. */
export class LabelSheet {
  private readonly labels: Label[] = [];

  constructor(private readonly size = 1024) {}

  /** Draws what was asked, from the highest to the lowest. */
  getPart(): Part {
    const { labels, size } = this;
    const canvas = document.createElement('canvas');
    canvas.height = size;
    canvas.width = size;

    // White rather than black where nothing shows, for the edges of the signs
    const context = canvas.getContext('2d')!;
    context.fillStyle = 'rgb(255 255 255 / 0.4%)';
    context.fillRect(0, 0, size, size);

    let [bottom, left, top] = [0, 0, 0];

    const shapes = labels
      .toSorted((a, b) => b.rows - a.rows)
      .map(({ columns, draw, geometry, pixels, rows }) => {
        if (left + columns > size) {
          [left, top] = [0, bottom];
        }
        if (top + rows > size) {
          throw new Error('The sheet of labels is full.');
        }
        context.save();
        context.beginPath();
        context.rect(left, top, columns, rows);
        context.clip();
        context.translate(left + columns / 2, top + rows / 2);
        context.scale(pixels, pixels);
        context.fillStyle = '#eef0f2';
        context.strokeStyle = '#eef0f2';
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        draw(context);
        context.restore();

        const { uv } = geometry.attributes;

        for (let index = 0; index < uv.count; index++) {
          uv.setXY(
            index,
            (left + uv.getX(index) * columns) / size,
            1 - (top + (1 - uv.getY(index)) * rows) / size,
          );
        }
        left += columns + MARGIN;
        bottom = Math.max(bottom, top + rows + MARGIN);

        return geometry;
      });

    return createPicturePart('label', canvas, ...shapes);
  }

  /** In the middle of a place, in millimetres: to the right, and up. */
  print(
    place: Matrix4,
    [x, y, width, height]: [
      x: number,
      y: number,
      width: number,
      height: number,
    ],
    draw: Draw,
    scale = 1,
  ): void {
    this.wrap(
      new PlaneGeometry(width, height)
        .translate(x, y, 0.15)
        .applyMatrix4(place),
      [width, height],
      draw,
      scale,
    );
  }

  /** On a surface that is as wide and high as said, with its corners at 0 and 1. */
  wrap(
    geometry: BufferGeometry,
    [width, height]: [width: number, height: number],
    draw: Draw,
    scale = 1,
  ): void {
    const pixels = PIXELS_PER_MILLIMETRE * scale;

    this.labels.push({
      columns: Math.ceil(width * pixels),
      draw,
      geometry,
      pixels,
      rows: Math.ceil(height * pixels),
    });
  }
}
