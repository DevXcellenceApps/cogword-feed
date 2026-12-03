// The new effects (the app's 1.3): board 33's words lighting and breaking, and board 36's grand
// unlock, on the web lock's board. Plain JavaScript and CSS (play.css), no build step. The sounds are
// the app's own files, played through WebAudio once the player's first tap has started it.

/** Everything is placed in the plate's padding box (board 13's coordinates). */
const ROW_BOX = (r) => ({ x: 8, y: 8 + r * 94, w: 318, h: 92 });
const COL_BOX = (c) => ({ x: 8 + c * 64, y: 8, w: 62, h: 468 });
const ROW_LAMP = (r) => ({ x: 338, y: 12 + r * 94 + 42 });
const COL_LAMP = (c) => ({ x: 12 + c * 64 + 27, y: 490 });
/** Board 33's 14 sparks (every third a gold chip). */
const SPARKS = [[70, 0, 1], [58, -38], [30, -64], [-6, -72, 1], [-40, -58], [-66, -24], [-66, 22, 1], [-40, 56], [-4, 72],
  [32, 62, 1], [60, 36], [84, -18], [46, -84, 1], [-84, -6]];

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// MARK: Sound

export const audio = {
  on: true,
  ctx: null,
  buffers: {},
  playing: {},
  /** Browsers start audio only from a gesture: the first tap anywhere does it. */
  arm() {
    const start = () => {
      try {
        this.ctx ||= new (window.AudioContext || window.webkitAudioContext)();
        if (this.ctx.state === 'suspended') this.ctx.resume();
      } catch { /* no audio: fine */ }
    };
    window.addEventListener('pointerdown', start, { once: true, capture: true });
    window.addEventListener('keydown', start, { once: true, capture: true });
  },
  async load(name) {
    if (!this.ctx) return null;
    if (!this.buffers[name]) {
      this.buffers[name] = fetch(`sounds/${name}.m4a`).then((r) => r.arrayBuffer())
        .then((b) => new Promise((ok, fail) => this.ctx.decodeAudioData(b, ok, fail))).catch(() => null);
    }
    return this.buffers[name];
  },
  /** Warms the buffers the next moments need. */
  preload(names) { names.forEach((n) => this.load(n)); },
  async play(name, { volume = 1, rate = 1 } = {}) {
    if (!this.on || !this.ctx) return;
    const buffer = await this.load(name);
    if (!buffer) return;
    const src = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    gain.gain.value = volume;
    src.connect(gain).connect(this.ctx.destination);
    src.start();
    this.playing[name] = src;
  },
  stop(name) { try { this.playing[name]?.stop(); } catch { /* already over */ } },
};

// MARK: Haptics (where the browser has them)

const buzz = (pattern) => { try { navigator.vibrate?.(pattern); } catch { /* none */ } };

// MARK: A word lights up, or breaks (board 33)

let fxCount = 0;

function place(node, box) {
  node.style.left = `${box.x}px`;
  node.style.top = `${box.y}px`;
  if (box.w) { node.style.width = `${box.w}px`; node.style.height = `${box.h}px`; }
  return node;
}

function div(cls) {
  const d = document.createElement('div');
  d.className = cls;
  return d;
}

/** The rays and sparks a lit lamp throws (board 33's `.rays` and `.burst`), at `at` in the plate. */
function burst(plate, at, delay = '.42s') {
  const holder = place(div('fx-burst'), at);
  const rays = div('rays33');
  rays.style.animationDelay = delay;
  const sparks = div('burst');
  for (const [dx, dy, chip] of SPARKS) {
    const i = document.createElement('i');
    if (chip) i.className = 'c';
    i.style.setProperty('--dx', `${dx}px`);
    i.style.setProperty('--dy', `${dy}px`);
    i.style.animationDelay = delay;
    sparks.append(i);
  }
  holder.append(rays, sparks);
  plate.append(holder);
  return holder;
}

/**
 * A turn's words: each lit line glows twice and its letters pop in turn, its lamp bursts with
 * rays and sparks; a broken line flashes ember and its lamp fades. `lamps`: lamps lit now (1–10).
 */
