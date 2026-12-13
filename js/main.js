// ─────────────────────────────────────────────────────────────
// App entry: screen scaling, menus, garage, shop, HUD, input and
// the main animation loop.
// ─────────────────────────────────────────────────────────────
import { W, H, CARS, LEVELS, UPGRADES, ITEMS, DAILY_REWARD } from './data.js';
import { Game } from './game.js';
import { audio } from './audio.js';
import { drawCar } from './render.js';
import { load, persist, resetSave } from './storage.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);

const save = load();
const STORY_COUNT = LEVELS.filter((l) => !l.endless).length;
const ENDLESS_INDEX = LEVELS.findIndex((l) => l.endless);

const stage = $('#stage');
const canvas = $('#game');
const ctx = canvas.getContext('2d');

const game = new Game(ctx, {
  onHit: () => {
    const h = $('#hudHearts');
    h.classList.remove('hit');
    void h.offsetWidth; // restart CSS animation
    h.classList.add('hit');
    if (save.vibrate && navigator.vibrate) navigator.vibrate(120);
  },
  onGameOver: handleGameOver,
  onComplete: handleComplete,
});
let banked = 0; // coins from the current run already added to the wallet

// ── responsive scaling ──────────────────────────────────────
function resize() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const scale = Math.min(vw / W, vh / H);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  stage.style.width = `${Math.floor(W * scale)}px`;
  stage.style.height = `${Math.floor(H * scale)}px`;
  stage.style.setProperty('--s', scale.toFixed(4));
  canvas.width = Math.round(W * scale * dpr);
  canvas.height = Math.round(H * scale * dpr);
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  game.view = scale * dpr;
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 200));
resize();

// ── screens ─────────────────────────────────────────────────
let current = null;
const MENU_SCREENS = ['scrMenu', 'scrLevels', 'scrGarage', 'scrShop', 'scrHelp'];

function show(id) {
  $$('.screen').forEach((s) => s.classList.remove('active'));
  current = id;
  if (!id) return;
  if (MENU_SCREENS.includes(id) && game.state !== 'demo') exitToDemo();
  const el = document.getElementById(id);
  el.classList.add('active');
  if (id === 'scrMenu') renderMenu();
  if (id === 'scrLevels') renderLevels();
  if (id === 'scrGarage') renderGarage();
  if (id === 'scrShop') renderShop();
  updateCoins();
}

function exitToDemo() {
  audio.stopEngine();
  audio.setMode('menu');
  $('#hud').classList.add('hidden');
  game.setDemo(Math.min(save.unlocked - 1, STORY_COUNT - 1));
}

function updateCoins() {
  $$('[data-coins]').forEach((el) => (el.textContent = save.coins.toLocaleString()));
}

function toast(msg, bad = false) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.toggle('bad', bad);
  t.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('show'), 1800);
}

const today = () => new Date().toLocaleDateString('en-CA');

function commit() {
  persist(save);
  updateCoins();
}

// ── menu ────────────────────────────────────────────────────
function nextLevelIndex() {
  return Math.min(save.unlocked - 1, STORY_COUNT - 1);
}

function renderMenu() {
  $('#menuBest').textContent = save.best.toLocaleString();
  const i = nextLevelIndex();
  $('#playLevel').textContent = `Level ${i + 1} · ${LEVELS[i].name}`;
  renderToggles();
  renderDaily();
}

function renderToggles() {
  $$('#btnMusic, [data-toggle="music"]').forEach((b) => b.classList.toggle('off', !save.music));
  $$('#btnSfx, [data-toggle="sfx"]').forEach((b) => b.classList.toggle('off', !save.sfx));
}

function renderDaily() {
  const claimed = save.lastDaily === today();
  const b1 = $('#btnDaily');
  const b2 = $('#btnDaily2');
  b1.disabled = claimed;
  b2.disabled = claimed;
  b1.textContent = claimed ? '✓ Daily reward claimed – back tomorrow' : `🎁 Claim daily reward (+${DAILY_REWARD})`;
  b2.textContent = claimed ? 'Claimed' : `+${DAILY_REWARD}`;
}

