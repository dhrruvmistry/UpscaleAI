import { context, makeCanvas, pixelsOf, readImage } from "./image";
import { SCALE } from "./tiles";

export type Damage = { blur: number; noise: number; quality: number };

/** Blurs one channel with a Gaussian. Written out because Safari has no canvas blur. */
export function blurred(values: Float32Array, width: number, height: number, sigma: number): Float32Array {
  if (sigma <= 0) return values;
  const reach = Math.ceil(sigma * 3);
  const weights = Array.from({ length: 2 * reach + 1 }, (_, i) => Math.exp(-((i - reach) ** 2) / (2 * sigma * sigma)));
  const sum = weights.reduce((a, b) => a + b);
  const pass = (from: Float32Array, stepX: number, stepY: number) => {
    const to = new Float32Array(from.length);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let total = 0;
        for (let k = -reach; k <= reach; k++) {
          const sx = Math.min(width - 1, Math.max(0, x + k * stepX));
          const sy = Math.min(height - 1, Math.max(0, y + k * stepY));
          total += from[sy * width + sx] * weights[k + reach];
        }
        to[y * width + x] = total / sum;
      }
    }
    return to;
  };
  return pass(pass(values, 1, 0), 0, 1);
}

/** Averages each 4 by 4 block into one pixel. */
export function shrunk(values: Float32Array, width: number, height: number): Float32Array {
  const [w, h] = [width / SCALE, height / SCALE];
  const out = new Float32Array(w * h);
  for (let y = 0; y < h * SCALE; y++) for (let x = 0; x < w * SCALE; x++) out[Math.floor(y / SCALE) * w + Math.floor(x / SCALE)] += values[y * width + x] / SCALE ** 2;
  return out;
}

/** Random numbers with a bell-curve spread. The same seed always gives the same noise, so runs can be compared. */
export function bell(seed: number): () => number {
  const next = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next());
}

/** Makes a poor copy a quarter of the size: blur, shrink, add noise, then compress as JPEG. */
export async function damage(original: HTMLCanvasElement, { blur, noise, quality }: Damage): Promise<HTMLCanvasElement> {
  const { data, width, height } = pixelsOf(original);
  const small = shrunk(blurred(Float32Array.from({ length: width * height }, (_, i) => data[i * 4]), width, height, blur), width, height);
  const canvas = makeCanvas(width / SCALE, height / SCALE);
  const pixels = new ImageData(canvas.width, canvas.height);
  const random = bell(1);
  small.forEach((v, i) => {
    pixels.data.fill(v + random() * noise, i * 4, i * 4 + 3);
    pixels.data[i * 4 + 3] = 255;
  });
  context(canvas).putImageData(pixels, 0, 0);
  if (quality >= 100) return canvas;
  const jpeg = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality / 100));
  return jpeg ? readImage(jpeg) : canvas;
}
