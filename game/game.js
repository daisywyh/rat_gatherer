/* ============================================================================
   RAT GATHERER
   A cozy backyard serving game. You are the hand-drawn rat who lives here;
   the photo rats are your visitors. Bring each one the cheese it wants before
   its patience runs out, collect the trash they leave, fill the scrapbook.

   Everything on screen is either a Canvas 2D primitive or one of the photo
   cutouts in window.ASSETS (which trace back to the strict source folders).
   ========================================================================= */
'use strict';

/* ------------------------------------------------------------------ world */
const W = 960, H = 600;

// Walkable grass. Sprites are anchored at the feet, so these bound feet-y.
const YARD = { x0: 46, x1: 914, y0: 288, y1: 566 };
const HORIZON = 236;          // where fence meets grass
const GATE_X = 480;           // rats enter and leave through the gate

const PAL = {
  paper:  '#FAF5EF',
  ink:    '#3A322C',
  inkSoft:'#6B5F54',
  rose:   '#C67F92',
  sage:   '#7E9B77',
  cheese: '#E4B45C',
  lilac:  '#9787B4',
  fence:  '#C9A87F',
  fenceD: '#A98A63',
  grass:  '#9FBE7C',
  grassD: '#7FA466',
};

/* ---------------------------------------------------------------- tuning */
const TUNE = {
  speed:      300,   // px/s top speed — yard is ~2.9s wide at day 1
  accel:      17,    // approach rate while inputting
  decel:      13,    // approach rate while idle
  dashSpeed:  660,
  dashTime:   0.15,
  dashCd:     1.15,
  serveRange: 64,
  pickRange:  54,
  magnet:     48,    // trash auto-collect radius
  strikes:    3,     // unhappy departures before the day ends early
};

// Front-loaded so the whole arc lands inside the ten minutes someone will
// actually play: teach by day 3, first real hustle by day 5, peak around 8.
// [visitors, maxAtOnce, patience, cheeseKinds, dayLength, goldTarget]
const DAYS = [
  [ 4, 2, 26, 1, 45,  4],
  [ 6, 3, 24, 2, 52,  5],
  [10, 3, 22, 2, 58,  8],
  [15, 4, 21, 3, 63, 12],
  [17, 4, 21, 3, 70, 14],
  [20, 5, 19, 4, 72, 16],
  [23, 5, 18, 4, 76, 18],
  [27, 6, 17, 5, 80, 22],
  [27, 6, 16, 5, 82, 22],
  [28, 6, 16, 6, 85, 23],
  [31, 7, 15, 6, 88, 26],
  [33, 7, 14, 6, 90, 27],
];
function dayPlan(d) {
  const r = DAYS[Math.min(d, DAYS.length) - 1];
  const over = Math.max(0, d - DAYS.length);       // endless tail
  const visitors = r[0] + over * 2;
  // Arrivals finish inside the first ~70% of the day, so serving briskly
  // genuinely ends the day early. Fall behind and the backlog pushes the tail
  // out to sunset instead — which is where the time pressure comes from.
  const gap = Math.max(0.8, (r[4] * 0.7 - 5) / visitors);
  return {
    visitors,
    gapMin:      gap * 0.62,
    gapMax:      gap * 1.44,
    maxAtOnce:   Math.min(SIT_SPOTS.length, r[1]),
    patience:    Math.max(12, r[2] - over * 0.4),
    cheeseKinds: Math.min(6, r[3]),
    dayLen:      r[4],
    gold:        r[5] + over * 2,
    silver:      Math.ceil((r[5] + over * 2) * 0.72),
  };
}

/* --------------------------------------------------------------- content */
// col is the identity colour: it tints the pantry table and the want-bubble
// ring, so matching an order is a colour match rather than a photo squint.
const CHEESES = [
  { id: 'cheddar',       name: 'Cheddar',    value: 10, col: '#E08A32' },
  { id: 'swiss',         name: 'Swiss',      value: 12, col: '#E8C64A' },
  { id: 'gouda',         name: 'Gouda',      value: 14, col: '#C04A36' },
  { id: 'brie',          name: 'Brie',       value: 16, col: '#8E6FA8' },
  { id: 'mozarella',     name: 'Mozzarella', value: 16, col: '#4E9E9A' },
  { id: 'parm',          name: 'Parmesan',   value: 19, col: '#9A6B3A' },
  { id: 'blue_cheese',   name: 'Blue',       value: 21, col: '#4F73B8' },
  { id: 'cheese_slices', name: 'Slices',     value: 24, col: '#D4638C' },
];
const cheeseOf = id => CHEESES.find(c => c.id === id);

const TRASH = [
  { id: 'crushed_coke_can',   name: 'Crushed Can',   value: 7 },
  { id: 'crushed_sprite_can', name: 'Green Can',     value: 8 },
  { id: 'empty_chip_bag',     name: 'Chip Bag',      value: 10 },
  { id: 'crumpled_paper',     name: 'Crumpled Note', value: 12 },
  { id: 'crumpled_newspaper', name: 'Old Newspaper', value: 15 },
];

// 23 visitors, keyed by the first 8 chars of their source filename.
const RATS = [
  { k: '042B7E6A', n: 'Poppy',      r: 0, c: 'cheddar' },
  { k: '5EE2B75D', n: 'Pip',        r: 0, c: 'cheddar' },
  { k: '47291378', n: 'Smudge',     r: 0, c: 'cheddar' },
  { k: '103EA68A', n: 'Biscuit',    r: 0, c: 'swiss' },
  { k: '78209BA1', n: 'Cocoa',      r: 0, c: 'swiss' },
  { k: 'FDE9CC36', n: 'Hazel',      r: 0, c: 'swiss' },
  { k: '2D7F2CCC', n: 'Marlow',     r: 0, c: 'gouda' },
  { k: 'BCA2B950', n: 'Custard',    r: 0, c: 'gouda' },
  { k: 'F904A7D6', n: 'Comet',      r: 0, c: 'gouda' },
  { k: '852183B0', n: 'Inky',       r: 1, c: 'brie' },
  { k: '14E0D28B', n: 'Dumpling',   r: 1, c: 'brie' },
  { k: 'ADED251E', n: 'Mist',       r: 1, c: 'brie' },
  { k: 'E2CAC21F', n: 'Toffee',     r: 1, c: 'mozarella' },
  { k: '33AFBD7E', n: 'Twig',       r: 1, c: 'mozarella' },
  { k: '45A47BA8', n: 'Nutmeg',     r: 1, c: 'mozarella' },
  { k: 'FFDD262F', n: 'Pebble',     r: 1, c: 'parm' },
  { k: '67527181', n: 'Marshmallow',r: 1, c: 'parm' },
  { k: 'F89D45D6', n: 'Midnight',   r: 2, c: 'parm' },
  { k: '6EA8A84B', n: 'Bundle',     r: 2, c: 'blue_cheese' },
  { k: '15FF6C86', n: 'Pumpkin',    r: 2, c: 'blue_cheese' },
  { k: 'E74AB165', n: 'Tomato',     r: 3, c: 'cheese_slices' },
  { k: '89B7F356', n: 'Chef Gruyère', r: 3, c: 'cheese_slices' },
  { k: 'BD6F9C0A', n: 'The Graduates',     r: 3, c: 'cheese_slices' },
];
const RARITY = [
  { label: 'Common',    col: PAL.sage,   pay: 1.0 },
  { label: 'Uncommon',  col: PAL.cheese, pay: 1.35 },
  { label: 'Rare',      col: PAL.rose,   pay: 1.8 },
  { label: 'Legendary', col: PAL.lilac,  pay: 2.6 },
];

const UPGRADES = [
  { id: 'speed',  name: 'Swift Paws',     desc: 'Move faster',              max: 3, cost: l => 60 + l * 55 },
  { id: 'basket', name: 'Bigger Basket',  desc: 'Carry one more cheese',    max: 2, cost: l => 110 + l * 120 },
  { id: 'cushion',name: 'Comfy Cushions', desc: 'Visitors wait longer',     max: 3, cost: l => 80 + l * 70 },
  { id: 'dash',   name: 'Quick Feet',     desc: 'Dash recharges sooner',    max: 2, cost: l => 90 + l * 80 },
  { id: 'magnet', name: 'Crumb Magnet',   desc: 'Pick up litter further',   max: 2, cost: l => 55 + l * 50 },
];

/* ----------------------------------------------------------------- utils */
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp  = (a, b, t) => a + (b - a) * t;
const dist  = (a, b, c, d) => Math.hypot(a - c, b - d);
const easeOut = t => 1 - Math.pow(1 - t, 3);

