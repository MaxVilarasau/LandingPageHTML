(() => {
  const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = t => t * t * (3 - 2 * t);
  const SIGNS = ["‹", "›"];
  const root = document.documentElement;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const flat = matchMedia("(max-width: 900px), (max-height: 660px)"); // must match style.css
  const noise = Field.noise;
  let paused = calm;

  /* ---------- fields ---------- */
  const heroCell = () => (innerWidth < 600 ? 22 : innerWidth < 1400 ? 28 : 32);
  // Home ends close up, About starts there and zooms out on the way down, and Projects stays small: one field across the three, with one clock.
  const ZOOM = 4.2, closeUp = () => heroCell() * ZOOM;
  const closest = () => Math.max(innerWidth, innerHeight) * 0.65; // where the opening starts: one sign fills the screen

  // Thesis: a price surfaces from the noise, climbs from left to right, blinks three times once complete, and sinks back. Every run is a new random market.
  const STEPS = 60, WAIT = 0.6, DRAW = 5.5, REST = 0.4, BLINKS = 3, FLASH = 0.5, RUN = WAIT + DRAW + REST + BLINKS * FLASH + 0.8; // the noise starts to rise under the last blink, so it follows at once
  const newMarket = () => {
    const swing = 0.018 + Math.random() * 0.02, walk = [0];
    for (let i = 1; i <= STEPS; i++) walk.push(walk[i - 1] + (Math.random() + Math.random() + Math.random() - 1.5) * 2 * swing);
    // Pin both ends, so the path wanders freely but always finishes high.
    return walk.map((w, i) => clamp(0.13 + 0.71 * (i / STEPS) + w - (walk[STEPS] * i) / STEPS, 0.06, 0.93));
  };
  const market = { price: newMarket(), t: calm ? WAIT + DRAW : 0 };
  const thesis = (f, x, y) => {
    const n = f.cols - 1, col = x + f.halfX, height = f.rows - 1 - (y + f.halfY), t = market.t;
    const head = clamp((t - WAIT) / DRAW) * n;
    const price = Math.round(market.price[Math.round((clamp(col, 0, n) / n) * STEPS)] * (f.rows - 1));
    const since = t - WAIT - DRAW - REST; // each blink: half the time off, half on. Keep FLASH above 0.34, faster flashing can trigger seizures
    const off = since >= 0 && since < BLINKS * FLASH && since % FLASH < FLASH / 2;
    const chart = !off && col <= head && height <= price ? 1 : -1; // solid and still below the price, empty above it
    const clear = smooth(clamp(Math.min(t / 1.8, (RUN - t) / 1.4))); // the same rise and fall as the eye
    return noise(x / 2.2 + 60, y / 2.2 + 60, f.time) * (1 - clear * 0.8) + chart * clear * 0.32;
  };

  // Paper: an eye rises out of the noise, looks around, and sinks back. It blinks when clicked.
  const CYCLE = 26;
  const LOOKS = [[-4, -2], [4, -2], [-4, 2], [4, 2]]; // in cells: only the four corners
  const between = (a, b) => a + Math.random() * (b - a);
  const newEye = () => ({ x: 0, y: 0, from: [0, 0], to: [0, 0], move: 1, pace: 0.2, shut: 9, rest: between(0.4, 1.2) });
  let eye = newEye();
  const lookAt = to => {
    eye.from = [eye.x, eye.y]; eye.to = to; eye.move = 0;
    eye.pace = 0.13 + Math.hypot(to[0] - eye.x, to[1] - eye.y) * 0.014; // longer looks take a little longer
  };
  const animateEye = (dt, s) => {
    // From the centre it glances somewhere, then comes back and rests in the centre again.
    const away = eye.to[0] || eye.to[1], leaving = s > CYCLE - 2.8;
    eye.rest -= dt;
    if (away) {
      if (eye.rest < 0 || leaving) { lookAt([0, 0]); eye.rest = between(2.4, 4.6); }
    } else if (eye.rest < 0 && s > 2.4 && !leaving) {
      lookAt(LOOKS[(Math.random() * LOOKS.length) | 0]);
      eye.rest = between(0.9, 1.9);
    }
    eye.move = Math.min(1, eye.move + dt / eye.pace);
    const k = smooth(eye.move);
    eye.x = eye.from[0] + (eye.to[0] - eye.from[0]) * k;
    eye.y = eye.from[1] + (eye.to[1] - eye.from[1]) * k;
    eye.shut += dt;
  };
  const openness = t => (t < 0.14 ? 1 - smooth(t / 0.14) : t < 0.22 ? 0 : t < 0.46 ? smooth((t - 0.22) / 0.24) : 1);
  const viewing = (f, x, y) => {
    const s = (f.time / 0.6) % CYCLE, u = x / f.cols, v = y / f.rows, cell = 1 / f.rows;
    const r = Math.hypot(x - Math.round(eye.x), y - Math.round(eye.y)); // cells from the middle of the iris, so its shape never depends on the window
    const lid = 0.25 - u * u * 1.15;
    // The upper lid drops to meet the lower one, leaving a thin curve when shut. It also follows the eye down.
    const open = openness(eye.shut) * (1 - Math.max(0, eye.y) * 0.05);
    const top = lid - Math.max(1.6 * cell, 2 * lid * open);
    const inside = lid > 0 && v < lid && v > top;
    const lash = inside && (v <= top + 1.2 * cell || v >= lid - 1.1 * cell); // keeps the outline whole when the iris reaches the edge
    const dark = inside && (lash || r < 2.3 || r >= 5.11);
    const clear = smooth(clamp(Math.min(s / 1.8, (CYCLE - s) / 1.4)));
    return noise(x / 2.2 + 90, y / 2.2 + 90, f.time) * (1 - clear * 0.8) + (dark ? 1 : -1) * clear * 0.32;
  };

  // Resume: one picture per panel, drawn cell by cell. "#" is a dark cell.
  const PICTURES = {
    briefcase: `
.......#######.......
......#########......
......##.....##......
......##.....##......
.###################.
#####################
#####################
#####################
#####################
########.....########
.........###.........
########.###.########
########.....########
#####################
#####################
#####################
.###################.`,
    cap: `
..........#..........
.......#######.......
....#############....
.###################.
#####################
.###################.
....#############..#.
.......#######.....#.
....##....#....##..#.
....####.....####..#.
....#############..#.
....#############..#.
....#############.###
.....###########..###
.......#######....###
..................#.#`,
    trophy: `
....#############....
.###################.
##..######.######..##
##..#####..######..##
##..######.######..##
.##.######.######.##.
.###.#####.#####.###.
..###.###...###.###..
......#########......
.......#######.......
........#####........
.........###.........
.........###.........
.........###.........
.......#######.......
......#########......
.....###########.....
.....###########.....`,
  };
  const since = (f, start) => (f.time - start + 256) % 256; // the noise clock wraps around at 256
  const picture = (name, blob) => {
    const rows = PICTURES[name].trim().split("\n"), h = rows.length, w = rows[0].length;
    const dark = (x, y) => rows[y]?.[x] === "#";
    const near = (x, y) => { for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (Math.abs(i) + Math.abs(j) < 4 && dark(x + i, y + j)) return true; return false; };
    // 1 is the picture, -1 is the clear edge around it, 0 is open field.
    const map = Array.from({ length: h + 4 }, (_, y) => Array.from({ length: w + 4 }, (_, x) => (dark(x - 2, y - 2) ? 1 : near(x - 2, y - 2) ? -1 : 0)));
    return (f, x, y) => {
      const at = map[y + (h >> 1) + 2]?.[x + (w >> 1) + 2] ?? 0;
      const n = noise(x / blob + 40, y / blob + 40, f.time);
      if (!at) { // the field thins out near the picture
        const away = Math.max(Math.abs(x) - w / 2, Math.abs(y) - h / 2, 0);
        return n - 0.04 - 0.45 * Math.max(0, 1 - away / 5);
      }
      const line = x + y * 0.6, over = place => Math.abs(line - place) < 0.9; // a thin shine crosses now and then, and once more for every click
      const glint = at > 0 && (over(((f.time * 26) % 130) - 26) || f.shines.some(start => over(since(f, start) * 26 - 16)));
      const clear = calm ? 1 : smooth(clamp((since(f, f.since) - 0.1) / 0.8)); // surfaces when its panel arrives
      return n * (1 - clear) + (glint ? -1 : at) * clear * 0.4;
    };
  };

  const setup = {
    hero: { cell: calm ? heroCell() : closest(), blob: 5.5, speed: 0, veil: calm ? null : () => 1, blank: calm ? null : () => true }, // opens all white, with no signs
    about: { cell: closeUp(), blob: 5.5 / ZOOM, speed: 0 },
    projects: { cell: heroCell(), blob: 5.5, speed: 0 },
    foot: { cell: heroCell(), blob: 3.6, time: 20, sample: (f, x, y) => { // a light row on top keeps it apart from the CV
      const top = y <= f.first + (f.top < -f.size / 2 ? 1 : 0);
      return top ? -1 : noise(x / f.blob + 20, y / f.blob + 20, f.time);
    } },
    thesis: { sample: thesis, time: 10 },
    viewing: { sample: viewing, time: calm ? 1.5 : 0 },
    fine: { sample: picture("briefcase", 1.4), time: 0 },
    mid: { sample: picture("cap", 3.4), time: 40 },
    wide: { sample: picture("trophy", 5), time: 80 },
  };
  const fields = {};
  const all = $$("[data-field]").map(canvas => {
    const name = canvas.dataset.field, field = (fields[name] = new Field(canvas, { since: 0, shines: [], ...setup[name] }));
    field.seen = false;
    return field;
  });
  let stale = true; // something changed that a paused page still has to paint once
  const watcher = new IntersectionObserver(list => list.forEach(e => { // scenes start over when they come into view
    const f = all.find(f => f.canvas === e.target);
    if (e.isIntersecting && !f.seen) { f.since = f.time; if (f === fields.thesis && !calm) market.t = 0; }
    f.seen = e.isIntersecting;
    stale = true;
  }));
  all.forEach(f => watcher.observe(f.canvas));

  const setCell = (f, cell) => { f.cell = cell; f.layout(); };
  const sizeFields = () => {
    for (const n of ["thesis", "viewing"]) setCell(fields[n], fields[n].canvas.clientWidth / 30);
    setCell(fields.foot, heroCell());
    for (const n of ["fine", "mid", "wide"]) setCell(fields[n], flat.matches ? 11 : fields[n].canvas.clientWidth / 26);
  };

  /* ---------- letters that flicker through the sign in both colourings ---------- */
  const split = el => {
    const size = parseFloat(getComputedStyle(el).fontSize), text = el.textContent;
    el.textContent = "";
    const wrap = document.createElement("span"); wrap.setAttribute("aria-hidden", "true"); el.append(wrap);
    const chars = text.split(" ").flatMap((t, i) => {
      if (i) wrap.append(" ");
      const word = document.createElement("span"); word.className = "word"; wrap.append(word);
      return [...t].map(c => { const s = document.createElement("span"); s.className = "ch"; s.textContent = s.dataset.c = c; word.append(s); return s; });
    });
    chars.map(s => s.getBoundingClientRect().width / size).forEach((w, i) => (chars[i].style.width = w + "em")); // keeps the line still while the sign passes through
    if (!el.closest("h1")) { const sr = document.createElement("span"); sr.className = "sr"; sr.textContent = text; el.prepend(sr); } // screen readers get the plain words
    return chars;
  };
  // One entry per title that is glitching now. The frame loop steps them all, every 110 ms.
  const running = new Map();
  const settle = s => { s.textContent = s.dataset.c; s.classList.remove("inv"); };
  const flicker = (chars, length) => { // the letters settle from left to right, the last one exactly `length` ms from now
    if (calm || paused) return;
    const start = performance.now();
    running.set(chars, { next: start, left: chars.map((s, i) => ({ s, end: start + length * (chars.length > 1 ? 0.5 + (0.5 * i) / (chars.length - 1) : 1) })) });
  };
  const flickering = () => {
    const now = performance.now();
    for (const [chars, run] of running) {
      const step = now >= run.next;
      if (step) run.next = now + 110;
      const light = !!chars[0].closest(".is-light"); // the footer card, when it is white
      run.left = run.left.filter(({ s, end }) => {
        if (now >= end) { settle(s); return false; }
        if (!step) return true;
        const inv = Math.random() < 0.5;
        s.classList.toggle("inv", inv);
        s.textContent = SIGNS[inv === light ? 1 : 0]; // as in the field: light squares point left, dark ones right
        return true;
      });
      if (!run.left.length) running.delete(chars);
    }
  };
  // The two research scenes sit behind a curtain that closes from the top and the bottom until it meets in the middle, and opens from there.
  // On a change of publication the old one closes first, then the new one opens and starts from its beginning.
  const CLOSE = calm ? 0 : 450; // ms, must match style.css
  const curtains = $$(".paper figure").map((el, i) => ({ el, i, middle: 0, want: false, open: false }));
  let shut = 0; // when the last one to close is closed
  const drawCurtains = now => {
    for (const c of curtains) if (c.open && !c.want) { c.open = false; c.el.classList.remove("is-open"); shut = now + CLOSE; }
    for (const c of curtains) if (!c.open && c.want && now >= shut) {
      c.open = true; c.el.classList.add("is-open");
      if (!calm && !paused) { if (c.i) { fields.viewing.time = 0; eye = newEye(); } else market.t = 0; }
    }
  };
  // Every title glitches each time it comes on screen, then every few seconds while it stays there.
  const AGAIN = 7000;
  let titles = [];
  const spot = new IntersectionObserver(list => list.forEach(e => {
    const t = titles.find(t => t.el === e.target);
    if (e.intersectionRatio >= 0.5) t.seen = true; else if (!e.isIntersecting) t.seen = false;
  }), { threshold: [0, 0.5], rootMargin: "-56px 0px 0px" });
  const splitAll = () => {
    const title = (el, chars) => ({ el, chars, paper: el.closest(".paper"), seen: false, on: false, next: 0 });
    titles = [title($("h1"), $$("h1 [data-signs]").flatMap(split)), ...$$("[data-signs]").filter(el => !el.closest("h1")).map(el => title(el, split(el)))];
    titles.forEach(t => spot.observe(t.el));
  };
  const glitch = now => {
    for (const t of titles) {
      const on = t.seen && !(opening && t.el.tagName === "H1") && (!t.paper || flat.matches || t.paper.classList.contains("is-on")); // of the two papers, only the one being shown
      if (on && (!t.on || now >= t.next)) {
        const [first, again] = t.el.tagName === "H1" ? [2500, 1250] : [500, 250]; // the name in Home takes its time
        flicker(t.chars, t.on ? again : first);
        if (!calm && !paused) t.el.closest(".foot")?.classList.toggle("is-light"); // the footer card swaps its two colours with every glitch
        t.next = now + AGAIN;
      }
      t.on = on;
    }
    if (running.size) flickering();
  };

  $$("[data-words]").forEach(p => [...p.childNodes].forEach(node => {
    if (node.nodeType !== 3) return node.classList.add("w"); // links stay links
    node.replaceWith(...node.data.split(/(\s+)/).filter(Boolean).map(t => {
      if (!t.trim()) return " ";
      const s = document.createElement("span");
      s.className = "w"; s.textContent = t;
      return s;
    }));
  }));
  const words = calm ? [] : $$(".w").map(el => ({ el, top: 0, dim: false }));

  /* ---------- scrolling ---------- */
  const lenis = calm || !window.Lenis ? null : new Lenis({ lerp: 0.09 });
  // Menu clicks travel at a pace that lets the scenes on the way play: the farther, the longer, with a gentle start and end.
  const go = y => (lenis ? lenis.scrollTo(y, { duration: clamp(Math.abs(y - scrollY) / 850, 1.4, 3.6), easing: t => (1 - Math.cos(Math.PI * t)) / 2 }) : scrollTo(0, y));
  const newTab = e => e.ctrlKey || e.metaKey || e.shiftKey;
  $$('a[href^="#"]').forEach(a => a.addEventListener("click", e => {
    if (newTab(e)) return;
    const target = $(a.getAttribute("href"));
    e.preventDefault();
    go(target.getBoundingClientRect().top + scrollY - bar.offsetHeight);
    history.replaceState(null, "", a.getAttribute("href"));
    target.tabIndex = -1; target.style.outline = "none"; target.focus({ preventScroll: true });
  }));

  const lines = $$(".line"), papers = $$(".paper");
  const hero = $(".hero"), about = $(".about"), projects = $(".projects"), research = $(".research"), resume = $(".resume"), track = $(".track");
  const OPENING = 5, NAME_AT = 2, SPREAD = [1.2, 3.4]; // seconds at full speed: how long the opening zoom takes, when the name comes in, and when the dark squares spread
  let intro = calm ? 1 : 0, opening = !calm, heroP = 0, lastY = -1;

  // Where everything is on the page. Read once per layout, so scrolling never has to ask the browser again.
  const bar = $(".bar"), page = new Map();
  let nav = 0, view = 0, slack = 0; // height of the menu, room below it, and how far the CV track runs
  const locate = el => { const r = el.getBoundingClientRect(); page.set(el, { top: r.top + scrollY, height: r.height }); };
  // The cards follow the scroll softly, a little behind, so they glide even when the page moves fast.
  const glide = dt => {
    const k = 1 - Math.exp(-dt / 0.13);
    for (const s of slides) {
      if (s.jump) { s.mid = s.x = s.goal; s.jump = false; } else if (s.x === s.goal) continue;
      s.mid += (s.goal - s.mid) * k;
      s.x += (s.mid - s.x) * k;
      if (Math.abs(s.goal - s.x) + Math.abs(s.goal - s.mid) < 0.1) s.mid = s.x = s.goal;
      for (const el of s.cards) el.style.transform = `translateX(${s.x}px)`;
    }
  };
  // How far a pinned section has been scrolled, 0 to 1. Scenes start below the menu.
  const through = el => { const { top, height } = page.get(el); return clamp((scrollY + nav - top) / Math.max(1, height - view)); };
  // Home, About and Projects share one grid and one noise, so nothing breaks where they meet. About takes over the close-up cells
  // of Home, zooms out from its top to its end, around a fixed cell, and hands Projects the size Home has at rest.
  let zoomEnd = 1; // px scrolled inside About when the zoom is over
  // The cards cross the screen: they slide in from one side as their section arrives, stay still, and slide out to the other as it leaves.
  // About goes from right to left, Projects from left to right. side: where they come from, 1 is the right.
  const slides = [{ section: about, cards: $$(".about .sheet"), side: 1 }, { section: projects, cards: $$(".projects .card"), side: -1 }];
  const joinFields = () => {
    const screen = fields.hero.canvas.clientHeight, { height } = page.get(about), dpr = Field.ratio();
    zoomEnd = Math.max(1, height - screen * 1.06); // just before Projects shows
    const px = Math.round(closeUp() * dpr) / dpr, row = Math.round((zoomEnd / 2 + screen) / px); // counted from the centre of Home
    const centre = row * px - screen / 2, depth = fields.hero.depth + (row * ZOOM) / 5.5; // centre: px below the top of About
    fields.about.place(centre + 1, depth); // the canvas starts 1px early, to hide the seam. Its cells are sized while scrolling
    fields.projects.place(centre - height, depth);
    setCell(fields.projects, heroCell()); // the same size as Home at rest
  };
  const measure = () => {
    nav = bar.offsetHeight; view = innerHeight - nav; slack = track.scrollWidth - innerWidth;
    resume.style.height = flat.matches ? "" : view + Math.max(0, slack) + "px";
    [hero, about, projects, research, resume].forEach(locate);
    for (const w of words) w.top = w.el.getBoundingClientRect().top + scrollY;
    for (const c of curtains) { const box = c.el.getBoundingClientRect(); c.middle = (box.top + box.bottom) / 2 + scrollY; } // used only where they are not pinned
    for (const s of slides) {
      const wide = root.clientWidth, first = Math.min(...s.cards.map(el => el.offsetLeft)), last = Math.max(...s.cards.map(el => el.offsetLeft + el.offsetWidth));
      const enter = s.side > 0 ? wide - first : last; // px to be gone on the side they come from
      const leave = Math.min(wide * 0.8, s.side > 0 ? last : wide - first); // on the other side the page carries them off the top before they are all the way out
      if (enter !== s.enter || leave !== s.leave) s.jump = true; // after a load or a new width they are simply there
      Object.assign(s, { enter, leave });
    }
    sizeFields();
    joinFields();
    lastY = -1;
  };
  // A grid sits on whole pixels, so its centre can miss the middle of the canvas by up to half a pixel, a different half for each cell size.
  const miss = (length, size) => { const edge = length / 2 - size * (Math.ceil(length / size / 2) + 0.5); return Math.round(edge) - edge; };
  // The opening starts on plain white and holds it for a moment. Then the squares wake up in random places, different every time: the light ones
  // get their sign, some turn dark. Each blinks at its own slow pace (2 times a second at most, faster flashing can trigger seizures) before it stays.
  let spin = 0, warm = 0; // spin makes every opening different, warm is how many seconds it has run
  const ignite = () => { spin = (Math.random() * 2 ** 31) | 0; warm = 0; };
  ignite();
  const chance = (x, y, n) => { // 0 to 1, always the same for one cell of one opening
    let h = Math.imul(x + 512, 374761393) ^ Math.imul(y + 512, 668265263) ^ Math.imul(n + spin, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1103515245);
    return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
  };
  const near = (x, y) => Math.abs(x) + Math.abs(y) < 2; // the few squares that show while the picture is closest
  const pace = (x, y) => 0.26 + 0.16 * chance(x, y, 6); // seconds a blink stays on, and then off
  const lit = (x, y, n) => { // a square that turned dark by itself
    const at = near(x, y) ? (chance(x, y, 1) < 0.5 ? 1.2 + 1.2 * chance(x, y, 2) : Infinity) : chance(x, y, 1) < 0.4 ? 1.3 + 3.2 * chance(x, y, 2) ** 0.65 : Infinity;
    if (warm < at) return false;
    const beat = Math.floor((warm - at) / pace(x, y)), blinks = chance(x, y, 3) < 0.5 ? 2 : 3; // on, off, on, off...
    return beat < blinks * 2 ? beat % 2 === 0 : n > 0;
  };
  const bare = (x, y) => { // a light square that has no sign yet, or is blinking
    const k = Math.floor(chance(0, 0, 7) * 3) - 1, first = innerWidth > innerHeight ? x === k && !y : y === k && !x; // the one that starts: the centre or one next to it
    const at = first ? 0.7 + 0.3 * Math.abs(k) : near(x, y) ? 1.1 + chance(x, y, 4) : 0.9 + 1.9 * chance(x, y, 4) ** 0.7;
    if (warm < at) return true;
    const beat = Math.floor((warm - at) / pace(x, y)), blinks = chance(x, y, 5) < 0.5 ? 1 : 2;
    return beat < blinks * 2 && beat % 2 === 1;
  };
  const heroSize = () => {
    const f = fields.hero, { dpr } = f, { width, height, style } = f.canvas, gliding = intro < 1 && heroP < 1;
    const rest = Math.round(heroCell() * dpr); // cell at the end of the opening, in device pixels
    const from = closest(), to = gliding && !heroP ? rest / dpr : heroCell(), k = 1 - (1 - intro) ** 2.4 * (1 - heroP); // scrolling away finishes the opening zoom, so the cells always meet About at the same size
    const cell = from * (to / from) ** k * (1 + heroP * (ZOOM - 1));
    f.blob = 5.5 / (1 + heroP * (ZOOM - 1)); // the opening pulls back from the picture. Scrolling keeps the noise in place while cells grow, so it gets coarser
    const w = width / dpr / 2, h = height / dpr / 2, spread = clamp((intro * OPENING - SPREAD[0]) / (SPREAD[1] - SPREAD[0]));
    f.veil = spread < 1 && heroP < 1 ? (px, py, x, y, n) => (lit(x, y, n) ? -1 : Math.max(0, Math.hypot(px - w, py - h) / Math.hypot(w, h) + 0.35 - spread * 1.6) * 3 * (1 - heroP)) : null; // then they spread from the centre
    f.blank = warm < 4.6 && !heroP ? bare : null;
    // Cells are whole pixels. While the opening zoom runs, the canvas is stretched by what is missing (3% at most) and nudged so the
    // centre stays put, so it glides instead of stepping.
    if (gliding) {
      const step = Math.max(1, Math.floor(cell * dpr * 0.03)), whole = Math.floor((cell * dpr) / step) * step, scale = (cell * dpr) / whole;
      const nudge = length => (miss(length, rest) - miss(length, whole) * scale) / dpr;
      f.cell = whole / dpr;
      style.transform = `translate(${nudge(width)}px, ${nudge(height)}px) scale(${scale})`;
    } else {
      f.cell = cell;
      if (style.transform) style.transform = "";
    }
    f.layout();
  };
  const places = [["#home", hero], ['[href="#about"]', about], ['[href="#projects"]', projects], ['[href="#research"]', research], ['[href="#cv"]', resume]].map(([link, section]) => [$(".bar " + link), section]);
  let here = null;
  const onScroll = () => {
    if (scrollY === lastY) return;
    lastY = scrollY;
    stale = true;

    const now = places.filter(([, section]) => page.get(section).top - scrollY < innerHeight * 0.5).pop();
    if (now !== here) { here?.[0].removeAttribute("aria-current"); now?.[0].setAttribute("aria-current", "true"); here = now; }

    heroP = through(hero);
    heroSize();
    if (!calm) [-14, 8, -22].forEach((d, i) => (lines[i].style.transform = `translateX(${d * heroP}%)`));

    const far = clamp((scrollY + nav - page.get(about).top) / zoomEnd);
    fields.about.blob = (5.5 / ZOOM) * ZOOM ** far;
    setCell(fields.about, closeUp() / ZOOM ** far);

    for (const s of slides) {
      const { top, height } = page.get(s.section), inside = scrollY + nav - top; // px of the section already under the menu
      const wave = t => (1 - Math.cos(Math.PI * clamp(t))) / 2;
      // 1 when gone, 0 in place. Coming in and going out each take a fifth of the section's scroll at most, so it is in place for the rest
      const fifth = (0.2 * (view + height)) / view, into = Math.min(0.65, fifth), away = Math.min(0.5, fifth); // in screens
      const before = 1 - wave((inside / view + 0.95) / (into - 0.05)), after = wave(((inside - height) / view + away) / (away - 0.05));
      s.goal = s.side * (s.enter * before - s.leave * after);
    }

    if (!flat.matches) {
      const r = through(research) * 2;
      const active = r < 1 ? 0 : 1;
      const { top, height } = page.get(research), inside = scrollY + nav - top;
      const staged = inside > -0.3 * view && inside < height - 0.8 * view; // Research has the screen: from a third before it settles until the CV starts to come in
      curtains.forEach((c, i) => (c.want = staged && i === active));
      papers.forEach((el, i) => { el.classList.toggle("is-on", i === active); el.style.setProperty("--p", clamp(r - i)); });
      track.style.transform = `translateX(${-through(resume) * slack}px)`;
    } else for (const c of curtains) { const y = (c.middle - scrollY - nav) / view; c.want = y > 0.1 && y < 0.9; }
    for (const w of words) {
      const dim = w.top - scrollY > innerHeight * 0.78;
      if (dim !== w.dim) { w.dim = dim; w.el.classList.toggle("dim", dim); }
    }
  };
  // Tabbing to something off screen in a pinned scene scrolls to where it shows.
  resume.addEventListener("focusin", e => {
    if (flat.matches || e.target === resume) return;
    $(".resume .pin").scrollLeft = 0;
    const x = e.target.closest(".panel").offsetLeft;
    scrollTo(0, resume.offsetTop - bar.offsetHeight + Math.min(x, slack));
  });

  /* ---------- home, pause, wave, clock ---------- */
  // Home starts the page over: same as a reload, minus the wait and the flash.
  $("#home").addEventListener("click", e => {
    if (newTab(e)) return;
    e.preventDefault();
    history.replaceState(null, "", location.pathname);
    lenis ? lenis.scrollTo(0, { immediate: true, force: true }) : scrollTo(0, 0);
    if (calm) return;
    setPaused(false);
    for (const chars of running.keys()) chars.forEach(settle);
    running.clear();
    for (const t of titles) t.on = false;
    for (const f of all) f.waves.length = 0;
    fields.viewing.time = 0; eye = newEye();
    Object.assign(market, { price: newMarket(), t: 0 });
    intro = clock = 0; lastY = -1; ignite();
    opening = true; root.classList.add("is-opening");
  });
  const button = $("#pause");
  const setPaused = v => { paused = v; stale = true; button.classList.toggle("is-paused", v); button.title = v ? "Play animation" : "Pause animation"; button.setAttribute("aria-label", button.title); };
  button.addEventListener("click", () => setPaused(!paused));
  const joined = [fields.hero, fields.about, fields.projects];
  for (const f of joined) f.canvas.addEventListener("click", e => { // the wave crosses from one section into the next
    for (const g of joined) if (g.seen) { const r = g.canvas.getBoundingClientRect(); g.wave(e.clientX - r.left, e.clientY - r.top); }
  });
  fields.foot.canvas.addEventListener("click", e => { const r = fields.foot.canvas.getBoundingClientRect(); fields.foot.wave(e.clientX - r.left, e.clientY - r.top); });
  fields.viewing.canvas.addEventListener("click", () => {
    if (paused || eye.shut < 0.46) return; // already blinking
    eye.shut = 0;
    eye.rest = Math.max(eye.rest, 0.6); // it doesn't start a new look with the lid down
  });
  for (const n of ["fine", "mid", "wide"]) fields[n].canvas.addEventListener("click", () => { if (!paused) fields[n].shines.push(fields[n].time); });
  // Madrid time with seconds. The offset follows summer time by itself: GMT+1 in winter, GMT+2 in summer.
  const madrid = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Europe/Madrid", timeZoneName: "shortOffset" });
  const tell = () => { $("#clock").textContent = madrid.format(new Date()); setTimeout(tell, 1000 - (Date.now() % 1000)); };
  tell();

  /* ---------- one loop for everything ---------- */
  const tall = [[fields.about, about], [fields.projects, projects]];
  let last = performance.now(), clock = 0;
  const frame = now => {
    requestAnimationFrame(frame);
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    lenis?.raf(now);
    if (intro < 1) {
      warm += dt; // the opening runs slowly while the first squares blink, then picks up: 7.2 seconds in all, the name at 4.2
      intro = Math.min(1, intro + (dt * (0.35 + 0.65 * smooth(clamp((warm - 2.4) / 1.8)))) / OPENING);
      heroSize();
    }
    onScroll();
    if (!calm) glide(dt);
    if (opening && (intro * OPENING >= NAME_AT || heroP > 0.02)) { opening = false; root.classList.remove("is-opening"); } // the name comes in, or at once if you scroll
    glitch(now);
    drawCurtains(now);
    if (!paused && fields.thesis.seen && (market.t += dt) > RUN) Object.assign(market, { price: newMarket(), t: 0 });
    if (!paused && fields.viewing.seen) animateEye(dt, (fields.viewing.time / 0.6) % CYCLE);
    if (!paused) clock = (clock + dt * 0.6) % 256;
    for (const f of joined) f.time = clock;
    for (const [f, section] of tall) { const y = page.get(section).top - scrollY; f.span = [-y - 1, innerHeight - y + 1]; } // tall canvases paint only what shows
    const still = paused && intro === 1 && !stale; // nothing moves: paint only a wave, if there is one
    for (const f of all) if (!f.seen) f.waves.length = 0; else if (!still || f.waves.length) f.draw(dt, paused);
    for (const n of ["fine", "mid", "wide"]) if (fields[n].shines.length && since(fields[n], fields[n].shines[0]) > 2) fields[n].shines.shift(); // this one has crossed
    stale = false;
  };

  setPaused(paused);
  const begin = () => {
    clearTimeout(window.showName); // the frame loop takes over from the safety net in the page
    splitAll(); measure();
    addEventListener("resize", measure);
    new ResizeObserver(measure).observe(document.body);
    if (location.hash.length > 1) $(location.hash)?.scrollIntoView();
    last = performance.now();
    requestAnimationFrame(frame);
  };
  document.fonts.load("700 20px Sora", SIGNS.join("")); // the sign for the titles, ready before the first glitch
  Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1500))]).then(begin);
})();