function claimDaily() {
  if (save.lastDaily === today()) return;
  save.lastDaily = today();
  save.coins += DAILY_REWARD;
  commit();
  audio.buy();
  toast(`+${DAILY_REWARD} coins! See you tomorrow`);
  renderDaily();
}

function toggle(kind) {
  if (kind === 'music') {
    save.music = !save.music;
    audio.setMusic(save.music);
  } else {
    save.sfx = !save.sfx;
    audio.setSfx(save.sfx);
  }
  persist(save);
  renderToggles();
}

// Animated car preview on the main menu
const menuCanvas = $('#menuCar');
const mctx = menuCanvas.getContext('2d');
function drawMenuCar(t) {
  const car = CARS.find((c) => c.id === save.car) || CARS[0];
  mctx.clearRect(0, 0, 200, 260);
  // glowing turntable
  const g = mctx.createRadialGradient(100, 150, 10, 100, 150, 95);
  g.addColorStop(0, car.color + '66');
  g.addColorStop(1, car.color + '00');
  mctx.fillStyle = g;
  mctx.fillRect(0, 0, 200, 260);
  mctx.save();
  mctx.strokeStyle = car.color;
  mctx.globalAlpha = 0.6;
  mctx.lineWidth = 2;
  mctx.beginPath();
  mctx.ellipse(100, 150, 80, 80, 0, t, t + Math.PI * 1.2);
  mctx.stroke();
  mctx.restore();
  mctx.save();
  mctx.translate(100, 140 + Math.sin(t * 2) * 4);
  mctx.scale(1.9, 1.9);
  drawCar(mctx, 0, 0, { w: 44, h: 82, color: car.color, accent: car.accent, style: car.style, angle: Math.sin(t * 1.3) * 0.12, t, night: true });
  mctx.restore();
}

// ── levels ──────────────────────────────────────────────────
function renderLevels() {
  const grid = $('#levelGrid');
  grid.innerHTML = '';
  LEVELS.forEach((lv, i) => {
    const endless = !!lv.endless;
    const locked = endless ? save.unlocked < 2 : i >= save.unlocked;
    const th = lv.theme || LEVELS[0].theme;
    const btn = document.createElement('button');
    btn.className = `level-card${locked ? ' locked' : ''}${endless ? ' wide' : ''}`;
    btn.style.animationDelay = `${i * 0.05}s`;
    btn.style.background = endless
      ? 'linear-gradient(135deg, #ff3fd2, #8b5cf6, #2de2ff, #ff9d00)'
      : `linear-gradient(160deg, ${th.bg}, ${th.road} 60%, ${th.edge})`;
    const s = save.stars[i] || 0;
    const stars = endless ? `Best: ${save.best.toLocaleString()}` : '★'.repeat(s) + `<i>${'★'.repeat(3 - s)}</i>`;
    btn.innerHTML = `<span class="num">${endless ? '∞' : i + 1}</span><b>${lv.name}</b><small>${endless ? lv.tagline : `${lv.distance} m · +${lv.reward} coins`}</small><span class="st">${stars}</span>`;
    btn.addEventListener('click', () => {
      if (locked) {
        audio.denied();
        toast(endless ? 'Finish Level 1 to unlock' : `Finish Level ${i} to unlock`, true);
        return;
      }
      startLevel(i);
    });
    grid.appendChild(btn);
  });
}

