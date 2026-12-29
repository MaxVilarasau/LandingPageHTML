(() => {
  const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = t => t * t * (3 - 2 * t);
  const SIGN = "†";
  const root = document.documentElement;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const flat = matchMedia("(max-width: 900px), (max-height: 660px)"); // must match style.css
  const noise = Field.noise;
  let paused = calm;

  /* ---------- fields ---------- */
  const heroCell = () => (innerWidth < 600 ? 22 : innerWidth < 1400 ? 28 : 32);
  // Home ends close up, About starts there and zooms out on the way down, and Projects stays small: one field across the three, with one clock.
  const ZOOM = 4.2, closeUp = () => heroCell() * ZOOM;
  const closest = () => Math.max(innerWidth, innerHeight) * 0.65; // where the opening starts: one cross fills the screen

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
      const glint = at > 0 && Math.abs(x + y * 0.6 - (((f.time * 26) % 130) - 26)) < 0.9; // a thin shine crosses now and then
      const clear = calm ? 1 : smooth(clamp((((f.time - f.since + 256) % 256) - 0.1) / 0.8)); // surfaces when its panel arrives
      return n * (1 - clear) + (glint ? -1 : at) * clear * 0.4;
    };
  };

  const setup = {
    hero: { cell: calm ? heroCell() : closest(), blob: 5.5, speed: 0, veil: calm ? null : () => 1 }, // opens with every square white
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
    const name = canvas.dataset.field, field = (fields[name] = new Field(canvas, { since: 0, ...setup[name] }));
    field.seen = false;
    return field;
  });
  const watcher = new IntersectionObserver(list => list.forEach(e => { const f = all.find(f => f.canvas === e.target); if (e.isIntersecting && !f.seen) { f.since = f.time; if (f === fields.thesis && !calm) market.t = 0; } f.seen = e.isIntersecting; })); // scenes start over when they come into view
  all.forEach(f => watcher.observe(f.canvas));

  const setCell = (f, cell) => { f.cell = cell; f.layout(); };
  const sizeFields = () => {
    for (const n of ["thesis", "viewing"]) setCell(fields[n], fields[n].canvas.clientWidth / 30);
    setCell(fields.foot, heroCell());
    for (const n of ["fine", "mid", "wide"]) setCell(fields[n], flat.matches ? 11 : fields[n].canvas.clientWidth / 26);
  };
  document.fonts.load('500 20px "JetBrains Mono"', SIGN).then(() => all.forEach(f => f.layout(true)), () => {});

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
  const flicker = (chars, length = 0.6, delay = 0.04) => {
    if (calm || paused || !chars) return;
    chars.forEach((s, i) => {
      clearInterval(s.timer);
      const end = performance.now() + (length + i * delay) * 1000;
      const step = () => {
        if (performance.now() > end) { clearInterval(s.timer); s.textContent = s.dataset.c; s.classList.remove("inv"); } else { s.textContent = SIGN; s.classList.toggle("inv", Math.random() < 0.5); }
      };
      s.timer = setInterval(step, 110);
      step();
    });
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
      const on = t.seen && !(t.el.tagName === "H1" && root.classList.contains("is-opening")) && (!t.paper || flat.matches || t.paper.classList.contains("is-on")); // of the two papers, only the one being shown
      if (on && (!t.on || now >= t.next)) {
        const n = t.chars.length; // long titles run through faster, so they settle in about the same time
        t.on ? flicker(t.chars, 0.35, Math.min(0.03, 0.5 / n)) : flicker(t.chars, 0.8, Math.min(0.04, 0.7 / n));
        t.next = now + AGAIN;
      }
      t.on = on;
    }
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
  const words = calm ? [] : $$(".w");

  /* ---------- scrolling ---------- */
  const lenis = calm || !window.Lenis ? null : new Lenis({ lerp: 0.09 });
  // Menu clicks travel at a pace that lets the scenes on the way play: the farther, the longer, with a gentle start and end.
  const go = y => (lenis ? lenis.scrollTo(y, { duration: clamp(Math.abs(y - scrollY) / 850, 1.4, 3.6), easing: t => (1 - Math.cos(Math.PI * t)) / 2 }) : scrollTo(0, y));
  $$('a[href^="#"]').forEach(a => a.addEventListener("click", e => {
    const target = $(a.getAttribute("href"));
    e.preventDefault();
    go(target.getBoundingClientRect().top + scrollY - $(".bar").offsetHeight);
    history.replaceState(null, "", a.getAttribute("href"));
    target.tabIndex = -1; target.style.outline = "none"; target.focus({ preventScroll: true });
  }));

  const toned = $$("[data-tone]"), lines = $$(".line"), papers = $$(".paper");
  const hero = $(".hero"), about = $(".about"), research = $(".research"), resume = $(".resume"), track = $(".track");
  const OPENING = 5, NAME_AT = 2, SPREAD = [0.5, 3]; // seconds: how long the opening zoom takes, when the name comes in, and when the dark squares spread
  let intro = calm ? 1 : 0, heroP = 0, lastY = -1, shownPaper = 0;

  // How far a pinned section has been scrolled, 0 to 1. Scenes start below the menu.
  const bar = $(".bar"), view = () => innerHeight - bar.offsetHeight;
  const through = el => { const r = el.getBoundingClientRect(); return clamp((bar.offsetHeight - r.top) / Math.max(1, r.height - view())); };
  const overflow = () => track.scrollWidth - innerWidth;
  // Home, About and Projects share one grid and one noise, so nothing breaks where they meet. About takes over the close-up cells
  // of Home, zooms out from its top to its end, around a fixed cell, and hands Projects the size Home has at rest.
  let zoomEnd = 1; // px scrolled inside About when the zoom is over
  const joinFields = () => {
    const box = $(".about"), screen = fields.hero.canvas.clientHeight, height = box.getBoundingClientRect().height;
    zoomEnd = Math.max(1, height - screen * 1.06); // just before Projects shows
    setCell(fields.about, closeUp());
    const { px } = fields.about, row = Math.round((zoomEnd / 2 + screen) / px); // counted from the centre of Home
    const centre = row * px - screen / 2; // px below the top of About
    fields.about.middle = centre + 1; // the canvas starts 1px early, to hide the seam
    fields.projects.middle = centre - height;
    fields.about.depth = fields.projects.depth = fields.hero.depth + (row * ZOOM) / 5.5;
    setCell(fields.projects, heroCell()); // the same size as Home at rest
    fields.about.layout(true);
    fields.projects.layout(true);
  };
  const measure = () => {
    resume.style.height = flat.matches ? "" : view() + Math.max(0, overflow()) + "px";
    sizeFields();
    joinFields();
    lastY = -1;
  };
  const heroSize = () => {
    const from = closest(), to = heroCell(), k = 1 - (1 - intro) ** 2.4 * (1 - heroP); // scrolling away finishes the opening zoom, so the cells always meet About at the same size
    const cell = from * (to / from) ** k * (1 + heroP * (ZOOM - 1));
    fields.hero.blob = 5.5 / (1 + heroP * (ZOOM - 1)); // the opening pulls back from the picture. Scrolling keeps the noise in place while cells grow, so it gets coarser
    const { clientWidth: w, clientHeight: h } = fields.hero.canvas, spread = clamp((intro * OPENING - SPREAD[0]) / (SPREAD[1] - SPREAD[0]));
    fields.hero.veil = spread < 1 && heroP < 1 ? (x, y) => Math.max(0, Math.hypot(x - w / 2, y - h / 2) / Math.hypot(w / 2, h / 2) + 0.35 - spread * 1.6) * 3 * (1 - heroP) : null; // dark squares spread from the centre
    // Cells are whole pixels. While the opening zoom runs, the canvas is stretched by what is missing (3% at most), so it glides instead of stepping.
    const { dpr, canvas } = fields.hero, step = Math.max(1, Math.floor(cell * dpr * 0.03)), whole = (Math.floor((cell * dpr) / step) * step) / dpr, gliding = intro < 1 && heroP < 1;
    fields.hero.cell = gliding ? whole : cell;
    canvas.style.transform = gliding ? `scale(${cell / whole})` : "";
    fields.hero.layout();
  };
  const places = [["#home", ".hero"], ['[href="#about"]', ".about"], ['[href="#projects"]', ".projects"], ['[href="#research"]', ".research"], ['[href="#cv"]', ".resume"]].map(([l, s]) => [$(".bar " + l), $(s)]);
  const onScroll = () => {
    if (scrollY === lastY) return;
    lastY = scrollY;

    const here = places.filter(([, s]) => s.getBoundingClientRect().top < innerHeight * 0.5).pop();
    places.forEach(p => (p === here ? p[0].setAttribute("aria-current", "true") : p[0].removeAttribute("aria-current")));

    const tone = toned.filter(s => s.getBoundingClientRect().top < innerHeight * 0.5).pop()?.dataset.tone || "dark";
    if (root.dataset.tone !== tone) { root.dataset.tone = tone; $('meta[name="theme-color"]').content = tone === "dark" ? "#283237" : "#ffffff"; }

    heroP = through(hero);
    heroSize();
    if (!calm) [-14, 8, -22].forEach((d, i) => (lines[i].style.transform = `translateX(${d * heroP}%)`));

    const far = clamp((bar.offsetHeight - about.getBoundingClientRect().top) / zoomEnd);
    fields.about.blob = (5.5 / ZOOM) * ZOOM ** far;
    setCell(fields.about, closeUp() / ZOOM ** far);

    if (!flat.matches) {
      const r = through(research) * 2;
      const active = r < 1 ? 0 : 1;
      if (active !== shownPaper && !calm && !paused) { if (active) { fields.viewing.time = 0; eye = newEye(); } else market.t = 0; } // each scene starts from its beginning
      shownPaper = active;
      papers.forEach((el, i) => { el.classList.toggle("is-on", i === active); el.style.setProperty("--p", clamp(r - i)); });
      track.style.transform = `translateX(${-through(resume) * overflow()}px)`;
    }
    for (const w of words) w.classList.toggle("dim", w.getBoundingClientRect().top > innerHeight * 0.78);
  };
  // Tabbing to something off screen in a pinned scene scrolls to where it shows.
  resume.addEventListener("focusin", e => {
    if (flat.matches || e.target === resume) return;
    $(".resume .pin").scrollLeft = 0;
    const x = e.target.closest(".panel").offsetLeft;
    scrollTo(0, resume.offsetTop - bar.offsetHeight + Math.min(x, overflow()));
  });

  /* ---------- home, pause, wave, clock ---------- */
  $("#home").addEventListener("click", e => {
    e.preventDefault();
    history.scrollRestoration = "manual"; // reload from the top
    history.replaceState(null, "", location.pathname);
    scrollTo(0, 0);
    location.reload();
  });
  const button = $("#pause");
  const setPaused = v => { paused = v; button.classList.toggle("is-paused", v); button.title = v ? "Play animation" : "Pause animation"; button.setAttribute("aria-label", button.title); };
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
  // Madrid time with seconds. The offset follows summer time by itself: GMT+1 in winter, GMT+2 in summer.
  const madrid = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Europe/Madrid", timeZoneName: "shortOffset" });
  const tell = () => { $("#clock").textContent = madrid.format(new Date()); setTimeout(tell, 1000 - (Date.now() % 1000)); };
  tell();

  /* ---------- one loop for everything ---------- */
  let last = performance.now(), clock = 0;
  const frame = now => {
    requestAnimationFrame(frame);
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    lenis?.raf(now);
    if (intro < 1) { intro = Math.min(1, intro + dt / OPENING); heroSize(); }
    onScroll();
    if (root.classList.contains("is-opening") && (intro * OPENING >= NAME_AT || heroP > 0.02)) root.classList.remove("is-opening"); // the name comes in, or at once if you scroll
    glitch(now);
    if (!paused && fields.thesis.seen && (market.t += dt) > RUN) Object.assign(market, { price: newMarket(), t: 0 });
    if (!paused && fields.viewing.seen) animateEye(dt, (fields.viewing.time / 0.6) % CYCLE);
    if (!paused) clock = (clock + dt * 0.6) % 256;
    for (const f of joined) f.time = clock;
    for (const f of [fields.about, fields.projects]) if (f.seen) { const y = f.canvas.getBoundingClientRect().top; f.span = [-y, innerHeight - y]; } // tall canvases paint only what shows
    for (const f of all) f.seen ? f.draw(dt, paused) : (f.waves.length = 0);
  };

  setPaused(paused);
  const begin = () => {
    splitAll(); measure();
    addEventListener("resize", measure);
    new ResizeObserver(() => { lastY = -1; }).observe(document.body);
    if (location.hash.length > 1) $(location.hash)?.scrollIntoView();
    last = performance.now();
    requestAnimationFrame(frame);
  };
  Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1500))]).then(begin);
})();
