import { describe, expect, it } from "vitest";
import { heat } from "../src/lib/analysis";
import { bell, blurred, shrunk } from "../src/lib/damage";
import { isDicom, readDicom } from "../src/lib/dicom";
import { psnr, ssim } from "../src/lib/metrics";
import { cutTile, isGray, PAD, planTiles, SCALE, TILE, trimTile } from "../src/lib/tiles";

const image = (width: number, height: number, at: (x: number, y: number) => number) => {
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.fill(at(x, y), (y * width + x) * 4, (y * width + x) * 4 + 3);
  return { width, height, data };
};

describe("tiles", () => {
  it("covers every pixel exactly once", () => {
    for (const [w, h] of [[1, 1], [136, 136], [137, 300], [366, 520]]) {
      const seen = new Uint8Array(w * h);
      for (const t of planTiles(w, h)) for (let y = t.y; y < t.y + t.h; y++) for (let x = t.x; x < t.x + t.w; x++) seen[y * w + x]++;
      expect(seen.every((n) => n === 1)).toBe(true);
    }
  });

  it("puts tiles back where they came from", () => {
    const { width, height, data } = image(200, 150, (x, y) => (x * 7 + y * 13) % 256);
    for (const tile of planTiles(width, height)) {
      const cut = cutTile(data, width, height, tile);
      const size = TILE * SCALE;
      const grown = new Float32Array(3 * size * size); // stands in for the network: repeats each pixel 4 by 4
      for (let c = 0; c < 3; c++) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) grown[c * size * size + y * size + x] = cut[c * TILE * TILE + (y >> 2) * TILE + (x >> 2)];
      const out = trimTile(grown, tile, false);
      for (const [x, y] of [[0, 0], [tile.w - 1, tile.h - 1]]) {
        expect(out[(y * SCALE * tile.w * SCALE + x * SCALE) * 4]).toBe(data[((tile.y + y) * width + tile.x + x) * 4]);
      }
    }
    expect(PAD).toBeGreaterThan(0);
  });

  it("tells gray images from colour ones", () => {
    const gray = image(4, 4, () => 90);
    expect(isGray(gray.data)).toBe(true);
    gray.data[0] = 200;
    expect(isGray(gray.data)).toBe(false);
  });
});

describe("scores", () => {
  const a = image(32, 32, (x, y) => (x * 9 + y * 5) % 200);
  it("gives identical images a perfect score", () => {
    expect(psnr(a, a)).toBe(Infinity);
    expect(ssim(a, a)).toBeCloseTo(1, 6);
  });
  it("matches the PSNR formula for a constant error", () => {
    const b = image(32, 32, (x, y) => ((x * 9 + y * 5) % 200) + 10);
    expect(psnr(a, b)).toBeCloseTo(20 * Math.log10(255 / 10), 2);
    expect(ssim(a, b)).toBeLessThan(1);
  });
});

describe("damage", () => {
  it("blurs without changing the overall brightness", () => {
    const dot = new Float32Array(21 * 21);
    dot[10 * 21 + 10] = 100;
    const out = blurred(dot, 21, 21, 1.5);
    expect(out.reduce((a, b) => a + b)).toBeCloseTo(100, 2);
    expect(out[10 * 21 + 10]).toBeLessThan(10);
    expect(out[10 * 21 + 8]).toBeCloseTo(out[8 * 21 + 10], 5);
  });
  it("averages blocks when shrinking", () => {
    const out = shrunk(Float32Array.from({ length: 64 }, (_, i) => (i % 8 < 4 ? 10 : 30)), 8, 8);
    expect([...out]).toEqual([10, 30, 10, 30]);
  });
  it("makes repeatable noise with the right spread", () => {
    const [a, b] = [bell(1), bell(1)];
    const values = Array.from({ length: 20000 }, a);
    expect(values.slice(0, 5)).toEqual(Array.from({ length: 5 }, b));
    expect(values.reduce((x, y) => x + y) / values.length).toBeCloseTo(0, 1);
    expect(Math.sqrt(values.reduce((x, y) => x + y * y, 0) / values.length)).toBeCloseTo(1, 1);
  });
});

describe("change map", () => {
  it("gets brighter as the difference grows", () => {
    const light = [0, 0.25, 0.5, 0.75, 1].map((p) => heat(p).reduce((a, b) => a + b));
    expect(light).toEqual([...light].sort((a, b) => a - b));
    expect(heat(2)).toEqual([255, 255, 255]);
  });
});

describe("DICOM", () => {
  const file = (syntax: string, photometric: string) => {
    const bytes: number[] = [...new Array(128).fill(0), ..."DICM"].map((c) => (typeof c === "string" ? c.charCodeAt(0) : c));
    const u16 = (n: number) => [n & 255, n >> 8];
    const put = (g: number, e: number, vr: string, value: number[]) => {
      if (value.length % 2) value.push(vr === "UI" ? 0 : 32);
      const long = vr === "OW";
      bytes.push(...u16(g), ...u16(e), vr.charCodeAt(0), vr.charCodeAt(1), ...(long ? [0, 0, ...u16(value.length), 0, 0] : u16(value.length)), ...value);
    };
    const text = (s: string) => [...s].map((c) => c.charCodeAt(0));
    const uid = text(syntax);
    if (uid.length % 2) uid.push(0);
    put(2, 0, "UL", [...u16(8 + uid.length), 0, 0]);
    put(2, 0x10, "UI", uid);
    put(0x28, 2, "US", u16(1));
    put(0x28, 4, "CS", text(photometric));
    put(0x28, 0x10, "US", u16(1));
    put(0x28, 0x11, "US", u16(3));
    put(0x28, 0x100, "US", u16(16));
    put(0x28, 0x103, "US", u16(0));
    put(0x7fe0, 0x10, "OW", [...u16(0), ...u16(2000), ...u16(4000)]);
    return new Uint8Array(bytes);
  };
  const reds = (d: Uint8ClampedArray) => [d[0], d[4], d[8]];

  it("reads 16-bit pixels and stretches them to the full range", () => {
    const bytes = file("1.2.840.10008.1.2.1", "MONOCHROME2");
    expect(isDicom(bytes)).toBe(true);
    const { width, height, data } = readDicom(bytes);
    expect([width, height]).toEqual([3, 1]);
    expect(reds(data)).toEqual([0, 128, 255]);
  });
  it("flips files that store white as zero", () => expect(reds(readDicom(file("1.2.840.10008.1.2.1", "MONOCHROME1")).data)).toEqual([255, 128, 0]));
  it("explains compressed files", () => expect(() => readDicom(file("1.2.840.10008.1.2.4.70", "MONOCHROME2"))).toThrow(/compressed/));
});
