/* Two-value field: smooth noise, cut in half, one of two colourings per cell. No libraries.
   Every cell is a pure function of its place and the time. */

function makeNoise(seed) {
  // Shuffle 0-255 with a small seeded generator: same seed, same field.
  const random = () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let z = Math.imul(seed ^ (seed >>> 15), seed | 1);
    z = (z + Math.imul(z ^ (z >>> 7), z | 61)) ^ z;
    return ((z ^ (z >>> 14)) >>> 0) / 2 ** 32;
  };
  const table = Uint8Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [table[i], table[j]] = [table[j], table[i]];
  }
  const at = i => table[i & 255];
  const ease = k => k * k * k * (k * (k * 6 - 15) + 10);
  const mix = (a, b, k) => a + (b - a) * k;
  const slope = (h, x, y, z) => {
    h &= 15;
    const u = h < 8 ? x : y;
    const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
    return (h & 1 ? -u : u) + (h & 2 ? -v : v);
  };
  const layer = (x, y, z) => {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
    x -= X; y -= Y; z -= Z;
    const u = ease(x), v = ease(y), w = ease(z);
    const A = at(X) + Y, B = at(X + 1) + Y;
    const AA = at(A) + Z, AB = at(A + 1) + Z, BA = at(B) + Z, BB = at(B + 1) + Z;
    const side = (k, d) => mix(
      mix(slope(at(AA + k), x, y, d), slope(at(BA + k), x - 1, y, d), u),
      mix(slope(at(AB + k), x, y - 1, d), slope(at(BB + k), x - 1, y - 1, d), u), v);
    return mix(side(0, z), side(1, z - 1), w);
  };
  return (x, y, t) => {
    let sum = 0;
    for (let i = 0, f = 1, a = 0.5; i < 4; i++, f *= 2, a /= 2) sum += a * layer(x * f, y * f, t * f);
    return sum;
  };
}

class Field {
  constructor(canvas, options) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false });
    this.time = 0;
    this.waves = [];
    Object.assign(this, {
      cell: 28,                       // px
      blob: 4,                        // cells per noise step: 1.4 is confetti, 10 is continents
      speed: 0.6,                     // noise steps per second
      signs: ["†", "†"],              // same sign on both sides, only the colours swap
      colors: ["#ffffff", "#283237"], // cell colour for each sign; the sign takes the other
      font: '"JetBrains Mono", ui-monospace, monospace',
      noise: Field.noise,
      depth: 40,                      // where in the noise the centre sits, from top to bottom
      veil: null,                     // (px, py) => amount taken off the noise there: 0 leaves it, 1 empties it
      span: null,                     // [from, to] px of the canvas to paint, when most of it is off screen
      middle: null,                   // px from the top to the centre cell, when it isn't the middle of the canvas
      sample: null,                   // (field, x, y) => number, to replace the noise. x and y in cells from the centre
    }, options);
    this.layout();
    new ResizeObserver(() => this.layout()).observe(canvas);
  }

  layout(force) {
    const { canvas } = this, dpr = Math.min(devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr)), h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    const size = Math.max(4, Math.round(this.cell * dpr));
    if (!force && w === canvas.width && h === canvas.height && size === this.size) return;
    if (w !== canvas.width) canvas.width = w;
    if (h !== canvas.height) canvas.height = h;
    if (force || size !== this.size) { this.size = size; this.tiles = [0, 1].map(v => this.stamp(v)); }
    this.px = size / dpr;
    // One cell always sits on the centre, so changing the cell size zooms from the middle.
    this.halfX = Math.ceil(w / size / 2);
    this.halfY = Math.ceil(h / size / 2);
    this.cols = this.halfX * 2 + 1;
    this.rows = this.halfY * 2 + 1;
    this.left = Math.round(w / 2 - size * (this.halfX + 0.5));
    this.top = Math.round(h / 2 - size * (this.halfY + 0.5));
    this.first = -this.halfY; // number of the top row, counted from the centre cell
    if (this.middle !== null) {
      const middle = this.middle * dpr;
      this.first = Math.floor(0.5 - middle / size);
      this.top = Math.round(middle + size * (this.first - 0.5));
      this.rows = Math.ceil((h - this.top) / size);
    }
    this.dpr = dpr;
    this.shown = new Int8Array(this.cols * this.rows).fill(-1);
    this.draw(0);
  }

  // Draw each sign once. After this, painting a cell is one image copy.
  stamp(v) {
    const image = document.createElement("canvas"), g = image.getContext("2d"), s = this.size;
    image.width = image.height = s;
    g.fillStyle = this.colors[v];
    g.fillRect(0, 0, s, s);
    g.fillStyle = this.colors[1 - v];
    g.font = `500 ${s * 0.6}px ${this.font}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(this.signs[v], s / 2, s * 0.53);
    return image;
  }

  value(col, row) {
    const x = col - this.halfX, y = row + this.first;
    const px = (this.left + (col + 0.5) * this.size) / this.dpr, py = (this.top + (row + 0.5) * this.size) / this.dpr;
    let on = (this.sample ? this.sample(this, x, y) : this.noise(x / this.blob + 40, y / this.blob + this.depth, this.time)) > (this.veil ? this.veil(px, py) : 0);
    for (const w of this.waves) {
      if (Math.abs(Math.hypot(px - w.x, py - w.y) - w.age * 900) < this.px * 1.4) on = !on;
    }
    return on ? 1 : 0;
  }

  wave(x, y) {
    this.waves.push({ x, y, age: 0 });
    if (this.waves.length > 6) this.waves.shift();
  }

  // Advance time and repaint only the cells that flipped.
  draw(seconds, frozen) {
    if (!frozen) this.time = (this.time + seconds * this.speed) % 256;
    this.waves = this.waves.filter(w => (w.age += seconds) < 2.4);
    const line = y => Math.floor((y * this.dpr - this.top) / this.size);
    const from = this.span ? Math.max(0, line(this.span[0])) : 0, to = this.span ? Math.min(this.rows - 1, line(this.span[1])) : this.rows - 1;
    for (let row = from, i = from * this.cols; row <= to; row++) {
      for (let col = 0; col < this.cols; col++, i++) {
        const v = this.value(col, row);
        if (v === this.shown[i]) continue;
        this.shown[i] = v;
        this.ctx.drawImage(this.tiles[v], this.left + col * this.size, this.top + row * this.size);
      }
    }
  }
}
Field.noise = makeNoise(1);