export function words({ plate, wheels, n, lit, broken, lamps }) {
  if (!lit.length && !broken.length) return;
  const cls = ++fxCount % 2 ? 'A' : 'B';
  const made = [];
  const quiet = reduceMotion();
  for (const line of lit) {
    const [kind, k] = line;
    made.push(plate.appendChild(place(div(quiet ? 'fx-wash' : `fx fx${cls}`), kind === 'r' ? ROW_BOX(k) : COL_BOX(k))));
    if (quiet) continue;
    for (let j = 0; j < n; j++) {
      const w = wheels[kind === 'r' ? k * n + j : j * n + k].el;
      w.classList.remove('popA', 'popB');
      void w.offsetWidth;
      w.style.animationDelay = `${j * 0.085}s`;
      w.classList.add(`pop${cls}`);
      setTimeout(() => w.classList.remove(`pop${cls}`), 1200);
    }
    const lamp = kind === 'r' ? plate.querySelector(`.lamp[data-row="${k}"]`) : plate.querySelector(`.lamp[data-col="${k}"]`);
    lamp?.classList.add('lamp-burst');
    setTimeout(() => lamp?.classList.remove('lamp-burst'), 2700);
    made.push(burst(plate, kind === 'r' ? ROW_LAMP(k) : COL_LAMP(k)));
  }
  for (const [kind, k] of broken) {
    made.push(plate.appendChild(place(div(`brk brk${cls}`), kind === 'r' ? ROW_BOX(k) : COL_BOX(k))));
    const lamp = kind === 'r' ? plate.querySelector(`.lamp[data-row="${k}"]`) : plate.querySelector(`.lamp[data-col="${k}"]`);
    lamp?.classList.add('lamp-out');
    setTimeout(() => lamp?.classList.remove('lamp-out'), 1300);
  }
  setTimeout(() => made.forEach((m) => m.remove()), 2900);
  if (lit.length) {
    audio.play(`wordLit${Math.min(10, Math.max(1, lamps))}`);
    buzz([30, 850, 12]);
  } else {
    audio.play('wordBroke');
    buzz(10);
  }
}

// MARK: The grand unlock (board 36)

/** Board 36's gears, embers and coins (its own numbers: places about the burst at 195, 287). */
const GEARS = [[17, 166, -8, -474, 2.51], [12, 238, 76, -422, 2.53], [10, 185, 99, -314, 2.55], [17, 99, 121, -313, 2.50],
  [11, 57, 172, -492, 2.52], [16, 8, 169, -390, 2.51], [17, -43, 207, 472, 2.53], [15, -78, 199, 327, 2.56], [16, -123, 126, 375, 2.56],
  [11, -207, 152, 284, 2.56], [10, -188, 77, -485, 2.55], [18, -183, -20, 496, 2.56], [13, -158, -24, -231, 2.56], [18, -185, -105, 345, 2.56],
  [21, -105, -155, 286, 2.55], [13, -72, -158, -403, 2.53], [15, -4, -158, 270, 2.57], [14, 45, -174, 394, 2.58], [12, 53, -160, -206, 2.54],
  [10, 120, -132, 473, 2.53], [18, 217, -133, -433, 2.57], [19, 241, -49, 403, 2.53]];
const EMBERS = [[123, 93, 2.54], [83, 37, 2.56], [-36, 57, 2.52], [43, 61, 2.61], [188, 30, 2.67], [58, 78, 2.61], [-51, 59, 2.73],
  [129, -5, 2.64], [64, 38, 2.61], [-17, 183, 2.56], [200, 29, 2.65], [85, 112, 2.53], [-203, -36, 2.74], [-32, -93, 2.61], [87, 152, 2.65],
  [19, -107, 2.58], [78, -192, 2.73], [63, -171, 2.70], [20, 136, 2.61], [63, 11, 2.59], [-9, 163, 2.76], [-189, 65, 2.77], [110, -31, 2.58],
  [12, 88, 2.57], [-138, -137, 2.73], [-156, 20, 2.72]];
const COINS = [[51, 18, -96, 3.69, 1.40], [252, 17, -212, 3.76, 1.65], [210, 13, -138, 3.20, 1.89], [95, 19, -151, 3.89, 1.32],
  [321, 17, -141, 3.67, 2.08], [288, 13, 239, 3.31, 1.32], [79, 15, -272, 3.16, 2.00], [136, 17, -35, 2.88, 1.70], [286, 17, 169, 3.14, 1.40],
  [347, 18, 213, 3.36, 2.02], [74, 12, 150, 3.29, 1.72], [101, 14, -124, 3.39, 1.92], [80, 20, -237, 3.22, 1.88], [174, 19, -192, 3.49, 1.72],
  [294, 12, -200, 2.67, 1.45], [267, 13, 153, 3.19, 1.32], [174, 20, -96, 3.40, 1.70], [362, 19, 219, 2.96, 1.71], [134, 16, 272, 3.51, 2.00],
  [111, 13, 101, 3.69, 1.41], [234, 18, -226, 3.01, 1.84], [116, 14, 74, 3.47, 1.93], [81, 19, -76, 2.93, 1.41], [56, 15, -135, 3.12, 1.69],
  [369, 17, 131, 3.16, 1.71], [108, 17, -281, 3.06, 1.37], [181, 12, 93, 3.32, 1.65], [177, 13, -185, 3.27, 1.54], [125, 16, -22, 3.86, 1.38],
  [28, 14, 132, 3.78, 1.45], [354, 14, 249, 3.66, 1.51], [271, 13, -15, 3.34, 1.86], [37, 13, -25, 3.64, 1.45], [16, 13, -73, 3.42, 1.94],
  [42, 12, 47, 2.94, 1.40], [291, 14, -256, 3.14, 2.03], [277, 14, -32, 3.52, 2.05], [33, 16, 243, 2.84, 2.05]];

