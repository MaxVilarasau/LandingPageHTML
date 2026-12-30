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
  const ease = k => k * k * k * (k * (k * 6 - 15) + 10);
  const slope = (h, x, y, z) => {
    h &= 15;
    const u = h < 8 ? x : y;
    const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
    return (h & 1 ? -u : u) + (h & 2 ? -v : v);
  };
  // Perlin noise. Written out flat, without helpers inside, because it runs tens of thousands of times a second.
  const layer = (x, y, z) => {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
    x -= X; y -= Y; z -= Z;
    const u = ease(x), v = ease(y), w = ease(z), x1 = x - 1, y1 = y - 1, z1 = z - 1;
    const A = table[X & 255] + Y, B = table[(X + 1) & 255] + Y;
    const AA = table[A & 255] + Z, AB = table[(A + 1) & 255] + Z, BA = table[B & 255] + Z, BB = table[(B + 1) & 255] + Z;
    let a = slope(table[AA & 255], x, y, z), b = slope(table[AB & 255], x, y1, z);
    a += (slope(table[BA & 255], x1, y, z) - a) * u;
    b += (slope(table[BB & 255], x1, y1, z) - b) * u;
    let c = slope(table[(AA + 1) & 255], x, y, z1), d = slope(table[(AB + 1) & 255], x, y1, z1);
    c += (slope(table[(BA + 1) & 255], x1, y, z1) - c) * u;
    d += (slope(table[(BB + 1) & 255], x1, y1, z1) - d) * u;
    a += (b - a) * v;
    c += (d - c) * v;
    return a + (c - a) * w;
  };
  return (x, y, t) => 0.5 * layer(x, y, t) + 0.25 * layer(x * 2, y * 2, t * 2) + 0.125 * layer(x * 4, y * 4, t * 4) + 0.0625 * layer(x * 8, y * 8, t * 8);
}

class Field {
  static noise = makeNoise(1);
  static colors = ["#ffffff", "#283237"]; // the two colourings: a cell takes one, its cross the other
  static ratio() { return Math.min(devicePixelRatio || 1, 2); }

  constructor(canvas, options) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false });
    this.time = 0;
    this.waves = [];
    Object.assign(this, {
      cell: 28,     // px
      blob: 4,      // cells per noise step: 1.4 is confetti, 10 is continents
      speed: 0.6,   // noise steps per second
      depth: 40,    // where in the noise the centre sits, from top to bottom
      veil: null,   // (px, py, x, y, noise) => how high the noise must be there to turn a cell dark. 0 is the normal field, 1 keeps it light
      blank: null,  // (x, y) => true while a light cell has no sign yet
      span: null,   // [from, to] px of the canvas to paint, when most of it is off screen
      middle: null, // px from the top to the centre cell, when it isn't the middle of the canvas
      sample: null, // (field, x, y) => number, to replace the noise. x and y in cells from the centre
    }, options);
    this.layout();
    new ResizeObserver(() => this.layout()).observe(canvas);
  }

  // Moves the centre cell, and where it sits in the noise.
  place(middle, depth) {
    if (middle === this.middle && depth === this.depth) return;
    this.middle = middle;
    this.depth = depth;
    this.moved = true;
  }

  layout() {
    const { canvas } = this, dpr = Field.ratio();
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr)), h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    const size = Math.max(4, Math.round(this.cell * dpr));
    if (!this.moved && w === canvas.width && h === canvas.height && size === this.size) return;
    this.moved = false;
    if (w !== canvas.width) canvas.width = w;
    if (h !== canvas.height) canvas.height = h;
    this.size = size;
    this.dpr = dpr;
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
    const count = this.cols * this.rows;
    if (this.shown?.length === count) this.shown.fill(-1);
    else this.shown = new Int8Array(count).fill(-1);
    this.draw(0);
  }

  value(col, row) {
    const x = col - this.halfX, y = row + this.first;
    const n = this.sample ? this.sample(this, x, y) : this.noise(x / this.blob + 40, y / this.blob + this.depth, this.time);
    if (!this.veil && !this.waves.length) return n > 0 ? 1 : 0;
    const px = (this.left + (col + 0.5) * this.size) / this.dpr, py = (this.top + (row + 0.5) * this.size) / this.dpr;
    let on = n > (this.veil ? this.veil(px, py, x, y, n) : 0);
    for (const w of this.waves) {
      if (Math.abs(Math.hypot(px - w.x, py - w.y) - w.age * 900) < this.px * 1.4) on = !on;
    }
    return on ? 1 : this.blank?.(x, y) ? 2 : 0;
  }

  wave(x, y) {
    this.waves.push({ x, y, age: 0 });
    if (this.waves.length > 6) this.waves.shift();
  }

  // Advance time and repaint only the cells that flipped.
  draw(seconds, frozen) {
    if (!frozen) this.time = (this.time + seconds * this.speed) % 256;
    if (this.waves.length) this.waves = this.waves.filter(w => (w.age += seconds) < 2.4);
    const { cols, rows, size, left, top, shown, span, dpr } = this, flipped = [[], [], []]; // light, dark, light without a sign
    const from = span ? Math.max(0, Math.floor((span[0] * dpr - top) / size)) : 0;
    const to = span ? Math.min(rows - 1, Math.floor((span[1] * dpr - top) / size)) : rows - 1;
    for (let row = from, i = from * cols; row <= to; row++) {
      for (let col = 0; col < cols; col++, i++) {
        const v = this.value(col, row);
        if (v === shown[i]) continue;
        shown[i] = v;
        flipped[v].push(left + col * size, top + row * size);
      }
    }
    const [light, dark] = Field.colors;
    this.paint(flipped[0], light, dark, -1);
    this.paint(flipped[1], dark, light, 1);
    this.paint(flipped[2], light);
  }

  // Cells of one colouring, as x, y pairs. Light cells carry <, dark ones >, so a cell that changes colour turns its sign around.
  // Each sign is two slanted bars: it needs no font and keeps its proportions at any size. way: 1 points right, -1 left.
  paint(cells, ground, sign, way) {
    if (!cells.length) return;
    const { ctx, size: s } = this;
    ctx.fillStyle = ground;
    for (let i = 0; i < cells.length; i += 2) ctx.fillRect(cells[i], cells[i + 1], s, s);
    if (!sign) return;
    ctx.fillStyle = sign;
    const long = s * 0.38, thick = s * 0.08, rise = s * 0.18, inset = (s - long) / 2;
    for (const slant of [rise / long, -rise / long]) {
      ctx.setTransform(1, slant, 0, 1, 0, 0); // everything leans, so a plain bar comes out slanted
      const start = (s - thick) / 2 - (way > 0 ? slant * long : 0); // height of its left end in the cell
      for (let i = 0; i < cells.length; i += 2) {
        const x = cells[i] + inset;
        ctx.fillRect(x, cells[i + 1] + start - slant * x, long, thick);
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
}
Field.prototype.noise = Field.noise;
