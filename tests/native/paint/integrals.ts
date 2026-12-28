const unit = (x: number) => Math.min(1, Math.max(x, 0));
const sample = (image: Buffer, x: number, y: number, ch: number) => image.readUInt8(4 * (320 * y + x) + ch);
const error = (actual: number, value: number) => Math.abs(actual - Math.round(255 * unit(value)));

export const contours = (image: Buffer) => {
  let outer = 0;
  let inner = 0;
  for (let y = 0; y < 120; y++) for (let x = 0; x < 160; x++) {
    const nearest_x = Math.max(35.25, Math.min(x + 0.5, 100.75));
    const nearest_y = Math.max(36.75, Math.min(y + 0.5, 69.25));
    const distance = Math.hypot(x + 0.5 - nearest_x, y + 0.5 - nearest_y);
    outer = Math.max(outer, error(sample(image, x, y, 3), 23.5 - distance));
    inner = Math.max(inner, error(sample(image, x, y, 0), 21.25 - distance));
  }
  return { outer, inner };
};

export const ramp = (image: Buffer) => {
  let alpha = 0;
  let grey = 0;
  for (let x = 0; x < 160; x++) {
    const width = Math.max(0, Math.min(x + 1, 131.25) - Math.max(x, 16.375));
    const linear = unit((x - 30) / 80) ** 3;
    const encoded = linear <= 0.0031308 ? 12.92 * linear : 1.055 * linear ** (1 / 2.4) - 0.055;
    for (let y = 120; y < 240; y++) {
      const amount = y >= 139 && y < 202 ? 0.625 * width : 0;
      alpha = Math.max(alpha, error(sample(image, x, y, 3), amount));
      for (const ch of [0, 1, 2]) grey = Math.max(grey, error(sample(image, x, y, ch), amount * encoded));
    }
  }
  return { alpha, grey };
};

const normal = (x: number, sigma: number) => Math.exp(-(x * x) / (2 * sigma * sigma)) / (sigma * Math.sqrt(2 * Math.PI));

const integral = (left: number, right: number, at: number, sigma: number) => {
  const n = Math.ceil(8 * (right - left));
  const step = (right - left) / n;
  let area = 0;
  for (let i = 0; i < n; i++) area += normal(left + (i + 0.5) * step - at, sigma) * step;
  return area;
};

export const rectangle = (image: Buffer) => {
  const horizontal = Array.from({ length: 160 }, (_, x) => integral(195, 265, x + 160.5, 6.5));
  let worst = 0;
  for (let y = 0; y < 120; y++) {
    const vertical = integral(22, 74, y + 0.5, 6.5);
    for (const [x, amount] of horizontal.entries()) {
      worst = Math.max(worst, error(sample(image, x + 160, y, 3), amount * vertical));
    }
  }
  return worst;
};

export const disc = (image: Buffer) => {
  const strips = Array.from({ length: 42 * 16 }, (_, i) => {
    const x = (i + 0.5) / 16 - 21;
    const height = Math.sqrt(21 ** 2 - x ** 2);
    return { x, weight: integral(-height, height, 0, 4.5) / 16 };
  });
  let worst = 0;
  for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]] as const) {
    for (let d = -43; d <= 43; d++) {
      const distance = Math.hypot(dx * d, dy * d);
      const mass = strips.reduce((sum, s) => sum + s.weight * normal(distance - s.x, 4.5), 0);
      const outside = unit(Math.hypot(7 + dx * d, 5 + dy * d) - 17.5);
      worst = Math.max(worst, error(sample(image, 227 + dx * d, 172 + dy * d, 3), mass * outside));
    }
  }
  return worst;
};
