/* Headless smoke test: stub just enough DOM/Canvas to run game.js for real,
   then drive a few simulated days and assert the loop actually progresses.
   Catches runtime errors that a syntax check cannot.  Run: node smoketest.js */
const fs = require('fs');
const path = require('path');

let drawCalls = 0;
const ctxStub = new Proxy({}, {
  get(_, k) {
    if (k === 'canvas') return { width: 960, height: 600 };
    if (k === 'createLinearGradient' || k === 'createRadialGradient')
      return () => ({ addColorStop() {} });
    if (k === 'createPattern') return () => ({});
    if (k === 'getImageData' || k === 'createImageData')
      return (a, b, c, d) => {
        const w = (c !== undefined ? c : a) || 160, h = (d !== undefined ? d : b) || 160;
        return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
      };
    if (k === 'measureText') return () => ({ width: 40 });
    if (['fillStyle','strokeStyle','lineWidth','font','textAlign','textBaseline',
         'globalAlpha','shadowColor','shadowBlur','shadowOffsetY','lineCap',
         'imageSmoothingQuality'].includes(k)) return undefined;
    return (...a) => { drawCalls++; };
  },
  set() { return true; },
});

function makeCanvas() {
  return { width: 960, height: 600, style: {}, getContext: () => ctxStub,
           addEventListener() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 600 }) };
}

const listeners = {};
global.window = {
  devicePixelRatio: 1, innerWidth: 1280, innerHeight: 800,
  addEventListener(t, f) { (listeners[t] = listeners[t] || []).push(f); },
  AudioContext: null,
};
global.document = {
  getElementById: () => makeCanvas(),
  createElement: () => makeCanvas(),
};
global.addEventListener = window.addEventListener;
global.devicePixelRatio = 1;
global.requestAnimationFrame = () => 0;      // we drive the loop ourselves
global.performance = { now: () => 0 };
global.Image = class {
  constructor() { this.width = 200; this.height = 300; }
  set src(v) { this._s = v; setTimeout(() => this.onload && this.onload(), 0); }
  get src() { return this._s; }
};

const HERE = __dirname;
eval(fs.readFileSync(path.join(HERE, 'assets.js'), 'utf8'));

// game.js is strict, so its top-level declarations stay inside this eval.
// Append a live handle (getters, not snapshots) so the test can see them.
const EXPORTS = `;globalThis.__T = {
  get assetsReady(){return assetsReady}, Game, IMG, YARD, dayPlan, Keys,
  RATS, CHEESES, TRASH, STATION_SPOTS, SIT_SPOTS, TUNE };`;
eval(fs.readFileSync(path.join(HERE, 'game.js'), 'utf8') + EXPORTS);

const { Game, IMG, YARD, dayPlan, Keys, RATS, CHEESES, TRASH,
        STATION_SPOTS, SIT_SPOTS, TUNE } = globalThis.__T;

function down(code) { (listeners.keydown || []).forEach(f => f({ code, repeat: false, preventDefault() {} })); }
function keyup(code) { (listeners.keyup || []).forEach(f => f({ code })); }
// A real keyboard always releases. `key` is a tap; `hold` is for keys we keep down.
function key(code) { down(code); keyup(code); }
function hold(code) { down(code); }
function keyRepeat(code) { (listeners.keydown || []).forEach(f => f({ code, repeat: true, preventDefault() {} })); }
function blur() { (listeners.blur || []).forEach(f => f({})); }
const STEP = 1 / 120;
function run(seconds, held = []) {
  const n = Math.round(seconds / STEP);
  for (let i = 0; i < n; i++) {
    Game.update(STEP);
    Game.draw(ctxStub);
  }
}

const fail = [];
function check(cond, msg) { if (!cond) fail.push(msg); }