// ── garage ──────────────────────────────────────────────────
function renderGarage() {
  const list = $('#carList');
  list.innerHTML = '';
  CARS.forEach((car, i) => {
    const owned = save.cars.includes(car.id);
    const selected = save.car === car.id;
    const el = document.createElement('div');
    el.className = `car-card${selected ? ' selected' : ''}`;
    el.style.animationDelay = `${i * 0.05}s`;
    const pct = (v) => Math.round(Math.max(0.08, Math.min(1, v)) * 100);
    el.innerHTML = `
      <canvas width="72" height="108"></canvas>
      <div class="info">
        <b>${car.name}</b>
        <p>${car.desc}</p>
        <div class="stat"><span>Speed</span><div class="bar"><i style="width:${pct((car.speed - 0.9) / 0.35)}%"></i></div></div>
        <div class="stat"><span>Handling</span><div class="bar"><i style="width:${pct((car.handling - 0.8) / 0.6)}%"></i></div></div>
        <div class="stat"><span>Armor</span><div class="bar"><i style="width:${pct((car.armor + 1) / 3)}%"></i></div></div>
      </div>
      <button class="btn ${owned ? 'owned' : 'primary'}">${selected ? '✓ DRIVING' : owned ? 'SELECT' : `<span><i class="coin"></i>${car.price.toLocaleString()}</span>`}</button>`;
    const c = el.querySelector('canvas').getContext('2d');
    c.translate(36, 54);
    c.scale(1.1, 1.1);
    drawCar(c, 0, 0, { w: 44, h: 82, color: car.color, accent: car.accent, style: car.style, night: true });
    el.querySelector('button').addEventListener('click', () => {
      if (owned) {
        save.car = car.id;
        commit();
        renderGarage();
        return;
      }
      if (save.coins < car.price) {
        audio.denied();
        toast(`Need ${(car.price - save.coins).toLocaleString()} more coins`, true);
        return;
      }
      save.coins -= car.price;
      save.cars.push(car.id);
      save.car = car.id;
      commit();
      audio.buy();
      toast(`${car.name} unlocked!`);
      renderGarage();
    });
    list.appendChild(el);
  });
}

// ── shop ────────────────────────────────────────────────────
function renderShop() {
  const ul = $('#upgradeList');
  ul.innerHTML = '';
  UPGRADES.forEach((u) => {
    const lvl = save.upgrades[u.id];
    const max = lvl >= u.cost.length;
    const row = document.createElement('div');
    row.className = 'shop-row';
    const pips = u.cost.map((_, k) => `<i class="${k < lvl ? 'on' : ''}"></i>`).join('');
    row.innerHTML = `
      <div class="ico">${u.icon}</div>
      <div class="info"><b>${u.name}</b><small>${u.desc}</small><div class="pips">${pips}</div></div>
      <button class="btn ${max ? 'owned' : 'primary'}" ${max ? 'disabled' : ''}>${max ? 'MAX' : `<span><i class="coin"></i>${u.cost[lvl].toLocaleString()}</span>`}</button>`;
    row.querySelector('button').addEventListener('click', () => {
      if (max) return;
      const cost = u.cost[lvl];
      if (save.coins < cost) {
        audio.denied();
        toast(`Need ${(cost - save.coins).toLocaleString()} more coins`, true);
        return;
      }
      save.coins -= cost;
      save.upgrades[u.id]++;
      commit();
      audio.buy();
      toast(`${u.name} upgraded to level ${save.upgrades[u.id]}`);
      renderShop();
    });
    ul.appendChild(row);
  });

  const il = $('#itemList');
  il.innerHTML = '';
  ITEMS.forEach((it) => {
    const row = document.createElement('div');
    row.className = 'shop-row';
    row.innerHTML = `
      <div class="ico">${it.icon}</div>
      <div class="info"><b>${it.name} <span class="owned-count">×${save.items[it.id]}</span></b><small>${it.desc}</small></div>
      <button class="btn primary"><span><i class="coin"></i>${it.price}</span></button>`;
    row.querySelector('button').addEventListener('click', () => {
      if (save.coins < it.price) {
        audio.denied();
        toast(`Need ${it.price - save.coins} more coins`, true);
        return;
      }
      save.coins -= it.price;
      save.items[it.id]++;
      commit();
      audio.buy();
      toast(`Bought ${it.name}`);
      renderShop();
    });
    il.appendChild(row);
  });
  renderDaily();
}

// ── gameplay flow ───────────────────────────────────────────
function startLevel(i) {
  audio.init();
  const car = CARS.find((c) => c.id === save.car) || CARS[0];
  let headstart = false;
  if (save.items.headstart > 0) {
    save.items.headstart--;
    headstart = true;
  }
  save.runs++;
  persist(save);
  banked = 0;
  lastHud = {};
  show(null);
  $('#hud').classList.remove('hidden');
  const hint = $('#touchHint');
  hint.classList.remove('hidden');
  hint.style.animation = 'none';
  void hint.offsetWidth;
  hint.style.animation = '';
  $('#hudProgressWrap').classList.toggle('hidden', !!LEVELS[i].endless);
  audio.setMode('game');
  game.start(i, car, save, { headstart });
}

