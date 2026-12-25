import { context, makeCanvas, pixelsOf } from "./image";

/** Differences this large, in grey levels out of 255, get the brightest colour. */
export const FULL = 25;

/** Black for no difference, through blue, to white. */
export function heat(part: number): [number, number, number] {
  const stops = [[8, 12, 17], [11, 90, 138], [122, 190, 230], [255, 255, 255]];
  const at = Math.min(1, Math.max(0, part)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(at));
  return stops[i].map((v, c) => Math.round(v + (stops[i + 1][c] - v) * (at - i))) as [number, number, number];
}

const grey = (d: Uint8ClampedArray, i: number) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];

/** Maps how far apart two images of the same size are. */
export function changeMap(a: HTMLCanvasElement, b: HTMLCanvasElement): HTMLCanvasElement {
  const [x, y] = [pixelsOf(a), pixelsOf(b)];
  const colours = Array.from({ length: 256 }, (_, i) => heat(i / 255));
  for (let i = 0; i < x.data.length; i += 4) {
    const colour = colours[Math.min(255, Math.round((Math.abs(grey(x.data, i) - grey(y.data, i)) / FULL) * 255))];
    x.data[i] = colour[0];
    x.data[i + 1] = colour[1];
    x.data[i + 2] = colour[2];
  }
  const out = makeCanvas(a.width, a.height);
  context(out).putImageData(x, 0, 0);
  return out;
}

/** Brightness along one row of an image, from left to right. */
export function rowOf(canvas: HTMLCanvasElement, part: number): number[] {
  const y = Math.min(canvas.height - 1, Math.floor(part * canvas.height));
  const { data } = context(canvas).getImageData(0, y, canvas.width, 1);
  return Array.from({ length: canvas.width }, (_, x) => grey(data, x * 4));
}

/** Two or three versions next to each other with their names underneath, for a report or slide. */
export function sheet(parts: { label: string; image: HTMLCanvasElement }[], width: number, height: number): HTMLCanvasElement {
  const gap = Math.round(width / 50);
  const strip = Math.round(width / 11);
  const out = makeCanvas(parts.length * width + (parts.length - 1) * gap, height + strip);
  const ctx = context(out);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.imageSmoothingQuality = "high";
  ctx.font = `600 ${Math.round(strip * 0.42)}px "Source Sans 3 Variable", sans-serif`;
  ctx.textBaseline = "middle";
  parts.forEach(({ label, image }, i) => {
    ctx.drawImage(image, i * (width + gap), 0, width, height);
    ctx.fillStyle = "#0d1a24";
    ctx.fillText(label, i * (width + gap), height + strip / 2);
  });
  return out;
}