function mulberry(seed) {
  return function () {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function pick(arr, rnd) { return arr[Math.floor(rnd() * arr.length)]; }

function mixHex(a, b, t) {
  const pa = [parseInt(a.slice(1, 3), 16), parseInt(a.slice(3, 5), 16), parseInt(a.slice(5, 7), 16)];
  const pb = [parseInt(b.slice(1, 3), 16), parseInt(b.slice(3, 5), 16), parseInt(b.slice(5, 7), 16)];
  return `rgb(${pa.map((v, i) => Math.round(lerp(v, pb[i], t))).join(',')})`;
}

// Deterministic per-shape jitter, so strokes look drawn but never shimmer.
const _wobbleCache = new Map();
function wobblePoints(x, y, w, h, seed, step = 10, amp = 1.4) {
  const key = seed + '|' + Math.round(w) + '|' + Math.round(h) + '|' + Math.round(step * 8);
  const hit = _wobbleCache.get(key);
  if (hit) return hit;
  const rnd = mulberry(seed), pts = [];
  const edge = (x0, y0, x1, y1) => {
    const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / step));
    for (let i = 0; i < n; i++) {
      const t = i / n;
      pts.push([x0 + (x1 - x0) * t + (rnd() - 0.5) * amp * 2,
                y0 + (y1 - y0) * t + (rnd() - 0.5) * amp * 2]);
    }
  };
  edge(x, y, x + w, y); edge(x + w, y, x + w, y + h);
  edge(x + w, y + h, x, y + h); edge(x, y + h, x, y);
  _wobbleCache.set(key, pts);
  return pts;
}
function tracePts(g, pts) {
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.closePath();
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/* ----------------------------------------------------------------- audio */
const Sound = {
  ctx: null, muted: false,
  boot() {
    try {
      if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    } catch (e) { this.ctx = null; }
  },
  tone(freq, dur, type = 'sine', vol = 0.1, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(this.ctx.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  },
  noise(dur, vol = 0.06) {
    if (!this.ctx || this.muted) return;
    const n = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = buf; g.gain.value = vol;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900;
    s.connect(f); f.connect(g); g.connect(this.ctx.destination); s.start();
  },
  pickup()  { this.tone(660, 0.10, 'triangle', 0.07); },
  serve()   { this.tone(523, 0.14, 'sine', 0.09); this.tone(784, 0.20, 'sine', 0.07, 0.09); },
  crumb()   { this.tone(880, 0.07, 'square', 0.035); },
  dash()    { this.noise(0.14, 0.05); },
  sad()     { this.tone(300, 0.26, 'sine', 0.06); this.tone(226, 0.34, 'sine', 0.05, 0.14); },
  newRat()  { [659, 784, 988, 1319].forEach((f, i) => this.tone(f, 0.24, 'sine', 0.07, i * 0.07)); },
  dayEnd()  { [523, 659, 784].forEach((f, i) => this.tone(f, 0.32, 'sine', 0.08, i * 0.11)); },
  buy()     { this.tone(440, 0.10, 'triangle', 0.07); this.tone(660, 0.14, 'triangle', 0.06, 0.07); },
};

/* ----------------------------------------------------------------- input */
const Keys = Object.create(null);
const Input = {
  mx: 0, my: 0, clicked: false, dashBuffer: 0,
  down(c) { return !!Keys[c]; },
};
const MOVE_CODES = ['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowDown','ArrowRight',
                    'Space','ShiftLeft','ShiftRight'];

addEventListener('keydown', e => {
  if (MOVE_CODES.includes(e.code)) e.preventDefault();
  // Movement cares about held state; discrete actions only care that this is
  // not an auto-repeat — so a lost keyup can never disable them permanently.
  const fresh = !e.repeat && (!MOVE_CODES.includes(e.code) || !Keys[e.code]);
  Keys[e.code] = true;                   // always, so a key held across a
  Sound.boot();                          // tab switch is still held on return
  if (!fresh) return;                    // repeats drive nothing discrete
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'Space') {
    Input.dashBuffer = 0.14;
  }
  Game.onKey(e.code);
});
addEventListener('keyup', e => { Keys[e.code] = false; });
addEventListener('blur', () => { for (const k in Keys) Keys[k] = false; Input.dashBuffer = 0; });

/* ---------------------------------------------------------------- assets */
const IMG = { rats: {}, cheese: {}, trash: {}, player: null };
let assetsReady = false;

function loadAssets() {
  const A = window.ASSETS;
  const jobs = [];
  const one = (uri, put) => new Promise(res => {
    const im = new Image();
    im.onload = () => { put(im); res(); };
    im.onerror = () => res();
    im.src = uri;
  });
  jobs.push(one(A.player, im => IMG.player = im));
  for (const k in A.rats)   jobs.push(one(A.rats[k],   im => IMG.rats[k] = im));
  for (const k in A.cheese) jobs.push(one(A.cheese[k], im => IMG.cheese[k] = im));
  for (const k in A.trash)  jobs.push(one(A.trash[k],  im => IMG.trash[k] = im));
  return Promise.all(jobs).then(() => { assetsReady = true; });
}

/* Draw an image with its feet on (x,y), scaled to a target height. */
function drawSprite(g, im, x, y, targetH, flip, alpha) {
  if (!im) return;
  const s = targetH / im.height;
  const w = im.width * s;
  g.save();
  if (alpha != null) g.globalAlpha = alpha;
  g.translate(x, y);
  if (flip) g.scale(-1, 1);
  g.drawImage(im, -w / 2, -targetH, w, targetH);
  g.restore();
}

function shadow(g, x, y, w, a = 0.20) {
  g.save();
  g.fillStyle = `rgba(58,50,44,${a})`;
  g.beginPath();
  g.ellipse(x, y, w, w * 0.32, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

/* ================================================================= scenery
   The backyard is drawn entirely from primitives. Only the rats, cheese and
   trash are photographs.
   ====================================================================== */

// Sky keyframes across one day: morning -> noon -> late -> dusk.
const SKY = [
  { t: 0.00, top: '#F2D6B6', bot: '#F8EEDC' },
  { t: 0.42, top: '#D9E4E0', bot: '#F7F0E2' },
  { t: 0.74, top: '#EFC094', bot: '#F3E0C6' },
  { t: 1.00, top: '#A292BC', bot: '#D8BBB0' },
];
function skyAt(t) {
  let a = SKY[0], b = SKY[SKY.length - 1];
  for (let i = 0; i < SKY.length - 1; i++) {
    if (t >= SKY[i].t && t <= SKY[i + 1].t) { a = SKY[i]; b = SKY[i + 1]; break; }
  }
  const k = a.t === b.t ? 0 : (t - a.t) / (b.t - a.t);
  return { top: mixHex(a.top, b.top, k), bot: mixHex(a.bot, b.bot, k) };
}

let grainCanvas = null;
function makeGrain() {
  const c = document.createElement('canvas');
  c.width = c.height = 160;
  const g = c.getContext('2d');
  const d = g.createImageData(160, 160);
  const rnd = mulberry(99);
  for (let i = 0; i < d.data.length; i += 4) {
    const v = 150 + rnd() * 105;
    d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
    d.data[i + 3] = 20;
  }
  g.putImageData(d, 0, 0);
  grainCanvas = c;
}

// Deterministic scatter so the yard is identical every frame and every run.
const TUFTS = (() => {
  const rnd = mulberry(7), out = [];
  for (let i = 0; i < 220; i++) {
    const y = HORIZON + 8 + rnd() * (H - HORIZON - 8);
    out.push({ x: rnd() * W, y, s: 0.5 + (y - HORIZON) / (H - HORIZON) });
  }
  return out;
})();
const FLOWERS = (() => {
  const rnd = mulberry(21), out = [];
  for (let i = 0; i < 26; i++) {
    out.push({ x: 20 + rnd() * (W - 40), y: HORIZON + 20 + rnd() * (H - HORIZON - 40),
               c: rnd() < 0.5 ? PAL.rose : '#F0E6D2' });
  }
  return out;
})();

function drawYard(g, dayT, lightGlow) {
  const sky = skyAt(dayT);

  // --- sky
  const sg = g.createLinearGradient(0, 0, 0, HORIZON + 40);
  sg.addColorStop(0, sky.top); sg.addColorStop(1, sky.bot);
  g.fillStyle = sg; g.fillRect(0, 0, W, HORIZON + 40);

  // --- sun tracks the day; it IS the clock
  const sx = lerp(70, 890, dayT);
  const sy = 178 - Math.sin(dayT * Math.PI) * 118;
  g.save();
  g.globalAlpha = 0.55;
  g.fillStyle = mixHex('#FBE3B0', '#E8927A', dayT);
  g.beginPath(); g.arc(sx, sy, 46, 0, Math.PI * 2); g.fill();
  g.restore();
  g.fillStyle = mixHex('#FCEFC9', '#F0B48C', dayT);
  g.beginPath(); g.arc(sx, sy, 24, 0, Math.PI * 2); g.fill();

  // --- soft distant treeline behind the fence
  g.fillStyle = mixHex('#B6C7A4', '#7E7C97', dayT * 0.8);
  for (let i = -1; i < 12; i++) {
    const cx = i * 92 + 34, r = 46 + (i % 3) * 14;
    g.beginPath(); g.arc(cx, HORIZON - 26, r, Math.PI, 0); g.fill();
  }

  // --- fence
  const fc = mixHex(PAL.fence, '#8E7C93', dayT * 0.55);
  const fd = mixHex(PAL.fenceD, '#6F6079', dayT * 0.55);
  const fenceTop = HORIZON - 74, fenceBot = HORIZON + 6;
  for (let x = 6; x < W; x += 27) {
    if (Math.abs(x + 9 - GATE_X) < 46) continue;          // gate gap
    g.fillStyle = fc;
    g.fillRect(x, fenceTop, 19, fenceBot - fenceTop);
    g.fillStyle = fd;
    g.fillRect(x + 15, fenceTop, 4, fenceBot - fenceTop);
    g.beginPath();                                         // picket cap
    g.moveTo(x, fenceTop); g.lineTo(x + 9.5, fenceTop - 10); g.lineTo(x + 19, fenceTop);
    g.fillStyle = fc; g.fill();
  }
  g.fillStyle = fd;
  g.fillRect(0, fenceTop + 26, W, 6);
  g.fillRect(0, fenceBot - 16, W, 6);
  // gate posts
  g.fillStyle = fd;
  g.fillRect(GATE_X - 52, fenceTop - 10, 8, fenceBot - fenceTop + 10);
  g.fillRect(GATE_X + 44, fenceTop - 10, 8, fenceBot - fenceTop + 10);

  // --- string lights
  g.strokeStyle = 'rgba(58,50,44,0.45)'; g.lineWidth = 2;
  g.beginPath();
  for (let x = 0; x <= W; x += 10) {
    const y = 44 + Math.sin(x / W * Math.PI) * 26;
    x === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
  }
  g.stroke();
  for (let i = 0; i < 13; i++) {
    const x = 30 + i * 76;
    const y = 44 + Math.sin(x / W * Math.PI) * 26 + 12;
    const glow = lightGlow * (0.75 + 0.25 * Math.sin(Time.now * 1.6 + i));
    if (glow > 0.04) {
      g.save(); g.globalAlpha = glow * 0.5;
      g.fillStyle = PAL.cheese;
      g.beginPath(); g.arc(x, y, 16, 0, Math.PI * 2); g.fill();
      g.restore();
    }
    g.fillStyle = mixHex('#E7DCC6', '#FFD98A', glow);
    g.beginPath(); g.ellipse(x, y, 5, 7, 0, 0, Math.PI * 2); g.fill();
  }

  // --- grass
  const gg = g.createLinearGradient(0, HORIZON, 0, H);
  gg.addColorStop(0, mixHex(PAL.grassD, '#5F6B72', dayT * 0.5));
  gg.addColorStop(1, mixHex(PAL.grass,  '#77808C', dayT * 0.45));
  g.fillStyle = gg; g.fillRect(0, HORIZON, W, H - HORIZON);
  g.fillStyle = 'rgba(58,50,44,0.16)'; g.fillRect(0, HORIZON, W, 3);

  g.strokeStyle = `rgba(96,118,80,${0.30 - dayT * 0.12})`;
  g.lineWidth = 1.6;
  g.beginPath();
  for (const t of TUFTS) {
    g.moveTo(t.x, t.y);
    g.lineTo(t.x - 2 * t.s, t.y - 7 * t.s);
    g.moveTo(t.x, t.y);
    g.lineTo(t.x + 3 * t.s, t.y - 5 * t.s);
  }
  g.stroke();
  for (const f of FLOWERS) {
    g.fillStyle = f.c; g.globalAlpha = 0.55 - dayT * 0.2;
    g.beginPath(); g.arc(f.x, f.y, 2.6, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;

  // --- potted plants in the corners
  drawPlant(g, 32, HORIZON + 46, 1.05, dayT);
  drawPlant(g, W - 34, HORIZON + 40, 0.9, dayT);
  drawPlant(g, 88, H - 26, 1.25, dayT);
  drawPlant(g, W - 92, H - 26, 1.2, dayT);
}

function drawPlant(g, x, y, s, dayT) {
  g.save(); g.translate(x, y); g.scale(s, s);
  shadow(g, 0, 2, 26, 0.14);
  g.fillStyle = mixHex(PAL.fenceD, '#6B5E72', dayT * 0.5);
  g.beginPath();
  g.moveTo(-19, -24); g.lineTo(19, -24); g.lineTo(14, 0); g.lineTo(-14, 0);
  g.closePath(); g.fill();
  g.fillStyle = mixHex(PAL.sage, '#5E6B78', dayT * 0.5);
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI / 2 + (i - 3) * 0.38;
    const sway = Math.sin(Time.now * 0.8 + i) * 0.05;
    g.save(); g.rotate(a + sway); g.translate(0, -24);
    g.beginPath(); g.ellipse(0, -20, 9, 22, 0, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  g.restore();
}

let grainPattern = null;
function drawGrain(g) {
  if (!grainCanvas) makeGrain();
  if (!grainPattern) grainPattern = g.createPattern(grainCanvas, 'repeat');
  g.save(); g.globalAlpha = 0.34; g.fillStyle = grainPattern; g.fillRect(0, 0, W, H); g.restore();
}

function drawVignette(g) {
  const v = g.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(58,50,44,0.20)');
  g.fillStyle = v; g.fillRect(0, 0, W, H);
}

/* ================================================================ entities */
const Time = { now: 0 };

// Fixed spots. Stations hug the edges so you never brush one by accident;
// visitors settle in the middle, which is what creates the routing problem.
// Six pantries — the readability cap on cheese types — kept clear of the
// bottom corners, which the basket and scrapbook readouts occupy.
// Spaced wider than 2 x TUNE.pickRange so no two pantries are ever in range at
// once — otherwise walking the wall silently grabs cheese you did not ask for.
const STATION_SPOTS = [
  { x: 74,  y: 300 }, { x: 886, y: 300 },
  { x: 74,  y: 424 }, { x: 886, y: 424 },
  { x: 74,  y: 548 }, { x: 886, y: 548 },
];
const SIT_SPOTS = [
  { x: 200, y: 322 }, { x: 344, y: 322 }, { x: 488, y: 322 }, { x: 632, y: 322 }, { x: 776, y: 322 },
  { x: 272, y: 440 }, { x: 416, y: 440 }, { x: 560, y: 440 }, { x: 704, y: 440 },
  { x: 200, y: 552 }, { x: 344, y: 552 }, { x: 488, y: 552 }, { x: 632, y: 552 }, { x: 776, y: 552 },
];

// The card is a SCRAPBOOK device: it is how a rat you have met is mounted on
// the collection page. Out in the yard the guests are unframed photo cutouts,
// so the yard reads as a place rather than a pinboard. The player stays
// identifiable by the rose ring under their feet.
const CARD_W = 92, CARD_H = 100;
const RAT_H = 94;
const PLAYER_H = 98;

const _cardCache = new Map();
const CARD_IN_W = CARD_W - 14, CARD_IN_H = CARD_H - 14;
function ratInner(key) {
  let c = _cardCache.get(key);
  if (c !== undefined) return c;
  const im = IMG.rats[key];
  if (!im) return null;
  const SS = 2;                                   // supersample for retina
  c = document.createElement('canvas');
  c.width = CARD_IN_W * SS; c.height = CARD_IN_H * SS;
  const cg = c.getContext('2d');
  cg.imageSmoothingQuality = 'high';
  const k = Math.min(c.width / im.width, c.height / im.height);
  cg.drawImage(im, (c.width - im.width * k) / 2, (c.height - im.height * k) / 2,
               im.width * k, im.height * k);
  _cardCache.set(key, c);
  return c;
}

function drawRatCard(g, key, cx, yBottom, scale, tilt, seed, alpha) {
  const im = ratInner(key);
  const w = CARD_W * scale, h = CARD_H * scale;
  g.save();
  if (alpha != null) g.globalAlpha = alpha;
  g.translate(cx, yBottom - h / 2);
  g.rotate(tilt);

  const pts = wobblePoints(-w / 2, -h / 2, w, h, seed, 10 * scale, 1.4 * scale);
  g.save();
  g.shadowColor = 'rgba(58,50,44,0.30)'; g.shadowBlur = 10 * scale; g.shadowOffsetY = 3 * scale;
  g.fillStyle = '#FFFCF4'; tracePts(g, pts); g.fill();
  g.restore();

  if (im) {                                   // photo, contained, never cropped
    const iw = CARD_IN_W * scale, ih = CARD_IN_H * scale;
    g.drawImage(im, -iw / 2, -ih / 2 + 1.4 * scale, iw, ih);
  }

  g.strokeStyle = 'rgba(58,50,44,0.8)'; g.lineWidth = 2 * scale;
  g.lineJoin = 'round'; g.lineCap = 'round';
  tracePts(g, pts); g.stroke();

  // washi tape, so the card reads as pasted in rather than pasted on
  g.save();
  g.translate(-w / 2 + 6 * scale, -h / 2 + 2 * scale);
  g.rotate(-0.5);
  g.fillStyle = 'rgba(198,127,146,0.55)';
  g.fillRect(-9 * scale, -5 * scale, 26 * scale, 10 * scale);
  g.restore();
  g.restore();
}

class Player {
  constructor() {
    this.x = 480; this.y = 470;
    this.vx = 0; this.vy = 0;
    this.face = 1; this.carry = [];
    this.dashT = 0; this.dashCd = 0; this.step = 0;
  }
  get capacity() { return 1 + (Game.up.basket || 0); }
  get topSpeed()  { return TUNE.speed * (1 + 0.13 * (Game.up.speed || 0)); }

  update(dt) {
    let dx = 0, dy = 0;
    if (Input.down('KeyA') || Input.down('ArrowLeft'))  dx -= 1;
    if (Input.down('KeyD') || Input.down('ArrowRight')) dx += 1;
    if (Input.down('KeyW') || Input.down('ArrowUp'))    dy -= 1;
    if (Input.down('KeyS') || Input.down('ArrowDown'))  dy += 1;
    const mag = Math.hypot(dx, dy);
    if (mag > 0) { dx /= mag; dy /= mag; this.face = dx < -0.1 ? -1 : dx > 0.1 ? 1 : this.face; }

    // Dash: buffered so an early press still fires, and it commits to the
    // direction you were holding — no mid-dash steering, so it reads as a move.
    this.dashCd = Math.max(0, this.dashCd - dt);
    Input.dashBuffer = Math.max(0, Input.dashBuffer - dt);
    if (Input.dashBuffer > 0 && this.dashCd <= 0) {
      Input.dashBuffer = 0;
      this.dashT = TUNE.dashTime;
      this.dashCd = TUNE.dashCd * (1 - 0.22 * (Game.up.dash || 0));
      // standing still dashes the way you face, so the key never feels dead
      this.ddx = mag > 0 ? dx : this.face;
      this.ddy = mag > 0 ? dy : 0;
      Sound.dash();
      for (let i = 0; i < 8; i++) Game.puff(this.x, this.y, PAL.paper, 0.5);
    }

    if (this.dashT > 0) {
      this.dashT -= dt;
      const k = TUNE.dashSpeed * (0.55 + 0.45 * (this.dashT / TUNE.dashTime));
      this.vx = this.ddx * k; this.vy = this.ddy * k;
    } else {
      const rate = mag > 0 ? TUNE.accel : TUNE.decel;
      const k = 1 - Math.exp(-rate * dt);
      this.vx += (dx * this.topSpeed - this.vx) * k;
      this.vy += (dy * this.topSpeed - this.vy) * k;
    }

    this.x = clamp(this.x + this.vx * dt, YARD.x0, YARD.x1);
    this.y = clamp(this.y + this.vy * dt, YARD.y0, YARD.y1);
    this.step += Math.hypot(this.vx, this.vy) * dt;
  }

  draw(g) {
    const moving = Math.hypot(this.vx, this.vy) > 24;
    const bob = moving ? Math.abs(Math.sin(this.step * 0.055)) * 6 : Math.sin(Time.now * 2) * 1.6;
    const squash = this.dashT > 0 ? 1.12 : 1;
    shadow(g, this.x, this.y, 26 - bob * 0.6, 0.22);
    // You are the only unframed rat in the yard, and the only one standing in
    // a rose ring. Two independent cues, because losing yourself is fatal.
    g.save();
    g.strokeStyle = 'rgba(198,127,146,0.85)'; g.lineWidth = 3;
    g.beginPath();
    g.ellipse(this.x, this.y + 3, 27 + Math.sin(Time.now * 2.4) * 1.6, 10, 0, 0, Math.PI * 2);
    g.stroke();
    g.restore();
    g.save();
    g.translate(this.x, this.y - bob);
    g.scale(squash, 1 / squash);
    drawSprite(g, IMG.player, 0, 0, PLAYER_H, this.face > 0);
    g.restore();

    // carried cheese rides above the head
    this.carry.forEach((cid, i) => {
      const im = IMG.cheese[cid];
      if (!im) return;
      const yy = this.y - bob - PLAYER_H + 10 - i * 21;
      const k = 32 / im.height;
      g.save();
      g.shadowColor = 'rgba(58,50,44,0.35)'; g.shadowBlur = 6; g.shadowOffsetY = 2;
      g.drawImage(im, this.x - im.width * k / 2, yy - 32, im.width * k, 32);
      g.restore();
    });

    // dash readiness ring — feedback for the one timing-based input
    if (this.dashCd > 0) {
      const p = 1 - this.dashCd / (TUNE.dashCd * (1 - 0.22 * (Game.up.dash || 0)));
      g.strokeStyle = 'rgba(198,127,146,0.85)'; g.lineWidth = 3;
      g.beginPath(); g.arc(this.x, this.y + 6, 20, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2); g.stroke();
    }
  }
}

class Visitor {
  constructor(ratIdx, spot, want, patience) {
    this.idx = ratIdx; this.def = RATS[ratIdx];
    this.spot = spot; this.want = want;
    this.x = GATE_X + (Math.random() - 0.5) * 40; this.y = HORIZON + 12;
    this.state = 'enter'; this.t = 0;
    this.patience = patience; this.patienceMax = patience;
    this.bobSeed = Math.random() * 9;
    this.face = 1;
    this.seed = (ratIdx * 977 + Math.floor(spot.x)) | 0;
    this.tilt = ((this.seed % 7) - 3) * 0.012;
  }
  update(dt) {
    this.t += dt;
    if (this.state === 'enter') {
      const dx = this.spot.x - this.x, dy = this.spot.y - this.y;
      const d = Math.hypot(dx, dy);
      if (d < 4) {
        this.state = 'wait';
        if (Game.closing) this.patience = Math.min(this.patience, 5);
      }
      else {
        const sp = 132 * dt;
        this.x += dx / d * Math.min(sp, d); this.y += dy / d * Math.min(sp, d);
        this.face = dx > 0 ? 1 : -1;
      }
    } else if (this.state === 'wait') {
      this.patience -= dt;
      if (this.patience <= 0) {
        this.state = 'leave'; this.sad = true;
        Game.missedToday++;
        Game.shake = 5;
        Game.flash(Game.missedToday >= TUNE.strikes ? 'That was the third…'
                                                    : 'Left unhappy', PAL.rose);
        Sound.sad();
      }
    } else if (this.state === 'eat') {
      if (this.t > 1.05) this.state = 'leave';
    } else if (this.state === 'leave') {
      const tx = GATE_X, ty = HORIZON + 2;
      const dx = tx - this.x, dy = ty - this.y, d = Math.hypot(dx, dy);
      this.face = dx > 0 ? 1 : -1;
      if (d < 6) this.dead = true;
      else { const sp = 150 * dt; this.x += dx / d * sp; this.y += dy / d * sp; }
    }
  }
  serve() {
    this.state = 'eat'; this.t = 0;
    const rar = RARITY[this.def.r];
    const cheese = CHEESES.find(c => c.id === this.want);
    const pay = Math.round(cheese.value * rar.pay * (0.85 + 0.3 * (this.patience / this.patienceMax)));
    Game.crumbs += pay;
    Game.earnedToday += pay;
    Game.servedToday++;
    Game.pop(this.x, this.y - RAT_H - 8, '+' + pay, PAL.cheese);
    for (let i = 0; i < 12; i++) Game.puff(this.x, this.y - 40, PAL.rose, 1);
    Game.dropTrash(this.x, this.y);
    Game.pop(this.x, this.y - RAT_H - 34, 'left a tip', PAL.sage);
    Sound.serve();
    Game.shake = 3;

    if (!Game.met[this.def.k]) {
      Game.met[this.def.k] = 0;
      Game.newlyMet.push(this.def);
      Game.flash('New friend: ' + this.def.n + '!', rar.col);
      Game.photoFlash = 1;
      Sound.newRat();
    }
    Game.met[this.def.k]++;
  }
  draw(g) {
    const walking = this.state === 'enter' || this.state === 'leave';
    const bob = walking ? Math.abs(Math.sin(Time.now * 7 + this.bobSeed)) * 4
                        : Math.sin(Time.now * 1.9 + this.bobSeed) * 2.4;
    shadow(g, this.x, this.y, 30, 0.20);
    let a = 1;
    if (this.state === 'leave') {
      const d = Math.hypot(this.x - GATE_X, this.y - (HORIZON + 2));
      a = clamp(0.25 + d / 340, 0.25, 1);
    }
    drawSprite(g, IMG.rats[this.def.k], this.x, this.y - bob, RAT_H, this.face < 0, a);

    if (this.state === 'wait') this.drawWant(g, bob);
    else if (this.state === 'eat') {
      text(g, '♥', this.x, this.y - RAT_H - 20 - Math.sin(this.t * 4) * 6, 26, PAL.rose, 'center');
    }
  }
  drawWant(g, bob) {
    const shake = this.wrong > 0 ? Math.sin(Time.now * 34) * this.wrong * 4 : 0;
    const bx = clamp(this.x, 34, W - 34) + shake, by = this.y - RAT_H - 34 - bob;
    const p = clamp(this.patience / this.patienceMax, 0, 1);

    // bubble
    g.save();
    g.fillStyle = 'rgba(255,253,249,0.97)';
    g.beginPath(); g.arc(bx, by, 22, 0, Math.PI * 2); g.fill();
    g.strokeStyle = cheeseOf(this.want).col; g.lineWidth = 4;
    g.stroke();
    g.strokeStyle = 'rgba(58,50,44,0.45)'; g.lineWidth = 1.2;
    g.beginPath(); g.arc(bx, by, 24.4, 0, Math.PI * 2); g.stroke();
    g.beginPath();
    g.moveTo(bx - 7, by + 18); g.lineTo(bx + 1, by + 31); g.lineTo(bx + 6, by + 17);
    g.closePath(); g.fill(); g.stroke();
    g.restore();

    const im = IMG.cheese[this.want];
    if (im) {
      const s = Math.min(32 / im.width, 28 / im.height);
      g.drawImage(im, bx - im.width * s / 2, by - im.height * s / 2, im.width * s, im.height * s);
    }

    // patience ring: sage -> cheese -> rose, and it pulses when nearly out
    const col = p > 0.55 ? PAL.sage : p > 0.25 ? PAL.cheese : PAL.rose;
    g.save();
    g.lineWidth = 4; g.lineCap = 'round';
    g.strokeStyle = 'rgba(58,50,44,0.14)';
    g.beginPath(); g.arc(bx, by, 31, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = col;
    if (p < 0.25) g.globalAlpha = 0.6 + 0.4 * Math.sin(Time.now * 9);
    g.beginPath(); g.arc(bx, by, 31, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2); g.stroke();
    g.restore();
  }
}

class Station {
  // `armed` makes a pantry hand over exactly one cheese per approach: you have
  // to walk away and come back for a second, rather than standing on it and
  // silently filling every basket slot.
  constructor(x, y, cid) {
    this.x = x; this.y = y; this.cid = cid; this.glow = 0; this.armed = true; this.full = false;
  }
  draw(g) {
    shadow(g, this.x, this.y, 30, 0.18);
    // little wooden table
    g.fillStyle = PAL.fenceD;
    g.fillRect(this.x - 26, this.y - 26, 6, 26);
    g.fillRect(this.x + 20, this.y - 26, 6, 26);
    g.fillStyle = cheeseOf(this.cid).col;
    roundRect(g, this.x - 34, this.y - 34, 68, 12, 4); g.fill();
    g.strokeStyle = 'rgba(58,50,44,0.55)'; g.lineWidth = 2; g.stroke();

    const im = IMG.cheese[this.cid];
    if (im) {
      const s = Math.min(52 / im.width, 42 / im.height);
      const bob = Math.sin(Time.now * 1.4 + this.x) * 1.5;
      g.drawImage(im, this.x - im.width * s / 2, this.y - 34 - im.height * s + bob,
                  im.width * s, im.height * s);
    }
    const nm = cheeseOf(this.cid).name;
    g.font = '800 11px ' + FB;
    const nw = g.measureText(nm).width + 14;
    g.fillStyle = 'rgba(46,39,34,0.82)';
    roundRect(g, this.x - nw / 2, this.y + 5, nw, 16, 8); g.fill();
    text(g, nm, this.x, this.y + 16, 11, '#FBF6EE', 'center', FB, '800');
    if (this.glow > 0) {
      g.save(); g.globalAlpha = this.glow * 0.55;
      g.strokeStyle = PAL.cheese; g.lineWidth = 3;
      roundRect(g, this.x - 38, this.y - 62, 76, 62, 8); g.stroke();
      g.restore();
    } else if (this.full) {
      text(g, 'basket full', this.x, this.y - 46, 10, 'rgba(58,50,44,0.55)', 'center');
    } else if (!this.armed) {
      text(g, 'step away', this.x, this.y - 46, 10, 'rgba(58,50,44,0.5)', 'center');
    }
  }
}

// Litter is the guest's tip, so the moment it is left has to be legible. It is
// tossed clear of the rat, lands, and only becomes collectable after SETTLE
// seconds — otherwise the player standing there absorbs it before it is ever
// seen, which made the whole payment step invisible.
const LITTER_SETTLE = 1.5;
class Litter {
  constructor(x, y, tid) {
    this.fromX = x; this.fromY = y;
    this.x = clamp(x + (Math.random() < 0.5 ? -1 : 1) * (44 + Math.random() * 30), YARD.x0, YARD.x1);
    this.y = clamp(y + 20 + Math.random() * 18, YARD.y0, YARD.y1);
    // keep tips off the pantry tables, where they read as part of the furniture
    for (const st of Game.stations) {
      if (Math.hypot(this.x - st.x, this.y - st.y) < 72) {
        this.x = clamp(this.x + (st.x < W / 2 ? 86 : -86), YARD.x0, YARD.x1);
      }
    }
    this.tid = tid; this.age = 0;
  }
  get ready() { return this.age >= LITTER_SETTLE; }
  update(dt) { this.age += dt; }
  draw(g) {
    const im = IMG.trash[this.tid];
    // 0 -> 0.55s: arc out of the rat's paws and land
    const f = clamp(this.age / 0.55, 0, 1);
    const e = easeOut(f);
    const x = lerp(this.fromX, this.x, e);
    const y = lerp(this.fromY, this.y, e);
    const hop = f < 1 ? Math.sin(f * Math.PI) * 46 : 0;
    const land = f < 1 ? 0 : Math.abs(Math.sin((this.age - 0.55) * 13)) *
                              Math.max(0, 6 - (this.age - 0.55) * 14);
    const spin = f < 1 ? (1 - f) * 1.6 : 0;

    shadow(g, x, y, 15 * (0.6 + 0.4 * e), 0.16);
    if (im) {
      const s = Math.min(54 / im.width, 48 / im.height);
      g.save();
      g.translate(x, y - hop - land);
      g.rotate(spin);
      g.drawImage(im, -im.width * s / 2, -im.height * s, im.width * s, im.height * s);
      g.restore();
    }
    if (this.ready) {                       // now it is money
      const bob = Math.sin(Time.now * 3 + this.x) * 3;
      g.save();
      g.globalAlpha = 0.55 + 0.35 * Math.sin(Time.now * 3.4 + this.x);
      g.fillStyle = PAL.cheese;
      g.beginPath(); g.arc(x, y - 54 + bob, 5.5, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(58,50,44,0.35)'; g.lineWidth = 1.5; g.stroke();
      g.restore();
    } else if (f >= 1) {                    // still settling — say so
      g.save(); g.globalAlpha = 0.5;
      g.strokeStyle = PAL.inkSoft; g.lineWidth = 2; g.setLineDash([3, 4]);
      g.beginPath(); g.arc(x, y - 16, 26, 0, Math.PI * 2); g.stroke();
      g.setLineDash([]); g.restore();
    }
  }
}

/* ==================================================================== text */
const FD = '"Fraunces", Georgia, serif';
const FB = '"Nunito Sans", system-ui, sans-serif';
const FH = '"Caveat", cursive';

function text(g, str, x, y, size, col, align = 'left', font = FB, weight = '600') {
  g.font = `${weight} ${size}px ${font}`;
  g.textAlign = align; g.textBaseline = 'alphabetic';
  g.fillStyle = col;
  g.fillText(str, x, y);
}
// Drawn on every screen and remembered as a hit box, so the scrapbook is
// always one click away as well as one key away.
function bookButton(g, cx, y, label, dark) {
  const w = 150, h = 34, x = cx - w / 2;
  g.save();
  g.fillStyle = dark ? 'rgba(255,253,249,0.94)' : 'rgba(255,253,249,0.92)';
  roundRect(g, x, y, w, h, 17); g.fill();
  g.strokeStyle = PAL.rose; g.lineWidth = 2;
  roundRect(g, x, y, w, h, 17); g.stroke();
  g.restore();
  text(g, label, cx, y + 22, 13, PAL.ink, 'center', FB, '800');
  Game.bookBtn = { x, y, w, h };
}

function card(g, x, y, w, h, r = 14, fill = 'rgba(255,253,249,0.96)') {
  g.save();
  g.shadowColor = 'rgba(58,50,44,0.28)'; g.shadowBlur = 18; g.shadowOffsetY = 6;
  g.fillStyle = fill; roundRect(g, x, y, w, h, r); g.fill();
  g.restore();
  g.strokeStyle = 'rgba(58,50,44,0.18)'; g.lineWidth = 1.5;
  roundRect(g, x, y, w, h, r); g.stroke();
}

/* ==================================================================== game */
const Game = {
  scene: 'title',
  day: 1, crumbs: 0,
  up: { speed: 0, basket: 0, cushion: 0, dash: 0, magnet: 0 },
  met: {},
  best: 0,

  plan: null, timeLeft: 0, spawned: 0, nextSpawn: 0, closing: false, rating: 0,
  allDone: false, wrapT: 0, struckOut: false,
  bookBtn: null, backBtn: null, basketRects: [],
  sceneT: 0, _lastScene: null,
  servedToday: 0, missedToday: 0, earnedToday: 0, newlyMet: [],
  visitors: [], stations: [], litter: [], parts: [],
  player: null, shake: 0, photoFlash: 0, flashMsg: null, flashT: 0,
  result: null, hint: '', hintT: 0, bookFrom: 'title',

  // Every scene change goes through here, so sceneT is reset in the same frame
  // the change happens — not one frame later, which left a gap a keypress or a
  // click could slip through.
  go(sc) { this.scene = sc; this._lastScene = sc; this.sceneT = 0; },

  /* ---------------------------------------------------------- lifecycle */
  newRun() {
    this.day = 1; this.crumbs = 0;
    this.up = { speed: 0, basket: 0, cushion: 0, dash: 0, magnet: 0 };
    this.met = {};
    this.startDay();
  },
  startDay() {
    const p = dayPlan(this.day);
    this.plan = p;
    this.timeLeft = p.dayLen;
    this.spawned = 0; this.nextSpawn = 1.2; this.closing = false;
    this.allDone = false; this.wrapT = 0; this.struckOut = false;
    Input.dashBuffer = 0;                  // no dash carried in from a menu
    this.servedToday = 0; this.missedToday = 0; this.earnedToday = 0;
    this.newlyMet = [];
    this.visitors = []; this.litter = []; this.parts = [];
    this.player = new Player();
    // Early days unlock cheeses in order; from day 8 the set slides along the
    // roster, which brings the rarer cheeses — and the rats who want them —
    // into play, and makes late days differ from each other.
    const n = p.cheeseKinds;
    const off = this.day < 8 ? 0 : (this.day - 8) % (CHEESES.length - n + 1);
    this.activeCheese = CHEESES.slice(off, off + n).map(c => c.id);
    this.stations = this.activeCheese.map((cid, i) =>
      new Station(STATION_SPOTS[i].x, STATION_SPOTS[i].y, cid));
    this.pool = RATS.map((r, i) => i).filter(i => this.activeCheese.includes(RATS[i].c));
    this.go('play');
    this.hint = ''; this.hintT = 0;
    if (this.day === 1) this.setHint('Walk into a cheese table to pick it up', 6);
  },
  endDay() {
    this.result = this.missedToday >= TUNE.strikes ? 'fail' : 'pass';
    this.rating = this.servedToday >= this.plan.gold ? 2
                : this.servedToday >= this.plan.silver ? 1 : 0;
    this.best = Math.max(this.best, this.day);
    this.go('dayend');
    Sound.dayEnd();
  },
  nextDay() {
    if (this.result === 'pass') this.day++;
    this.go('shop');
  },

  /* ------------------------------------------------------------ helpers */
  setHint(s, t) { this.hint = s; this.hintT = t; },
  flash(msg, col) { this.flashMsg = { msg, col }; this.flashT = 2.0; },
  pop(x, y, str, col) { this.parts.push({ x, y, vx: 0, vy: -34, life: 1.1, max: 1.1, str, col }); },
  puff(x, y, col, s) {
    const a = Math.random() * Math.PI * 2, v = 30 + Math.random() * 90;
    this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 20,
                      life: 0.5 + Math.random() * 0.4, max: 0.9, r: 3 + Math.random() * 4 * s, col });
  },
  dropTrash(x, y) {
    const t = TRASH[Math.floor(Math.random() * TRASH.length)];
    this.litter.push(new Litter(x, y, t.id));
  },

  /* ------------------------------------------------------------- update */
  update(dt) {
    if (this.scene !== this._lastScene) { this._lastScene = this.scene; this.sceneT = 0; }
    else this.sceneT += dt;
    Time.now += dt;
    this.shake *= Math.pow(0.001, dt);
    this.photoFlash = Math.max(0, this.photoFlash - dt * 2.2);
    if (this.flashT > 0) this.flashT -= dt;
    if (this.scene !== 'play') Input.dashBuffer = 0;   // never ages off-screen
    if (this.hintT > 0) this.hintT -= dt;

    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 120 * dt;
      if (p.life <= 0) this.parts.splice(i, 1);
    }
    if (this.scene === 'title') { this.player.update(dt); return; }
    if (this.scene !== 'play') return;

    this.player.update(dt);

    // daylight
    if (!this.closing) {
      this.timeLeft -= dt;
      if (this.timeLeft <= 0) {
        this.timeLeft = 0; this.closing = true;
        for (const v of this.visitors) {
          if (v.state === 'wait') v.patience = Math.min(v.patience, 5);
        }
      }
    }

    // spawning
    const alive = this.visitors.filter(v => v.state === 'enter' || v.state === 'wait').length;
    if (!this.closing && this.spawned < this.plan.visitors && alive < this.plan.maxAtOnce) {
      this.nextSpawn -= dt;
      if (this.nextSpawn <= 0) {
        this.spawnVisitor();
        this.nextSpawn = this.plan.gapMin + Math.random() * (this.plan.gapMax - this.plan.gapMin);
      }
    }

    for (const v of this.visitors) v.update(dt);
    for (const L of this.litter) L.update(dt);
    this.visitors = this.visitors.filter(v => !v.dead);

    // pick up cheese — one per approach
    for (const s of this.stations) {
      const d = dist(this.player.x, this.player.y, s.x, s.y);
      const room = this.player.carry.length < this.player.capacity;
      s.full = !room;
      s.glow = (d < TUNE.pickRange + 26 && s.armed && room) ? 1 : 0;
      if (d < TUNE.pickRange) {
        if (s.armed && room) {
          s.armed = false;
          this.player.carry.push(s.cid);
          Sound.pickup();
          this.pop(s.x, s.y - 60, cheeseOf(s.cid).name, PAL.ink);
          if (this.day === 1) this.setHint('Now bring it to the rat who wants it', 6);
        }
      } else if (d > TUNE.pickRange + 14) {
        s.armed = true;                    // stepping away re-arms the pantry
      }
    }

    // serve — and say so when the cheese in hand is the wrong one
    for (const v of this.visitors) {
      if (v.state !== 'wait') continue;
      v.wrong = Math.max(0, (v.wrong || 0) - dt);
      if (dist(this.player.x, this.player.y, v.x, v.y) < TUNE.serveRange) {
        const i = this.player.carry.indexOf(v.want);
        if (i >= 0) { this.player.carry.splice(i, 1); v.serve(); }
        else if (this.player.carry.length && !v.wrong) {
          v.wrong = 1.1;
          this.pop(v.x, v.y - RAT_H - 62, 'not this one', PAL.rose);
          Sound.tone(300, 0.09, 'triangle', 0.05);
        }
      }
    }

    // collect litter
    const mag = TUNE.magnet + 26 * (this.up.magnet || 0);
    for (let i = this.litter.length - 1; i >= 0; i--) {
      const L = this.litter[i];
      if (L.ready && dist(this.player.x, this.player.y, L.x, L.y) < mag) {
        const t = TRASH.find(t => t.id === L.tid);
        const v = Math.round(t.value * (0.85 + Math.random() * 0.3));
        this.crumbs += v; this.earnedToday += v;
        this.pop(L.x, L.y - 30, '+' + v, PAL.sage);
        Sound.crumb();
        this.litter.splice(i, 1);
      }
    }

    // The day is over when the last guest has been dealt with — you do not have
    // to stand around waiting for sunset. A short grace window lets you sweep up
    // what they left behind.
    if (!this.allDone && !this.closing &&
        this.spawned >= this.plan.visitors && this.visitors.length === 0) {
      this.allDone = true; this.wrapT = 3.2;
      this.flash('Everyone has been seen to', PAL.sage);
      this.setHint('Sweep up what they left — the day ends in a moment', 3.2);
    }
    if (this.allDone) {
      this.wrapT -= dt;
      if (this.wrapT <= 0) { this.endDay(); return; }
    }
    if (this.missedToday >= TUNE.strikes && !this.struckOut) {
      this.struckOut = true;                     // fires even if the sun already set
      this.closing = true;
      for (const v of this.visitors) if (v.state !== 'leave') { v.state = 'leave'; v.t = 0; }
    }
    if (this.closing && this.visitors.length === 0) this.endDay();
  },

  spawnVisitor() {
    const taken = this.visitors.map(v => v.spot);
    const free = SIT_SPOTS.filter(s => !taken.includes(s));
    if (!free.length) return;
    // Sit as far from the current crowd as possible, so cards never pile up.
    let spotBest = free[0];
    if (taken.length) {
      let bestD = -1;
      for (const s of free) {
        let d = Infinity;
        for (const t of taken) d = Math.min(d, Math.hypot(s.x - t.x, s.y - t.y));
        if (d > bestD) { bestD = d; spotBest = s; }
      }
    } else {
      spotBest = free[Math.floor(Math.random() * free.length)];
    }
    // Never two of the same rat in the yard at once, and prefer rats you have
    // not met, so the scrapbook fills steadily.
    const here = new Set(this.visitors.map(v => v.idx));
    let avail = this.pool.filter(i => !here.has(i));
    if (!avail.length) avail = this.pool;
    const unseen = avail.filter(i => !this.met[RATS[i].k]);
    const src = unseen.length && Math.random() < 0.7 ? unseen : avail;
    const idx = src[Math.floor(Math.random() * src.length)];
    const spot = spotBest;
    const pat = this.plan.patience + 3 * (this.up.cushion || 0);
    this.visitors.push(new Visitor(idx, spot, RATS[idx].c, pat));
    this.spawned++;
  },

  /* --------------------------------------------------------------- input */
  onKey(code) {
    if ((code === 'Enter' || code === 'Space') && this.sceneT < 0.28) return;
    if (this.scene === 'title') {
      if (code === 'Enter' || code === 'Space') this.newRun();
      if (code === 'KeyB') { this.bookFrom = 'title'; this.go('book'); }
    } else if (this.scene === 'play') {
      if (code === 'KeyE' && this.player.carry.length) this.discard(this.player.carry.length - 1);
      if (code === 'KeyB') { this.bookFrom = 'play'; this.go('book'); }
      if (code === 'KeyR') this.startDay();
      if (code === 'KeyM') { Sound.muted = !Sound.muted; this.flash(Sound.muted ? 'Sound off' : 'Sound on', PAL.inkSoft); }
    } else if (this.scene === 'dayend') {
      if (code === 'Enter' || code === 'Space') this.nextDay();
      if (code === 'KeyR') this.startDay();
      if (code === 'KeyB') { this.bookFrom = 'dayend'; this.go('book'); }
    } else if (this.scene === 'shop') {
      if (code === 'Enter' || code === 'Space') this.startDay();
      if (code === 'KeyB') { this.bookFrom = 'shop'; this.go('book'); }
      const n = ['Digit1','Digit2','Digit3','Digit4','Digit5'].indexOf(code);
      if (n >= 0) this.buy(UPGRADES[n]);
    } else if (this.scene === 'book') {
      if (code === 'Escape' || code === 'KeyB' || code === 'Enter') this.go(this.bookFrom);
    }
  },
  onClick(x, y) {
    if (!assetsReady) return;              // the loading splash is not a button
    const hit = (r) => r && x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h;
    if (this.scene !== 'book' && hit(this.bookBtn)) {
      this.bookFrom = this.scene; this.scene = 'book'; Sound.pickup(); return;
    }
    if (this.scene === 'play') {
      for (let i = this.basketRects.length - 1; i >= 0; i--)
        if (hit(this.basketRects[i])) { this.discard(i); return; }
      return;
    }
    // Same debounce the keyboard obeys, so a double-click cannot fall through
    // one screen into the buttons of the next.
    if (this.sceneT < 0.28) return;
    if (this.scene === 'title') this.newRun();
    else if (this.scene === 'dayend') this.nextDay();
    else if (this.scene === 'shop') {
      UPGRADES.forEach((u, i) => {
        const r = this.shopRect(i);
        if (x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h) this.buy(u);
      });
      const b = this.startBtn;
      if (b && x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h) this.startDay();
    } else if (this.scene === 'book') {
      if (hit(this.backBtn)) this.go(this.bookFrom);
    }
  },
  shopRect(i) { return { x: 66 + i * 172, y: 214, w: 156, h: 230 }; },
  // Wrong cheese in hand? Bin it. `E` drops the newest, or click the slot.
  discard(i) {
    if (i < 0 || i >= this.player.carry.length) return;
    const cid = this.player.carry.splice(i, 1)[0];
    // otherwise the pantry you are stood on refills the slot next frame
    for (const st of this.stations)
      if (dist(this.player.x, this.player.y, st.x, st.y) < TUNE.pickRange + 14) st.armed = false;
    this.pop(this.player.x, this.player.y - 112, 'discarded ' + cheeseOf(cid).name, PAL.inkSoft);
    for (let k = 0; k < 6; k++) this.puff(this.player.x, this.player.y - 60, PAL.inkSoft, 0.6);
    Sound.tone(300, 0.09, 'triangle', 0.05);
  },
  buy(u) {
    const lvl = this.up[u.id] || 0;
    if (lvl >= u.max) return;
    const c = u.cost(lvl);
    if (this.crumbs < c) { this.flash('Not enough Crumbs', PAL.rose); return; }
    this.crumbs -= c; this.up[u.id] = lvl + 1;
    Sound.buy(); this.flash(u.name + ' upgraded', PAL.sage);
  },
};

/* ================================================================ drawing */
// The day-end card and the shop both draw the live yard behind them, so this
// must keep returning the real time of day — otherwise the sky snapped back to
// morning and the sun jumped across the screen the instant a day ended.
// timeLeft is already frozen outside play (update returns before it decrements),
// so the value simply holds.
Game.dayT = function () {
  return this.plan ? clamp(1 - this.timeLeft / this.plan.dayLen, 0, 1) : 0.34;
};

Game.drawScene = function (g) {
  const t = this.dayT();
  drawYard(g, t, clamp((t - 0.5) / 0.4, 0, 1));

  const drawables = [];
  for (const s of this.stations) drawables.push({ y: s.y, o: s });
  for (const L of this.litter)   drawables.push({ y: L.y, o: L });
  for (const v of this.visitors) drawables.push({ y: v.y, o: v });
  if (this.player) drawables.push({ y: this.player.y, o: this.player });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.o.draw(g);

  for (const p of this.parts) {
    const a = clamp(p.life / p.max, 0, 1);
    g.save(); g.globalAlpha = a;
    if (p.str) {
      text(g, p.str, p.x, p.y, 17, p.col, 'center', FB, '800');
    } else {
      g.fillStyle = p.col;
      g.beginPath(); g.arc(p.x, p.y, p.r * a, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  }
};

Game.drawHUD = function (g) {
  // crumbs
  card(g, 16, 14, 148, 44, 22);
  g.fillStyle = PAL.cheese;
  g.beginPath(); g.arc(44, 36, 13, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#C99640'; g.lineWidth = 2; g.stroke();
  text(g, String(this.crumbs), 66, 43, 21, PAL.ink, 'left', FB, '800');

  // day, served, and the one rule that can end you
  const p = this.plan;
  card(g, W / 2 - 132, 14, 264, 58, 16);
  text(g, 'Day ' + this.day, W / 2 - 62, 40, 20, PAL.ink, 'center', FD, '600');
  // the day ends when everyone has been seen to, so show progress to that
  text(g, (this.servedToday + this.missedToday) + ' / ' + p.visitors + ' guests',
       W / 2 - 62, 60, 12, PAL.inkSoft, 'center', FB, '700');
  g.save();
  g.strokeStyle = 'rgba(58,50,44,0.16)'; g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(W / 2 - 10, 26); g.lineTo(W / 2 - 10, 60); g.stroke();
  g.restore();
  for (let i = 0; i < TUNE.strikes; i++) {
    const cx = W / 2 + 26 + i * 28, cy = 38;
    const used = i < this.missedToday;
    g.fillStyle = used ? PAL.rose : 'rgba(58,50,44,0.11)';
    g.beginPath(); g.arc(cx, cy, 9.5, 0, Math.PI * 2); g.fill();
    if (used) {
      g.strokeStyle = 'rgba(58,50,44,0.45)'; g.lineWidth = 1.5; g.stroke();
    }
  }
  text(g, 'unhappy', W / 2 + 54, 62, 11, PAL.inkSoft, 'center');

  // daylight remaining
  card(g, W - 164, 14, 148, 44, 22);
  const dl = clamp(this.timeLeft / this.plan.dayLen, 0, 1);
  g.fillStyle = 'rgba(58,50,44,0.13)';
  roundRect(g, W - 148, 30, 116, 10, 5); g.fill();
  g.fillStyle = dl > 0.25 ? PAL.lilac : PAL.rose;
  roundRect(g, W - 148, 30, Math.max(6, 116 * dl), 10, 5); g.fill();
  text(g, this.closing ? 'sunset' : 'daylight', W - 90, 54, 11, PAL.inkSoft, 'center');

  // basket — top-left, under the Crumbs pill, clear of the yard
  const cap = this.player.capacity;
  this.basketRects = [];
  for (let i = 0; i < cap; i++) {
    const x = 18 + i * 56, y = 66;
    card(g, x, y, 48, 48, 12, 'rgba(255,253,249,0.92)');
    this.basketRects[i] = { x, y, w: 48, h: 48 };
    const cid = this.player.carry[i];
    if (cid && IMG.cheese[cid]) {
      const im = IMG.cheese[cid];
      const s = Math.min(34 / im.width, 30 / im.height);
      g.drawImage(im, x + 24 - im.width * s / 2, y + 24 - im.height * s / 2,
                  im.width * s, im.height * s);
    } else {
      g.strokeStyle = 'rgba(58,50,44,0.22)'; g.lineWidth = 1.5; g.setLineDash([4, 4]);
      roundRect(g, x + 9, y + 9, 30, 30, 7); g.stroke(); g.setLineDash([]);
    }
  }
  text(g, this.player.carry.length ? 'basket — E or click to discard' : 'basket',
       18, 128, 11, PAL.ink, 'left', FB, '700');

  // scrapbook button, top-right under the daylight bar
  const metCount = Object.keys(this.met).length;
  bookButton(g, W - 91, 66, 'Scrapbook ' + metCount + '/23');

  if (this.hintT > 0 && this.hint) {
    const a = clamp(this.hintT, 0, 1);
    g.save(); g.globalAlpha = a;
    card(g, W / 2 - 190, H - 66, 380, 40, 20);
    text(g, this.hint, W / 2, H - 40, 15, PAL.ink, 'center');
    g.restore();
  }
  if (this.flashT > 0 && this.flashMsg) {
    const a = clamp(this.flashT / 0.6, 0, 1);
    g.save(); g.globalAlpha = a;
    text(g, this.flashMsg.msg, W / 2, 132, 26, this.flashMsg.col, 'center', FD, '600');
    g.restore();
  }
};

Game.drawTitle = function (g) {
  drawYard(g, 0.26, 0);
  // A few guests already waiting, so the goal is legible before the first key.
  const demo = [['042B7E6A', 148, 436], ['E74AB165', 286, 552],
                ['89B7F356', 818, 442], ['BD6F9C0A', 690, 556]];
  demo.forEach(([k, x, y], i) => {
    shadow(g, x, y, 30, 0.2);
    drawSprite(g, IMG.rats[k], x, y - Math.sin(Time.now * 1.6 + i) * 3, RAT_H, i % 2 === 1);
  });

  g.fillStyle = 'rgba(250,245,239,0.30)'; g.fillRect(0, 0, W, H);
  this.player.draw(g);

  card(g, W / 2 - 268, 74, 536, 246, 22);
  text(g, 'Rat Gatherer', W / 2, 152, 58, PAL.ink, 'center', FD, '600');
  text(g, 'You keep the yard. They come for the cheese.',
       W / 2, 184, 17, PAL.inkSoft, 'center');
  text(g, 'Move with WASD or the arrow keys', W / 2, 232, 20, PAL.ink, 'center');
  text(g, 'Walk into a cheese table, then into the rat who wants it.',
       W / 2, 258, 15, PAL.inkSoft, 'center');
  text(g, 'They only wait so long. Three unhappy guests ends the day.',
       W / 2, 280, 15, PAL.rose, 'center');
  text(g, 'Press Enter to open the gate', W / 2, 308, 23, PAL.sage, 'center', FH, '600');
  bookButton(g, W / 2, H - 74, 'Scrapbook');
  text(g, 'Shift dash · E discard a cheese · B scrapbook · M sound · R restart',
       W / 2, H - 24, 13, 'rgba(58,50,44,0.6)', 'center');
};

Game.drawDayEnd = function (g) {
  this.drawScene(g);
  g.fillStyle = 'rgba(58,50,44,0.45)'; g.fillRect(0, 0, W, H);
  const pass = this.result === 'pass';
  card(g, W / 2 - 250, 108, 500, 384, 20);
  text(g, pass ? 'A good day' : 'A quiet day', W / 2, 168, 38, pass ? PAL.ink : PAL.rose,
       'center', FD, '600');
  text(g, pass ? ['A quiet success.', 'Well kept.', 'The whole yard was happy.'][this.rating]
              : 'Three visitors left unhappy, so you called it a day.',
       W / 2, 196, 15, PAL.inkSoft, 'center');

  for (let i = 0; i < 3; i++) {
    const cx = W / 2 - 28 + i * 28;
    g.fillStyle = i <= this.rating && pass ? PAL.cheese : 'rgba(58,50,44,0.13)';
    g.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? 5 : 11;
      k ? g.lineTo(cx + Math.cos(a) * r, 222 + Math.sin(a) * r)
        : g.moveTo(cx + Math.cos(a) * r, 222 + Math.sin(a) * r);
    }
    g.closePath(); g.fill();
  }

  const lines = [
    ['Visitors served', String(this.servedToday)],
    ['Left unhappy', String(this.missedToday)],
    ['Crumbs earned', String(this.earnedToday)],
    ['Crumbs in pocket', String(this.crumbs)],
  ];
  lines.forEach((l, i) => {
    const y = 268 + i * 32;
    text(g, l[0], W / 2 - 190, y, 16, PAL.inkSoft, 'left');
    text(g, l[1], W / 2 + 190, y, 16, PAL.ink, 'right', FB, '800');
  });

  if (this.newlyMet.length) {
    text(g, 'New friends', W / 2, 400, 14, PAL.inkSoft, 'center');
    this.newlyMet.slice(0, 5).forEach((r, i) => {
      const x = W / 2 - (Math.min(5, this.newlyMet.length) - 1) * 34 + i * 68;
      drawRatCard(g, r.k, x, 470, 0.52, (i - 1) * 0.04, i * 17);
      text(g, r.n, x, 485, 11, PAL.ink, 'center');
    });
  } else {
    text(g, pass ? 'Everyone went home full.' : 'Try again — your Crumbs and friends carry over.',
         W / 2, 430, 18, PAL.inkSoft, 'center', FH, '600');
  }
  bookButton(g, W / 2 - 130, H - 66, 'Scrapbook', true);
  text(g, pass ? 'Press Enter' : 'Press Enter  ·  R to retry',
       W / 2 + 90, H - 44, pass ? 22 : 19, PAL.cheese, 'center', FH, '600');
};

Game.drawShop = function (g) {
  this.drawScene(g);
  g.fillStyle = 'rgba(58,50,44,0.5)'; g.fillRect(0, 0, W, H);
  text(g, 'The Shed', W / 2, 108, 40, PAL.paper, 'center', FD, '600');
  text(g, this.result === 'fail' ? 'Buy something, then try day ' + this.day + ' again'
                                 : 'Spend Crumbs before day ' + this.day,
       W / 2, 136, 15, 'rgba(250,245,239,0.8)', 'center');
  text(g, this.crumbs + ' Crumbs', W / 2, 178, 24, PAL.cheese, 'center', FB, '800');

  UPGRADES.forEach((u, i) => {
    const r = this.shopRect(i);
    const lvl = this.up[u.id] || 0;
    const maxed = lvl >= u.max;
    const cost = maxed ? 0 : u.cost(lvl);
    const afford = !maxed && this.crumbs >= cost;
    card(g, r.x, r.y, r.w, r.h, 16, maxed ? 'rgba(240,238,228,0.94)' : 'rgba(255,253,249,0.97)');
    text(g, String(i + 1), r.x + 14, r.y + 28, 13, PAL.rose, 'left', FB, '800');
    text(g, u.name, r.x + r.w / 2, r.y + 62, 17, PAL.ink, 'center', FD, '600');

    // level pips
    for (let k = 0; k < u.max; k++) {
      const cx = r.x + r.w / 2 - (u.max - 1) * 11 + k * 22;
      g.fillStyle = k < lvl ? PAL.sage : 'rgba(58,50,44,0.16)';
      g.beginPath(); g.arc(cx, r.y + 88, 7, 0, Math.PI * 2); g.fill();
    }
    const words = u.desc.split(' ');
    let line = '', ly = r.y + 124;
    for (const wd of words) {
      if ((line + ' ' + wd).length > 16) { text(g, line, r.x + r.w / 2, ly, 13, PAL.inkSoft, 'center'); line = wd; ly += 18; }
      else line = line ? line + ' ' + wd : wd;
    }
    text(g, line, r.x + r.w / 2, ly, 13, PAL.inkSoft, 'center');

    const by = r.y + r.h - 46;
    g.fillStyle = maxed ? 'rgba(126,155,119,0.25)' : afford ? PAL.sage : 'rgba(58,50,44,0.14)';
    roundRect(g, r.x + 18, by, r.w - 36, 34, 17); g.fill();
    text(g, maxed ? 'Maxed' : cost + ' Crumbs', r.x + r.w / 2, by + 22, 14,
         maxed ? PAL.sage : afford ? '#fff' : PAL.inkSoft, 'center', FB, '800');
  });

  const p = dayPlan(this.day);
  text(g, `Day ${this.day}: ${p.visitors} visitors · ${p.cheeseKinds} cheeses · ${Math.round(p.patience)}s patience`,
       W / 2, 490, 15, 'rgba(250,245,239,0.9)', 'center');
  const bw = 260, bx = W / 2 - bw / 2, by = 512;
  g.fillStyle = PAL.cheese;
  roundRect(g, bx, by, bw, 46, 23); g.fill();
  g.strokeStyle = 'rgba(58,50,44,0.35)'; g.lineWidth = 2;
  roundRect(g, bx, by, bw, 46, 23); g.stroke();
  text(g, 'Start day ' + this.day + '  ⏎', W / 2, by + 30, 19, '#3A322C', 'center', FB, '800');
  this.startBtn = { x: bx, y: by, w: bw, h: 46 };
  bookButton(g, W / 2, 560, 'Scrapbook', true);
};

Game.drawBook = function (g) {
  g.fillStyle = PAL.paper; g.fillRect(0, 0, W, H);
  text(g, 'Scrapbook', W / 2, 62, 38, PAL.ink, 'center', FD, '600');
  const metCount = Object.keys(this.met).length;
  text(g, metCount + ' of 23 friends met', W / 2, 88, 15, PAL.inkSoft, 'center');

  const cols = 6, cw = 142, ch = 112, x0 = (W - cols * cw) / 2, y0 = 102;
  RATS.forEach((r, i) => {
    const x = x0 + (i % cols) * cw, y = y0 + Math.floor(i / cols) * ch;
    const times = this.met[r.k];
    const rar = RARITY[r.r];
    if (times) {
      card(g, x + 6, y + 4, cw - 12, ch - 12, 12);
      drawRatCard(g, r.k, x + cw / 2, y + 84, 0.66, ((i % 5) - 2) * 0.02, i * 41);
      text(g, r.n, x + cw / 2, y + 98, 12, PAL.ink, 'center', FB, '800');
      g.fillStyle = rar.col;
      roundRect(g, x + cw / 2 - 26, y + 10, 52, 14, 7); g.fill();
      text(g, rar.label, x + cw / 2, y + 21, 9, '#fff', 'center', FB, '800');
      text(g, '×' + times, x + cw - 22, y + 21, 11, PAL.inkSoft, 'right', FB, '800');
    } else {
      g.strokeStyle = 'rgba(58,50,44,0.22)'; g.lineWidth = 1.5;
      g.setLineDash([5, 5]);
      roundRect(g, x + 6, y + 4, cw - 12, ch - 12, 12); g.stroke();
      g.setLineDash([]);
      text(g, '?', x + cw / 2, y + 74, 40, 'rgba(58,50,44,0.22)', 'center', FH, '600');
      text(g, 'not met yet', x + cw / 2, y + 96, 11, 'rgba(58,50,44,0.35)', 'center');
    }
  });
  const bw2 = 170, bx2 = W / 2 - bw2 / 2, by2 = H - 40;
  g.fillStyle = PAL.sage; roundRect(g, bx2, by2, bw2, 32, 16); g.fill();
  text(g, '← Back   (B or Esc)', W / 2, by2 + 21, 13, '#FBF6EE', 'center', FB, '800');
  this.backBtn = { x: bx2, y: by2, w: bw2, h: 32 };
};

Game.draw = function (g) {
  g.setTransform(RES, 0, 0, RES, 0, 0);
  g.clearRect(0, 0, W, H);
  if (!assetsReady) {
    g.fillStyle = PAL.paper; g.fillRect(0, 0, W, H);
    text(g, 'Rat Gatherer', W / 2, H / 2 - 10, 44, PAL.ink, 'center', FD, '600');
    text(g, 'setting out the cheese…', W / 2, H / 2 + 26, 17, PAL.inkSoft, 'center', FH, '600');
    return;
  }
  if (this.shake > 0.2) {
    g.fillStyle = PAL.paper; g.fillRect(-12, -12, W + 24, H + 24);
    g.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
  }
  if (this.scene === 'title')        this.drawTitle(g);
  else if (this.scene === 'play')    { this.drawScene(g); }
  else if (this.scene === 'dayend')  this.drawDayEnd(g);
  else if (this.scene === 'shop')    this.drawShop(g);
  else if (this.scene === 'book')    { this.drawBook(g); drawGrain(g); return; }

  drawGrain(g);
  if (this.scene !== 'book') drawVignette(g);
  if (this.scene === 'play') this.drawHUD(g);

  if (this.photoFlash > 0) {
    g.fillStyle = `rgba(255,255,255,${this.photoFlash * 0.55})`;
    g.fillRect(0, 0, W, H);
  }
};

/* ==================================================================== boot */
let RES = 1;                 // device pixels per logical pixel
const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
  cv.style.width = Math.floor(W * scale) + 'px';
  cv.style.height = Math.floor(H * scale) + 'px';
  // The backing store must cover CSS size x DPR, not DPR alone, or the browser
  // upscales a too-small buffer and everything goes soft.
  RES = scale * dpr;
  cv.width = Math.round(W * RES);
  cv.height = Math.round(H * RES);
  ctx.imageSmoothingQuality = 'high';
}
addEventListener('resize', resize);

cv.style.outline = 'none';
function grabFocus() { try { window.focus(); cv.focus({ preventScroll: true }); } catch (e) {} }
addEventListener('load', grabFocus);
addEventListener('pointerdown', grabFocus);
grabFocus();

cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => {
  if (e.button !== 0 || e.isPrimary === false) return;
  Sound.boot();
  const r = cv.getBoundingClientRect();
  Game.onClick((e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H);
});

let last = 0;
const MAX_STEP = 1 / 60;     // sub-step cap keeps physics stable after a stall
function frame(now) {
  if (!last) last = now;
  let dt = (now - last) / 1000; last = now;
  if (dt > 0.25) dt = 0.25;                 // tab was hidden — don't fast-forward
  // Advance by the real elapsed time, sub-stepped. At 60Hz that is one step per
  // frame and at 144Hz it is one smaller step, so nothing stutters at any rate.
  let n = 0;
  while (dt > 1e-6 && n++ < 20) {
    const d = Math.min(dt, MAX_STEP);
    Game.update(d);
    dt -= d;
  }
  Game.draw(ctx);
  requestAnimationFrame(frame);
}

resize();
makeGrain();
Game.player = new Player();
requestAnimationFrame(frame);
loadAssets();