(async () => {
  await new Promise(r => setTimeout(r, 60));   // let stub images "load"
  check(globalThis.__T.assetsReady, 'assets never became ready');
  check(Object.keys(IMG.rats).length === 23, `expected 23 rat images, got ${Object.keys(IMG.rats).length}`);
  check(Object.keys(IMG.cheese).length === 8, 'expected 8 cheese images');
  check(Object.keys(IMG.trash).length === 5, 'expected 5 trash images');
  check(!!IMG.player, 'player image missing');

  // title renders
  run(0.5);
  check(Game.scene === 'title', 'should start on title');

  // start a run
  key('Enter');
  check(Game.scene === 'play', 'Enter should start play, got ' + Game.scene);
  check(Game.stations.length === 1, 'day 1 should have 1 station, got ' + Game.stations.length);

  // hold right+down and dash, make sure the player actually moves and stays in bounds
  const x0 = Game.player.x, y0 = Game.player.y;
  hold('KeyD'); hold('KeyS');
  run(0.6);
  check(Game.player.x > x0, 'player did not move right');
  check(Game.player.y > y0, 'player did not move down');
  hold('ShiftLeft'); run(0.3); keyup('ShiftLeft');
  run(6);
  check(Game.player.x <= YARD.x1 + 0.01 && Game.player.y <= YARD.y1 + 0.01, 'player escaped the yard');
  keyup('KeyD'); keyup('KeyS');

  // visitors should arrive and the player should be able to pick cheese up
  run(12);
  check(Game.spawned > 0, 'no visitors spawned in 12s');
  check(Game.spawned > 1 || Game.plan.visitors === 1,
        'only one visitor ever spawned — the spawn timer is stuck');

  // drive a whole day to completion by teleporting to serve everyone
  let guard = 0;
  while (Game.scene === 'play' && guard++ < 400) {
    const v = Game.visitors.find(v => v.state === 'wait');
    if (v && Game.player.carry.includes(v.want)) {
      Game.player.x = v.x; Game.player.y = v.y;
    } else if (Game.player.carry.length < Game.player.capacity) {
      const s = Game.stations.find(s => !Game.player.carry.includes(s.cid)) || Game.stations[0];
      Game.player.x = s.x; Game.player.y = s.y;
    }
    run(0.35);
  }
  check(Game.scene === 'dayend', 'day never ended, stuck in ' + Game.scene + ' after ' + guard + ' iters');
  check(Game.servedToday > 0, 'served nobody across a whole day');
  check(Object.keys(Game.met).length > 0, 'scrapbook stayed empty');

  // progress into the shop, buy something, start day 2
  run(0.3);                                   // screens ignore advance keys briefly
  key('Enter');
  check(Game.scene === 'shop', 'should reach shop, got ' + Game.scene);
  Game.crumbs = 5000;
  key('Digit1'); key('Digit2'); key('Digit3');
  check(Game.up.speed === 1, 'speed upgrade did not apply');
  check(Game.up.basket === 1, 'basket upgrade did not apply');
  check(Game.player.capacity === 2, 'capacity should follow basket upgrade');
  run(0.3);
  key('Enter');
  check(Game.scene === 'play', 'should start next day');
  check(Game.day === 2 || Game.result === 'fail', 'day should advance on a pass');

  // every cheese and every rat must actually become reachable within 20 days
  const seenCheese = new Set(), seenRat = new Set();
  for (let d = 1; d <= 20; d++) {
    const pl = dayPlan(d);
    const n = pl.cheeseKinds, off = d < 8 ? 0 : (d - 8) % (CHEESES.length - n + 1);
    const act = CHEESES.slice(off, off + n).map(c => c.id);
    act.forEach(c => seenCheese.add(c));
    RATS.filter(r => act.includes(r.c)).forEach(r => seenRat.add(r.k));
    check(RATS.some(r => act.includes(r.c)), `day ${d}: no rat wants any active cheese`);
  }
  check(seenCheese.size === 8, `only ${seenCheese.size}/8 cheeses ever appear`);
  check(seenRat.size === 23, `only ${seenRat.size}/23 rats ever become reachable`);

  // a pantry hands over exactly ONE cheese per approach, never a full basket
  Game.startDay();
  Game.up.basket = 2;                       // capacity 3
  Game.player.carry.length = 0;
  const st0 = Game.stations[0];
  Game.player.x = st0.x; Game.player.y = st0.y;
  run(1.2);
  check(Game.player.carry.length === 1,
        `standing on a pantry should yield 1 cheese, got ${Game.player.carry.length}`);
  check(st0.armed === false, 'pantry should be spent after handing one over');
  Game.player.x = 480; Game.player.y = 430; run(0.4);   // step away
  check(st0.armed === true, 'stepping away should re-arm the pantry');
  Game.player.x = st0.x; Game.player.y = st0.y; run(0.6);
  check(Game.player.carry.length === 2, 'returning should yield a second cheese');

  // discarding
  const before = Game.player.carry.length;
  Game.discard(0);
  check(Game.player.carry.length === before - 1, 'discard() should remove one cheese');
  key('KeyE');
  check(Game.player.carry.length === before - 2, 'E should discard a cheese');

  // the day ends once every guest has been dealt with, without waiting for dusk
  Game.startDay();
  let g2 = 0;
  while (Game.scene === 'play' && g2++ < 6000) {
    const v = Game.visitors.find(v => v.state === 'wait');
    if (!v) { Game.player.x = 480; Game.player.y = 430; run(0.2); continue; }
    if (Game.player.carry.includes(v.want)) {
      Game.player.x = v.x; Game.player.y = v.y; run(0.2); continue;
    }
    while (Game.player.carry.length) Game.discard(0);      // wrong cheese in hand
    const st = Game.stations.find(s => s.cid === v.want);
    if (!st) { run(0.2); continue; }
    if (!st.armed) { Game.player.x = 480; Game.player.y = 430; run(0.2); }
    Game.player.x = st.x; Game.player.y = st.y; run(0.2);
  }
  check(Game.scene === 'dayend', 'day should end after every guest is resolved');
  check(Game.servedToday === Game.plan.visitors,
        `an unhindered player should serve all ${Game.plan.visitors}, served ${Game.servedToday}`);
  check(Game.timeLeft > 0,
        'serving everyone should end the day early, not run out the daylight');

  // --- keyboard edge cases the adversarial review surfaced ---
  // 1. auto-repeat must not drive discrete actions
  Game.startDay();
  Game.scene = 'dayend'; Game.result = 'pass'; Game._lastScene = null;
  run(0.4);                                   // clear the scene-entry lockout
  key('Enter');
  check(Game.scene === 'shop', 'Enter at day end should reach the shop');
  keyRepeat('Enter'); keyRepeat('Enter');
  check(Game.scene === 'shop', 'auto-repeat must not skip past the shop');

  // 2. auto-repeat must not spend Crumbs in the shop
  Game.crumbs = 500; Game.up.speed = 0;
  run(0.4);
  key('Digit1');
  const afterOne = Game.crumbs;
  keyRepeat('Digit1'); keyRepeat('Digit1'); keyRepeat('Digit1');
  check(Game.crumbs === afterOne, 'held Digit1 bought extra upgrade levels');
  check(Game.up.speed === 1, `one press should buy one level, got ${Game.up.speed}`);

  // 3. a fast double-tap must not blow through a screen either
  Game.scene = 'dayend'; Game._lastScene = null; run(0.01);
  key('Enter'); key('Enter');
  check(Game.scene !== 'play', 'double-tapped Enter skipped a whole screen');

  // 4. a key still held across a tab switch must survive the blur
  Game.scene = 'play'; Game.startDay(); run(0.3);
  hold('KeyD');
  check(Keys.KeyD === true, 'keydown should set the key');
  blur();
  check(Keys.KeyD === false, 'blur should release held keys');
  keyRepeat('KeyD');                          // returning to the tab: repeats only
  check(Keys.KeyD === true,
        'a key held across a tab switch stayed dead — repeat did not re-set it');
  keyup('KeyD');

  // --- second-round review findings ---
  // no two pantries may be in pick range at once, or the wall steals cheese
  for (let d = 1; d <= 12; d++) {
    Game.day = d; Game.startDay();
    for (let i = 0; i < Game.stations.length; i++)
      for (let j = i + 1; j < Game.stations.length; j++) {
        const a = Game.stations[i], b = Game.stations[j];
        check(Math.hypot(a.x - b.x, a.y - b.y) > TUNE.pickRange * 2,
              `day ${d}: pantries ${i}/${j} are ${Math.hypot(a.x-b.x,a.y-b.y).toFixed(0)}px apart, within 2x pickRange`);
      }
  }

  // a Space pressed on a menu must not dash you across the yard on frame 1
  Game.day = 3; Game.scene = 'shop'; Game._lastScene = null; run(0.4);
  key('Space');                                   // advances into the day
  check(Game.scene === 'play', 'Space should start the day from the shop');
  const px0 = Game.player.x, py0 = Game.player.y;
  run(0.35);
  check(Math.hypot(Game.player.x - px0, Game.player.y - py0) < 3,
        'the day opened with an uncommanded dash');

  // a double-click on the day-end screen must not fall through into the shop
  Game.scene = 'dayend'; Game._lastScene = null; Game.result = 'pass'; run(0.4);
  Game.draw(ctxStub); Game.onClick(480, 300);
  check(Game.scene === 'shop', 'first click should reach the shop');
  Game.draw(ctxStub); Game.onClick(480, 300);
  check(Game.scene === 'shop', 'second rapid click fell through into the shop');

  // in the scrapbook only the Back button closes it
  Game.go('play'); run(0.3); key('KeyB');
  check(Game.scene === 'book', 'B should open the scrapbook');
  run(0.3);                                       // past the screen-change debounce
  Game.onClick(20, 20);
  check(Game.scene === 'book', 'a stray click should not dismiss the scrapbook');
  Game.onClick(Game.backBtn.x + 4, Game.backBtn.y + 4);
  check(Game.scene === 'play', 'Back should close the scrapbook');

  // discarding while stood on a pantry must not be undone next frame
  Game.startDay(); Game.up.basket = 1;
  const stD = Game.stations[0];
  Game.player.x = stD.x; Game.player.y = stD.y;
  run(0.5);
  check(Game.player.carry.length === 1, 'should have picked one cheese up');
  Game.discard(0);
  run(0.5);
  check(Game.player.carry.length === 0,
        'the pantry refilled a slot the player just emptied');

  // a full basket must not advertise itself as available
  Game.up.basket = 0;
  Game.player.carry = [Game.stations[0].cid];
  Game.player.x = Game.stations[0].x; Game.player.y = Game.stations[0].y;
  run(0.2);
  check(Game.stations[0].full === true, 'a full basket should mark the pantry full');
  check(Game.stations[0].glow === 0, 'a pantry you cannot use should not glow');

  // a lost keyup must not disable a discrete key forever
  Game.startDay();
  Game.player.carry = [Game.stations[0].cid, Game.stations[0].cid];
  down('KeyE');                                   // no keyup — dropped event
  const afterFirstE = Game.player.carry.length;
  down('KeyE');
  check(Game.player.carry.length < afterFirstE,
        'a lost keyup latched E off permanently');

  // a day must not drag on long after the daylight bar empties
  Game.day = 1; Game.startDay();
  let t2 = 0;
  while (Game.scene === 'play' && t2 < 200) { Game.update(1 / 120); t2 += 1 / 120; }
  check(t2 < Game.plan.dayLen + 12,
        `day ran ${t2.toFixed(1)}s against a ${Game.plan.dayLen}s day — it dragged past sunset`);

  // the light must not jump when a day ends — the card is drawn over the yard
  Game.day = 6; Game.startDay();
  let lastT = null;
  while (Game.scene === 'play') { Game.update(1 / 120); lastT = Game.dayT(); }
  const endT = Game.dayT();
  check(Math.abs(endT - lastT) < 0.02,
        `time of day jumped ${lastT.toFixed(2)} -> ${endT.toFixed(2)} when the day ended`);
  Game.go('shop');
  check(Math.abs(Game.dayT() - lastT) < 0.02, 'time of day jumped again in the shop');

  // the same rat must never be in the yard twice at once
  Game.startDay();
  let dupSeen = false;
  for (let i = 0; i < 3000 && !dupSeen; i++) {
    run(0.1);
    const ids = Game.visitors.map(v => v.idx);
    if (new Set(ids).size !== ids.length) dupSeen = true;
  }
  check(!dupSeen, 'the same rat appeared twice in the yard at once');

  // dropped litter must be visible before it can be swept up
  Game.startDay();
  Game.litter.length = 0;
  Game.dropTrash(500, 460);
  const L = Game.litter[0];
  check(!L.ready, 'litter should not be collectable the instant it lands');
  for (let k = 0; k < 40; k++) {
    Game.dropTrash(Game.stations[0].x, Game.stations[0].y);
    const t = Game.litter[Game.litter.length - 1];
    for (const st of Game.stations)
      check(Math.hypot(t.x - st.x, t.y - st.y) >= 60, 'a tip landed on a pantry table');
  }
  Game.litter.length = 1;
  Game.player.x = L.x; Game.player.y = L.y;
  run(0.5);
  check(Game.litter.length === 1, 'litter was absorbed before it could be seen');
  run(1.4);
  check(Game.litter.length === 0, 'settled litter should be collectable');

  // scrapbook opens and closes without exploding
  Game.startDay();
  key('KeyB'); run(0.3);
  check(Game.scene === 'book', 'B should open the scrapbook');
  check(!!Game.backBtn, 'scrapbook should draw a Back button');
  Game.onClick(Game.backBtn.x + 4, Game.backBtn.y + 4);
  check(Game.scene === 'play', 'clicking Back should return to play');
  // and the on-screen button must open it too, from every screen
  for (const sc of ['play', 'title', 'shop', 'dayend']) {
    Game.scene = sc; Game.draw(ctxStub);
    check(!!Game.bookBtn, `no scrapbook button drawn on ${sc}`);
    Game.onClick(Game.bookBtn.x + 4, Game.bookBtn.y + 4);
    check(Game.scene === 'book', `scrapbook button did not work on ${sc}`);
    Game.scene = sc;
  }
  Game.scene = 'play';

  // later-day sanity: the curve must stay inside the fixed spot tables
  for (const d of [1, 5, 10, 15, 20, 30]) {
    const p = dayPlan(d);
    check(p.cheeseKinds <= STATION_SPOTS.length, `day ${d}: ${p.cheeseKinds} cheeses > ${STATION_SPOTS.length} station spots`);
    check(p.maxAtOnce <= SIT_SPOTS.length, `day ${d}: too many simultaneous rats for the spot table`);
    check(p.gold <= p.visitors, `day ${d}: gold target ${p.gold} exceeds ${p.visitors} visitors — unreachable`);
    check(p.silver <= p.gold, `day ${d}: silver target above gold`);
    check(p.dayLen >= 40 && p.dayLen <= 140, `day ${d}: implausible day length ${p.dayLen}`);
    for (const k of ['visitors','maxAtOnce','patience','cheeseKinds','dayLen','gapMin','gapMax','gold','silver'])
      check(Number.isFinite(p[k]), `day ${d}: plan.${k} is ${p[k]} — not a finite number`);
    check(p.gapMax * p.visitors < p.dayLen * 2.2, `day ${d}: arrivals too sparse to fit the day`);
    check(p.patience > 5, `day ${d}: patience ${p.patience} too low to be fair`);
  }

  // every rat's favourite cheese must exist, and be reachable by some day
  for (const r of RATS) {
    check(CHEESES.some(c => c.id === r.c), `${r.n} wants unknown cheese ${r.c}`);
    check(!!window.ASSETS.rats[r.k], `${r.n} has no image for key ${r.k}`);
  }
  for (const c of CHEESES) check(!!window.ASSETS.cheese[c.id], `missing cheese asset ${c.id}`);
  for (const t of TRASH)   check(!!window.ASSETS.trash[t.id], `missing trash asset ${t.id}`);

  check(drawCalls > 1000, 'suspiciously few draw calls: ' + drawCalls);

  if (fail.length) {
    console.log('FAIL (' + fail.length + ')');
    fail.forEach(f => console.log('  ✗ ' + f));
    process.exit(1);
  }
  console.log('PASS — all smoke checks green (' + drawCalls.toLocaleString() + ' draw calls)');
})();
