const SIZE = 256;

const hash = (x, y) => {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
};
const ease = (t) => t * t * (3 - 2 * t);

// Tileable noise: the lattice wraps, so the texture repeats without seams.
function noise(x, y, period) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const u = ease(x - xi);
  const v = ease(y - yi);
  const at = (i, j) => hash((xi + i) % period, (yi + j) % period);
  return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v;
}

function density(px, py) {
  let sum = 0;
  let amp = 0.5;
  for (let period = 4; period <= 64; period *= 2) {
    sum += amp * noise((px / SIZE) * period, (py / SIZE) * period, period);
    amp *= 0.55;
  }
  return sum;
}

function paint(alphaAt) {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(SIZE, SIZE);
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const d = density(x, y);
      const i = (y * SIZE + x) * 4;
      const shade = 214 + Math.min(41, d * 60);
      image.data.set([shade, shade, Math.min(255, shade + 5), alphaAt(d, x, y) * 255], i);
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

let deck;
let puff;
const step = (lo, hi, v) => ease(Math.min(1, Math.max(0, (v - lo) / (hi - lo))));

export const cloudDeck = () => (deck ??= paint((d) => step(0.42, 0.72, d)).toDataURL());
export const cloudPuff = () =>
  (puff ??= paint((d, x, y) => step(0.3, 0.7, d) * (1 - step(0.22, 0.5, Math.hypot(x / SIZE - 0.5, y / SIZE - 0.5)))));
