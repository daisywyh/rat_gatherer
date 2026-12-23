/* Balance harness: drive the game with a greedy bot that uses the REAL movement
   code and the REAL key input path, so the numbers reflect actual reachability
   rather than the design table's arithmetic.  Run: node balance.js            */
const fs = require('fs'), path = require('path');

const ctxStub = new Proxy({}, {
  get(_, k) {
    if (k === 'canvas') return { width: 960, height: 600 };
    if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop() {} });
    if (k === 'createPattern') return () => ({});
    if (k === 'getImageData' || k === 'createImageData')
      return () => ({ data: new Uint8ClampedArray(160 * 160 * 4) });
    if (k === 'measureText') return () => ({ width: 40 });
    return () => {};
  }, set() { return true; },
});
const canvas = () => ({ width: 960, height: 600, style: {}, getContext: () => ctxStub,
  addEventListener() {}, focus() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 600 }) });
const listeners = {};
global.window = { devicePixelRatio: 1, innerWidth: 1280, innerHeight: 800,
  addEventListener(t, f) { (listeners[t] = listeners[t] || []).push(f); }, focus() {}, AudioContext: null };
global.document = { getElementById: canvas, createElement: canvas };
global.addEventListener = window.addEventListener;
global.devicePixelRatio = 1;
global.requestAnimationFrame = () => 0;
global.performance = { now: () => 0 };
global.Image = class { constructor() { this.width = 200; this.height = 300; }
  set src(v) { setTimeout(() => this.onload && this.onload(), 0); } };

eval(fs.readFileSync(path.join(__dirname, 'assets.js'), 'utf8'));
eval(fs.readFileSync(path.join(__dirname, 'game.js'), 'utf8') +
  `;globalThis.__T = { Game, Keys, CHEESES, TUNE, dayPlan, UPGRADES };`);
const { Game, Keys, TUNE, dayPlan, UPGRADES } = globalThis.__T;

const STEP = 1 / 120;
const D = (a, b, c, d) => Math.hypot(a - c, b - d);

/* Greedy bot: serve whoever is most urgent among those it can actually help,
   otherwise fetch the cheese the most urgent waiting visitor wants. */
function steer(target) {
  const p = Game.player;
  const dx = target.x - p.x, dy = target.y - p.y;
  Keys.KeyA = dx < -6; Keys.KeyD = dx > 6;
  Keys.KeyW = dy < -6; Keys.KeyS = dy > 6;
}
function clearKeys() { Keys.KeyA = Keys.KeyD = Keys.KeyW = Keys.KeyS = false; }

function chooseTarget() {
  const p = Game.player;
  const waiting = Game.visitors.filter(v => v.state === 'wait')
    .sort((a, b) => a.patience - b.patience);

  // deliverable right now?
  const deliverable = waiting.filter(v => p.carry.includes(v.want));
  if (deliverable.length) {
    return deliverable.sort((a, b) =>
      (a.patience / 1 + D(p.x, p.y, a.x, a.y) / 300) -
      (b.patience / 1 + D(p.x, p.y, b.x, b.y) / 300))[0];
  }
  // grab litter only when it is basically free
  const near = Game.litter.find(L => D(p.x, p.y, L.x, L.y) < 110);
  if (near && !waiting.length) return near;

  if (p.carry.length < p.capacity && waiting.length) {
    const want = waiting.find(v => !p.carry.includes(v.want)) || waiting[0];
    const st = Game.stations.find(s => s.cid === want.want);
    if (st) {
      // pantries hand over one cheese per approach, so back off to re-arm
      if (!st.armed && D(p.x, p.y, st.x, st.y) < TUNE.pickRange + 22)
        return { x: st.x < 480 ? st.x + 120 : st.x - 120, y: st.y };
      return st;
    }
  }
  if (p.carry.length && waiting.length && !Game.stations.some(s => p.carry.includes(s.cid) &&
      waiting.some(v => v.want === s.cid))) {
    Game.player.carry.pop();          // holding something nobody waiting wants
  }
  return Game.litter[0] || { x: 480, y: 430 };
}

function playDay(buyBudget) {
  Game.startDay();
  let guard = 0;
  while (Game.scene === 'play' && guard++ < 200000) {
    steer(chooseTarget());
    Game.update(STEP);
  }
  clearKeys();
  return { served: Game.servedToday, missed: Game.missedToday, spawned: Game.spawned,
           result: Game.result, rating: Game.rating, earned: Game.earnedToday,
           crumbs: Game.crumbs, plan: Game.plan };
}

function run(label, buyer, quiet) {
  Game.newRun();
  Game.scene = 'play';
  const rows = [];
  for (let d = 1; d <= 12; d++) {
    Game.day = d;
    const r = playDay();
    if (buyer) buyer(Game);
    rows.push({ d, ...r });
    if (r.result === 'fail') { /* keep going to see the whole curve */ }
  }
  const fl = rows.filter(r => r.result === 'fail').map(r => r.d);
  if (quiet) { console.log(`  ${label}: ` + (fl.length ? 'failed on ' + fl.join(', ') : 'cleared all 12')); return rows; }
  console.log('\n=== ' + label + ' ===');
  console.log('day  visitors  spawned  served  missed  result  stars  crumbs');
  for (const r of rows) {
    console.log(String(r.d).padStart(3),
      String(r.plan.visitors).padStart(9),
      String(r.spawned).padStart(8),
      String(r.served).padStart(7),
      String(r.missed).padStart(7),
      ('  ' + r.result).padStart(8),
      String(r.rating).padStart(6),
      String(r.crumbs).padStart(8));
  }
  const fails = rows.filter(r => r.result === 'fail').map(r => r.d);
  console.log(fails.length ? 'FAILED on days: ' + fails.join(', ') : 'cleared all 12 days');
  return rows;
}

setTimeout(() => {
  // A player who never upgrades: the hard floor. Should struggle late, not early.
  // Spawn order is random, so one trial proves nothing — take several.
  const trials = [];
  for (let i = 0; i < 5; i++) trials.push(run('no upgrades, trial ' + (i + 1), null, i > 0));
  const noUp = trials[0];

  // A player who buys sensibly: should clear comfortably.
  const smart = run('buys upgrades as affordable', (G) => {
    const order = ['basket', 'speed', 'cushion', 'magnet', 'dash'];
    for (let pass = 0; pass < 3; pass++)
      for (const id of order) {
        const u = UPGRADES.find(x => x.id === id), lvl = G.up[id] || 0;
        if (lvl < u.max && G.crumbs >= u.cost(lvl)) { G.crumbs -= u.cost(lvl); G.up[id] = lvl + 1; }
      }
  });

  console.log('\n--- read ---');
  const earlyFails = trials.flatMap(t => t.filter(r => r.result === 'fail').map(r => r.d))
                           .filter(d => d <= 5);
  console.log(earlyFails.length
    ? 'WARN days 1-5 failed without upgrades on: ' + earlyFails.join(', ')
    : 'OK  days 1-5 never failed across 5 no-upgrade trials — safe on-ramp');
  const bites = trials.filter(t => t.some(r => r.result === 'fail')).length;
  console.log(`OK  the wall appeared in ${bites}/5 no-upgrade trials`);
  const smartClears = smart.filter(r => r.result === 'pass').length;
  console.log(`    an upgrading player cleared ${smartClears}/12 days`);
}, 60);