function bankRun(r) {
  save.coins += r.coins - banked;
  banked = r.coins;
  const isBest = r.score > save.best;
  if (isBest) save.best = r.score;
  return isBest;
}

function statsHtml(r, extra = '') {
  return `
    <div><small>Score</small><b>${r.score.toLocaleString()}</b></div>
    <div><small>Distance</small><b>${r.meters.toLocaleString()} m</b></div>
    <div><small>Coins</small><b><i class="coin"></i>${r.coins}</b></div>
    <div><small>Near misses</small><b>${r.nearMisses}</b></div>
    ${extra}`;
}

function handleGameOver(r) {
  const isBest = bankRun(r);
  commit();
  audio.setMode('menu');
  $('#overBest').classList.toggle('hidden', !isBest);
  $('#overStats').innerHTML = statsHtml(r, `<div class="wide"><small>Smashes</small><b>${r.smashes}</b></div>`);
  const canRevive = save.items.revive > 0 && !game.revived;
  $('#btnRevive').classList.toggle('hidden', !canRevive);
  $('#reviveCount').textContent = `(${save.items.revive} left)`;
  setTimeout(() => show('scrOver'), 200);
}

function handleComplete(r) {
  const lv = LEVELS[r.level];
  const firstClear = !save.stars[r.level];
  const reward = firstClear ? lv.reward : Math.floor(lv.reward / 4);
  bankRun(r);
  save.coins += reward;
  save.stars[r.level] = Math.max(save.stars[r.level] || 0, r.stars);
  save.unlocked = Math.min(STORY_COUNT, Math.max(save.unlocked, r.level + 2));
  commit();
  audio.setMode('menu');

  $('#completeStats').innerHTML = statsHtml(
    r,
    `<div class="wide"><small>${firstClear ? 'Level reward' : 'Replay bonus'}</small><b><i class="coin"></i>${reward}</b></div>`,
  );
  const next = r.level + 1 < STORY_COUNT ? r.level + 1 : ENDLESS_INDEX;
  $('#btnNext').textContent = next === ENDLESS_INDEX ? 'Endless mode ∞' : `Next: ${LEVELS[next].name} ▶`;
  $('#btnNext').onclick = () => startLevel(next);
  $('#btnReplay').onclick = () => startLevel(r.level);

  const stars = $$('#stars span');
  stars.forEach((s) => s.classList.remove('on'));
  show('scrComplete');
  stars.forEach((s, k) => {
    if (k < r.stars) setTimeout(() => { s.classList.add('on'); audio.star(k); }, 400 + k * 350);
  });
}

function pauseGame() {
  if (game.pause()) show('scrPause');
}

function resumeGame() {
  show(null);
  game.resume();
}

// ── HUD ─────────────────────────────────────────────────────
let lastHud = {};
const POWER_ICONS = { nitro: ['🔥', '#ff7a1a'], shield: ['🛡️', '#38bdf8'], magnet: ['🧲', '#f43f5e'] };

function updateHud() {
  const h = game.hud();
  if (h.score !== lastHud.score) $('#hudScore').textContent = h.score.toLocaleString();
  if (h.coins !== lastHud.coins) $('#hudCoins').textContent = h.coins;
  if (h.hearts !== lastHud.hearts || h.maxHearts !== lastHud.maxHearts) {
    let html = '';
    for (let i = 0; i < h.maxHearts; i++) html += `<span class="h ${i < h.hearts ? '' : 'lost'}">♥</span>`;
    $('#hudHearts').innerHTML = html;
  }
  const sub = h.endless ? `${h.meters.toLocaleString()} m · ${h.speed} km/h` : `${h.meters} / ${game.lv.distance} m · ${h.speed} km/h`;
  if (sub !== lastHud.sub) $('#hudSub').textContent = sub;
  if (!h.endless) $('#hudProgress').style.width = `${(h.progress * 100).toFixed(1)}%`;

  const ids = h.powers.map((p) => p.id).join();
  const wrap = $('#hudPowers');
  if (ids !== lastHud.ids) {
    wrap.innerHTML = h.powers.map((p) => `<div class="power" data-p="${p.id}" style="--c:${POWER_ICONS[p.id][1]}"><span>${POWER_ICONS[p.id][0]}</span></div>`).join('');
  }
  h.powers.forEach((p) => {
    const el = wrap.querySelector(`[data-p="${p.id}"]`);
    if (el) el.style.setProperty('--p', p.frac.toFixed(3));
  });
  lastHud = { ...h, sub, ids };
}