const PADLOCK = `<svg width="170" height="190" viewBox="0 0 170 190" style="overflow:visible" aria-hidden="true">
<defs><linearGradient id="gbody" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE8B0"/><stop offset=".45" stop-color="#D9A857"/><stop offset="1" stop-color="#8C5F2A"/></linearGradient>
<radialGradient id="gdial" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#3A2918"/><stop offset="1" stop-color="#120C08"/></radialGradient></defs>
<g class="shackle"><path d="M45 92 V60 a40 40 0 0 1 80 0 V92" fill="none" stroke="#C9954C" stroke-width="16" stroke-linecap="round"/><path d="M45 92 V60 a40 40 0 0 1 80 0 V92" fill="none" stroke="#FFE3A8" stroke-width="4" stroke-linecap="round" opacity=".6"/></g>
<rect x="15" y="82" width="140" height="104" rx="22" fill="url(#gbody)" stroke="#6E4E27" stroke-width="3"/>
<circle cx="85" cy="134" r="36" fill="url(#gdial)" stroke="#6E4E27" stroke-width="3"/>
<g class="dialring" style="transform-origin:85px 134px">${Array.from({ length: 24 }, (_, k) => `<rect x="83.5" y="101" width="3" height="${k % 6 ? 4 : 8}" fill="#E0B064" transform="rotate(${k * 15} 85 134)"/>`).join('')}
<path d="M85 112 L91 126 H79 Z" fill="#FFD27A"/></g><circle cx="85" cy="134" r="7" fill="#FFD27A"/></svg>`;
const GEAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7.5" fill="none" stroke="#E0B064" stroke-width="3.5" stroke-dasharray="3 2.2"/><circle cx="12" cy="12" r="2.4" fill="#E0B064"/></svg>';
const COIN = '<svg width="104" height="104" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="44" fill="none" stroke="#7A5526" stroke-width="2" stroke-dasharray="2 3"/><circle cx="50" cy="50" r="36" fill="none" stroke="#7A5526" stroke-width="1.5"/><path d="M50 16 L56 44 L84 50 L56 56 L50 84 L44 56 L16 50 L44 44 Z" fill="#8C6A3A" stroke="#6E4E27" stroke-width="1.5" stroke-linejoin="round"/><path d="M50 16 L56 44 L50 50 Z M84 50 L56 56 L50 50 Z" fill="#FFE8B0" opacity=".7"/><circle cx="50" cy="50" r="4" fill="#FFF1C8"/></svg>';
const STAR = (on) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z" fill="${on ? '#FFD27A' : 'rgba(255,255,255,.06)'}" stroke="#F0CF8E" stroke-width="1.2" stroke-linejoin="round"/></svg>`;

/** The burst's centre in the vault: the board's middle (board 36 centres it on its own board). */
const CX = 180, CY = 256;

/**
 * Board 36 on the real board: the last word flips to gold, the lamp chase, the gold wave with the
 * bolts' shake, the padlock's dial and shackle, the flash, rings, god rays, gears, embers and coin
 * shower, the coin rising, UNLOCKED and the stars; then it settles on the gilded board and `done()`
 * shows the result (the "Get the app" ending, unchanged). About 5.5s. With Reduce Motion each part
 * fades in at its moment and nothing flies.
 */
