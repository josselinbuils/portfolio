import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';

const PLANKS = 5;
const SIZE = 2048;

/** Planks, each one with its own tone and its own fibres. */
export function createWood(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.height = SIZE;
  canvas.width = SIZE;
  const context = canvas.getContext('2d')!;
  const height = SIZE / PLANKS;
  const random = createRandom();

  for (let plank = 0; plank < PLANKS; plank++) {
    const top = plank * height;
    const light = 33 + random() * 7;
    const hue = 25 + random() * 4;
    const waves = Array.from({ length: 3 }, () => ({
      frequency: ((1 + Math.floor(random() * 3)) * 2 * Math.PI) / SIZE,
      phase: random() * 2 * Math.PI,
      size: 6 + random() * 16,
    }));

    context.save();
    context.beginPath();
    context.rect(0, top, SIZE, height);
    context.clip();
    context.fillStyle = `hsl(${hue} 31% ${light}%)`;
    context.fillRect(0, top, SIZE, height);

    for (let y = -40; y < height + 40; y += 1.6 + random() * 5) {
      context.beginPath();

      for (let x = 0; x <= SIZE; x += 32) {
        const bend = waves.reduce(
          (sum, { frequency, phase, size }) =>
            sum + size * Math.sin(phase + frequency * x + y * 0.004),
          0,
        );
        context.lineTo(x, top + y + bend);
      }
      context.lineWidth = 0.6 + random() * 2.4;
      context.strokeStyle = `hsl(${hue - 5} 36% ${light - 14 - random() * 16}% / ${0.08 + random() * 0.3})`;
      context.stroke();
    }

    for (let pore = 0; pore < 2600; pore++) {
      context.fillStyle = `hsl(${hue - 6} 34% ${light - 20}% / ${0.12 + random() * 0.22})`;
      context.fillRect(
        random() * SIZE,
        top + random() * height,
        6 + random() * 34,
        1,
      );
    }
    context.restore();
    context.fillStyle = 'rgb(28 15 6 / 85%)';
    context.fillRect(0, top - 1.5, SIZE, 3);
  }
  const texture = new CanvasTexture(canvas);
  texture.anisotropy = 16;
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;

  return texture;
}

/** Always the same numbers, so that the wood does not change between two pictures. */
function createRandom(): () => number {
  let seed = 7;

  return () => {
    seed = (seed * 16_807) % 2_147_483_647;
    return seed / 2_147_483_647;
  };
}
