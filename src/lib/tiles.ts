export const SCALE = 4;
export const TILE = 160;
/** Extra pixels around each tile that are thrown away afterwards, so tiles join without seams. */
export const PAD = 12;

export type Tile = { x: number; y: number; w: number; h: number };

/** Splits an image into tiles that cover it exactly once. */
export function planTiles(width: number, height: number, core = TILE - 2 * PAD): Tile[] {
  const tiles: Tile[] = [];
  for (let y = 0; y < height; y += core) {
    for (let x = 0; x < width; x += core) {
      tiles.push({ x, y, w: Math.min(core, width - x), h: Math.min(core, height - y) });
    }
  }
  return tiles;
}

/** Cuts one padded tile out of RGBA pixels as planar 0-1 floats. Edge pixels repeat outside the image. */
export function cutTile(pixels: Uint8ClampedArray, width: number, height: number, tile: Tile): Float32Array {
  const out = new Float32Array(3 * TILE * TILE);
  for (let ty = 0; ty < TILE; ty++) {
    const sy = Math.min(height - 1, Math.max(0, tile.y - PAD + ty));
    for (let tx = 0; tx < TILE; tx++) {
      const sx = Math.min(width - 1, Math.max(0, tile.x - PAD + tx));
      const from = (sy * width + sx) * 4;
      const to = ty * TILE + tx;
      for (let c = 0; c < 3; c++) out[c * TILE * TILE + to] = pixels[from + c] / 255;
    }
  }
  return out;
}

/** Turns the network's output for one tile back into RGBA pixels, without the padding. */
export function trimTile(output: Float32Array, tile: Tile, gray: boolean): Uint8ClampedArray<ArrayBuffer> {
  const size = TILE * SCALE;
  const [w, h, pad] = [tile.w * SCALE, tile.h * SCALE, PAD * SCALE];
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const from = (y + pad) * size + x + pad;
      const to = (y * w + x) * 4;
      const r = output[from], g = output[size * size + from], b = output[2 * size * size + from];
      const mean = (r + g + b) / 3;
      out[to] = (gray ? mean : r) * 255;
      out[to + 1] = (gray ? mean : g) * 255;
      out[to + 2] = (gray ? mean : b) * 255;
      out[to + 3] = 255;
    }
  }
  return out;
}

export function isGray(pixels: Uint8ClampedArray): boolean {
  for (let i = 0; i < pixels.length; i += 4) {
    if (Math.abs(pixels[i] - pixels[i + 1]) > 6 || Math.abs(pixels[i] - pixels[i + 2]) > 6) return false;
  }
  return true;
}