export function grandUnlock({ vault, plate, wheels, n, lastLines, stars, letters, done }) {
  const quiet = reduceMotion();
  const made = [];
  const add = (parent, node) => { parent.append(node); made.push(node); return node; };
  vault.classList.add('grand');
  if (quiet) vault.classList.add('rm');
  // The moves row and the controls fade as it starts, as in the app.
  const app = document.getElementById('app');
  app?.classList.add('celebrating');

  // The tiles' gold faces: the last word at once, the rest in a diagonal from 1.30s.
  const lastRows = new Set(lastLines.filter((l) => l[0] === 'r').map((l) => l[1]));
  const lastCols = new Set(lastLines.filter((l) => l[0] === 'c').map((l) => l[1]));
  for (let i = 0; i < n * n; i++) {
    const r = Math.floor(i / n), c = i % n;
    const delay = lastRows.has(r) ? c * 0.06 : lastCols.has(c) ? r * 0.06 : 1.30 + (r + c) * 0.05;
    const face = div('goldface wave');
    face.textContent = letters[i];
    face.style.animationDelay = `${delay}s`;
    wheels[i].el.append(face);
  }
  // The lamp chase: rows, then columns, 90ms apart from 0.40s.
  const lamps = [...plate.querySelectorAll('.lamp[data-row]'), ...plate.querySelectorAll('.lamp[data-col]')];
  lamps.forEach((lamp, k) => { lamp.classList.add('on', 'chase'); lamp.style.animationDelay = `${0.40 + k * 0.09}s`; });

  const at = (node, x, y) => { node.style.left = `${x}px`; node.style.top = `${y}px`; return node; };
  add(vault, at(div('godrays'), CX - 320, CY - 320));
  add(vault, at(div('padlock'), CX - 85, CY - 25 - 95)).innerHTML = PADLOCK;
  for (const d of [2.50, 2.66]) { const ring = add(vault, at(div('ring36'), CX, CY)); ring.style.animationDelay = `${d}s`; if (d > 2.6) ring.style.borderColor = '#FFD27A'; }
  if (!quiet) {
    for (const [size, dx, dy, rot, d] of GEARS) {
      const g = add(vault, at(div('gearfly'), CX - size / 2, CY - size / 2));
      g.style.width = g.style.height = `${size}px`;
      g.style.setProperty('--dx', `${dx}px`); g.style.setProperty('--dy', `${dy}px`); g.style.setProperty('--rot', `${rot}deg`);
      g.style.animationDelay = `${d}s`;
      g.innerHTML = GEAR;
    }
    for (const [dx, dy, d] of EMBERS) {
      const e = add(vault, at(div('ember'), CX - 3, CY - 3));
      e.style.setProperty('--dx', `${dx}px`); e.style.setProperty('--dy', `${dy}px`); e.style.animationDelay = `${d}s`;
    }
  }
  add(vault, at(div('coin36'), CX - 64, CY - 64)).innerHTML = COIN;
  const title = add(vault, at(div('title36'), 0, CY + 157 - 24));
  title.textContent = 'UNLOCKED';
  const row = add(vault, at(div('stars36'), 0, CY + 209 - 20));
  row.innerHTML = [0, 1, 2].map((k) => `<span style="animation-delay:${4.15 + k * 0.25}s" class="${k < stars ? 'on' : ''}">${STAR(k < stars)}</span>`).join('');

  // The flash and the coins fall over the whole page.
  const screen = add(document.body, div('grand-screen'));
  add(screen, div('flash36'));
  if (!quiet) {
    for (const [x, size, rot, d, dur] of COINS) {
      const coin = add(screen, div('coin-fall'));
      coin.style.left = `${(x / 390) * 100}%`;
      coin.style.width = coin.style.height = `${size}px`;
      coin.style.setProperty('--r', `${rot}deg`);
      coin.style.animationDelay = `${d}s`;
      coin.style.animationDuration = `${dur}s`;
    }
  }

  // Sound and haptics on board 36's cues (the star bells decoded now, so they ring on time).
  audio.preload(['grandStar1', 'grandStar2', 'grandStar3']);
  audio.play('grandUnlock');
  buzz([30]);
  const cues = [];
  lamps.forEach((_, k) => cues.push(setTimeout(() => buzz(8), (0.40 + k * 0.09) * 1000)));
  cues.push(setTimeout(() => buzz([40, 160, 40]), 1380));
  cues.push(setTimeout(() => buzz([60, 20, 600]), 2480));
  for (let k = 0; k < 3; k++) {
    cues.push(setTimeout(() => { buzz(15); if (k < stars) audio.play(`grandStar${k + 1}`); }, (4.15 + k * 0.25) * 1000));
  }

  let finished = false;
  const finish = (skipped) => {
    if (finished) return;
    finished = true;
    cues.forEach(clearTimeout);
    if (skipped) audio.stop('grandUnlock');
    vault.classList.add('settling');
    setTimeout(() => {
      made.forEach((m) => m.remove());
      lamps.forEach((lamp) => { lamp.classList.remove('chase'); lamp.style.animationDelay = ''; });
      vault.classList.remove('grand', 'rm', 'settling');
      vault.classList.add('gilded');
      app?.classList.remove('celebrating');
      window.removeEventListener('pointerdown', skip, true);
      done();
    }, skipped ? 150 : 500);
  };
  // After the first second, a tap skips to the end.
  const started = performance.now();
  const skip = () => { if (performance.now() - started > 1000) finish(true); };
  window.addEventListener('pointerdown', skip, true);
  cues.push(setTimeout(() => finish(false), 5200));
}

/** A return visit: the board at rest, gilded, its lamps lit. */
export function gild({ vault, wheels, n, letters }) {
  for (let i = 0; i < n * n; i++) {
    if (wheels[i].el.querySelector('.goldface')) continue;
    const face = div('goldface');
    face.textContent = letters[i];
    wheels[i].el.append(face);
  }
  vault.classList.add('gilded');
}
