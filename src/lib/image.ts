import { isDicom, readDicom } from "./dicom";
import { SCALE } from "./tiles";

/** Longest side sent to the network. Bigger inputs don't need upscaling and would take minutes. */
export const MAX_INPUT = 1024;

export function makeCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export const context = (canvas: HTMLCanvasElement) => canvas.getContext("2d", { willReadFrequently: true })!;

export function resize(source: HTMLCanvasElement, width: number, height: number) {
  const canvas = makeCanvas(width, height);
  const ctx = context(canvas);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, width, height);
  return canvas;
}

export const pixelsOf = (canvas: HTMLCanvasElement) => context(canvas).getImageData(0, 0, canvas.width, canvas.height);

export async function readImage(file: Blob): Promise<HTMLCanvasElement> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (isDicom(bytes)) {
    const { width, height, data } = readDicom(bytes);
    const canvas = makeCanvas(width, height);
    context(canvas).putImageData(new ImageData(data, width, height), 0, 0);
    return canvas;
  }
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("This file isn't an image that can be read. Use PNG, JPEG, WebP or DICOM.");
  });
  const canvas = makeCanvas(bitmap.width, bitmap.height);
  const ctx = context(canvas);
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, bitmap.width, bitmap.height);
  ctx.drawImage(bitmap, 0, 0);
  return canvas;
}

export type Prepared = { input: HTMLCanvasElement; original?: HTMLCanvasElement; shrunk: boolean };

/** Gets an image ready for the network. In a test, the network sees a copy a quarter of the size. */
export function prepare(source: HTMLCanvasElement, test: boolean): Prepared {
  const limit = MAX_INPUT * (test ? SCALE : 1);
  const ratio = Math.min(1, limit / Math.max(source.width, source.height));
  const fit = (n: number) => (test ? Math.max(1, Math.floor((n * ratio) / SCALE)) * SCALE : Math.max(1, Math.round(n * ratio)));
  const sized = resize(source, fit(source.width), fit(source.height));
  if (!test) return { input: sized, shrunk: ratio < 1 };
  return { input: resize(sized, sized.width / SCALE, sized.height / SCALE), original: sized, shrunk: ratio < 1 };
}

export type Look = { brightness: number; contrast: number; invert: boolean };
export const PLAIN: Look = { brightness: 100, contrast: 100, invert: false };
export const lookFilter = (l: Look) => `brightness(${l.brightness}%) contrast(${l.contrast}%) invert(${l.invert ? 1 : 0})`;

/** Saves what's on screen, using the same arithmetic as the CSS filter. */
export function applyLook(canvas: HTMLCanvasElement, look: Look) {
  const image = pixelsOf(canvas);
  const table = Uint8ClampedArray.from({ length: 256 }, (_, v) => {
    const bright = Math.min(255, (v * look.brightness) / 100);
    const value = Math.min(255, Math.max(0, (bright - 127.5) * (look.contrast / 100) + 127.5));
    return look.invert ? 255 - value : value;
  });
  for (let i = 0; i < image.data.length; i++) if (i % 4 !== 3) image.data[i] = table[image.data[i]];
  const out = makeCanvas(canvas.width, canvas.height);
  context(out).putImageData(image, 0, 0);
  return out;
}

export const toBlob = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("The image is too large to save."))), "image/png"));

export function download(blob: Blob, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