// ── input ───────────────────────────────────────────────────
function unlockAudio() {
  audio.musicOn = save.music;
  audio.sfxOn = save.sfx;
  audio.init();
  audio.startMusic();
}
document.addEventListener('pointerdown', unlockAudio);
document.addEventListener('keydown', unlockAudio);

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'arrowleft' || k === 'a') { game.move(-1); e.preventDefault(); }
  else if (k === 'arrowright' || k === 'd') { game.move(1); e.preventDefault(); }
  else if (k === 'p' || k === 'escape') {
    if (current === 'scrPause') resumeGame();
    else if (!current) pauseGame();
  } else if ((k === 'enter' || k === ' ') && current === 'scrMenu' && e.target.tagName !== 'BUTTON') {
    e.preventDefault();
    startLevel(nextLevelIndex());
  }
});

// Touch / mouse: tap a side of the screen, or swipe
let touch = null;
stage.addEventListener('pointerdown', (e) => {
  if (current || e.target.closest('button')) return;
  touch = { x: e.clientX, y: e.clientY, done: false };
});
stage.addEventListener('pointermove', (e) => {
  if (!touch || touch.done) return;
  const dx = e.clientX - touch.x;
  if (Math.abs(dx) > 30) {
    game.move(Math.sign(dx));
    touch.done = true;
  }
});
stage.addEventListener('pointerup', (e) => {
  if (!touch) return;
  if (!touch.done) {
    const r = stage.getBoundingClientRect();
    game.move(e.clientX - r.left < r.width / 2 ? -1 : 1);
  }
  touch = null;
});
stage.addEventListener('pointercancel', () => (touch = null));

document.addEventListener('visibilitychange', () => {
  if (document.hidden && !current) pauseGame();
});

// ── buttons ─────────────────────────────────────────────────
stage.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  audio.click();
  if (b.dataset.go) show(b.dataset.go);
  if (b.dataset.toggle) toggle(b.dataset.toggle);
});

$('#btnPlay').addEventListener('click', () => startLevel(nextLevelIndex()));
$('#btnMusic').addEventListener('click', () => toggle('music'));
$('#btnSfx').addEventListener('click', () => toggle('sfx'));
$('#btnDaily').addEventListener('click', claimDaily);
$('#btnDaily2').addEventListener('click', claimDaily);
$('#btnPause').addEventListener('click', pauseGame);
$('#btnResume').addEventListener('click', resumeGame);
$('#btnRestart').addEventListener('click', () => startLevel(game.levelIndex));
$('#btnQuit').addEventListener('click', () => show('scrMenu'));
$('#btnRetry').addEventListener('click', () => startLevel(game.levelIndex));
$('#btnRevive').addEventListener('click', () => {
  if (save.items.revive <= 0) return;
  save.items.revive--;
  commit();
  show(null);
  audio.setMode('game');
  game.revive();
});
$('#btnReset').addEventListener('click', () => {
  if (confirm('Erase all coins, cars and progress?')) {
    resetSave();
    location.reload();
  }
});

// ── main loop ───────────────────────────────────────────────
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.update(dt);
  game.draw();
  if (game.state !== 'demo') updateHud();
  if (current === 'scrMenu') drawMenuCar(now / 1000);
  requestAnimationFrame(frame);
}

exitToDemo();
show('scrMenu');
requestAnimationFrame(frame);
