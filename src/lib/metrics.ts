type Pixels = { width: number; height: number; data: Uint8ClampedArray };

const luma = ({ data }: Pixels) => {
  const out = new Float32Array(data.length / 4);
  for (let i = 0; i < out.length; i++) out[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
  return out;
};

/** Peak signal-to-noise ratio in decibels. Higher means closer to the original, pixel by pixel. */
export function psnr(a: Pixels, b: Pixels): number {
  const [x, y] = [luma(a), luma(b)];
  let sum = 0;
  for (let i = 0; i < x.length; i++) sum += (x[i] - y[i]) ** 2;
  return sum === 0 ? Infinity : 10 * Math.log10((255 * 255 * x.length) / sum);
}

/** Structural similarity from 0 to 1, averaged over 8 by 8 windows. */
export function ssim(a: Pixels, b: Pixels): number {
  const [x, y] = [luma(a), luma(b)];
  const [c1, c2, n] = [(0.01 * 255) ** 2, (0.03 * 255) ** 2, 64];
  let total = 0;
  let windows = 0;
  for (let top = 0; top + 8 <= a.height; top += 4) {
    for (let left = 0; left + 8 <= a.width; left += 4) {
      let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
      for (let j = 0; j < 8; j++) {
        for (let i = 0; i < 8; i++) {
          const k = (top + j) * a.width + left + i;
          sx += x[k]; sy += y[k]; sxx += x[k] ** 2; syy += y[k] ** 2; sxy += x[k] * y[k];
        }
      }
      const [mx, my] = [sx / n, sy / n];
      const [vx, vy, cov] = [sxx / n - mx * mx, syy / n - my * my, sxy / n - mx * my];
      total += ((2 * mx * my + c1) * (2 * cov + c2)) / ((mx * mx + my * my + c1) * (vx + vy + c2));
      windows++;
    }
  }
  return total / windows;
}
