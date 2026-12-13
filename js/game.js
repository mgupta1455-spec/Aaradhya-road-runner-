// ─────────────────────────────────────────────────────────────
// Core game: world simulation (update) and drawing (draw).
// States: demo → countdown → running ⇄ paused → crashing / finishing
// ─────────────────────────────────────────────────────────────
import { W, H, ROAD_X, ROAD_W, LANES, LANE_W, laneX, PX_PER_M, LEVELS, upgradeStats } from './data.js';
import { drawCar, drawVehicle, drawPickup, drawObstacle, drawScenery, rr } from './render.js';
import { audio } from './audio.js';

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

const TRAFFIC_COLORS = ['#e2e8f0', '#ef4444', '#3b82f6', '#10b981', '#f97316', '#a855f7', '#64748b', '#ec4899', '#14b8a6'];

const VEHICLES = {
  sedan:  { w: 42, h: 78,  frac: [0.45, 0.65], weight: 48 },
  taxi:   { w: 42, h: 78,  frac: [0.5, 0.65],  weight: 10, color: '#facc15' },
  van:    { w: 48, h: 96,  frac: [0.4, 0.55],  weight: 15 },
  truck:  { w: 52, h: 150, frac: [0.3, 0.42],  weight: 12 },
  bike:   { w: 22, h: 52,  frac: [0.55, 0.72], weight: 9 },
  police: { w: 42, h: 80,  frac: [0.7, 0.8],   weight: 6, color: '#1e293b', minLevel: 1 },
};
const OBSTACLES = { cone: { w: 26, h: 26 }, oil: { w: 56, h: 42 }, barrier: { w: 64, h: 22 } };
const PLAYER_SIZE = { coupe: [44, 82], racer: [42, 86], buggy: [46, 74], super: [44, 84], truck: [48, 90], hyper: [44, 86] };
const STORY_THEMES = LEVELS.filter((l) => !l.endless).map((l) => l.theme);

export class Game {
  constructor(ctx, hooks) {
    this.ctx = ctx;
    this.hooks = hooks; // { onHit, onGameOver, onComplete, onZone }
    this.view = 1;      // canvas scale, set by main.js
    this.setDemo(0);
  }

  // ── setup ──────────────────────────────────────────────────
  resetWorld() {
    this.entities = [];
    this.particles = [];
    this.popups = [];
    this.scenery = [];
    this.weather = [];
    this.roadOffset = 0;
    this.time = 0;
    this.shake = 0;
    this.flash = 0;
    this.flashColor = '255,255,255';
    this.spawnT = 1.2;
    this.coinT = 1.8;
    this.pickupT = rand(6, 9);
    this.sceneryAcc = 0;
    this.exhaustT = 0;
    for (let y = -80; y < H + 80; y += 70) this.addScenery(y);
    this.initWeather();
  }

  setDemo(levelIndex) {
    this.state = 'demo';
    this.levelIndex = levelIndex;
    this.lv = LEVELS[levelIndex];
    this.theme = this.lv.theme || STORY_THEMES[0];
    this.resetWorld();
    this.speed = 300;
    this.player = null;
  }

  start(levelIndex, car, save, opts = {}) {
    this.levelIndex = levelIndex;
    this.lv = LEVELS[levelIndex];
    this.zone = 0;
    this.theme = this.lv.theme || STORY_THEMES[0];
    this.resetWorld();
    this.car = car;
    const st = upgradeStats(save.upgrades);
    this.durations = { magnet: st.magnet, shield: st.shield, nitro: st.nitro };
    this.coinMult = st.coinMult;
    this.maxHearts = 3 + car.armor;
    this.hearts = this.maxHearts;
    this.heartsLost = 0;
    const [pw, ph] = PLAYER_SIZE[car.style] || [44, 82];
    this.player = { lane: 1, x: laneX(1), y: H - 150, w: pw, h: ph, angle: 0, invuln: 0, spin: 0 };
    this.speed = 0;
    this.distance = 0;
    this.score = 0;
    this.coinsRun = 0;
    this.nearMisses = 0;
    this.smashes = 0;
    this.power = { magnet: 0, shield: 0, nitro: 0 };
    this.slow = 0;
    this.revived = false;
    this.headstart = !!opts.headstart;
    this.target = this.lv.endless ? Infinity : this.lv.distance * PX_PER_M;
    this.countdown = 3;
    this.lastCount = 4;
    this.state = 'countdown';
    audio.startEngine();
  }

  // ── input ─────────────────────────────────────────────────
  move(dir) {
    if (this.state !== 'running' || !this.player) return;
    const p = this.player;
    const next = clamp(p.lane + dir, 0, LANES - 1);
    if (next !== p.lane) {
      p.lane = next;
      audio.lane();
    }
  }

  pause() {
    if (this.state === 'running' || this.state === 'countdown') {
      this.prevState = this.state;
      this.state = 'paused';
      audio.muteEngine(true);
      return true;
    }
    return false;
  }

  resume() {
    if (this.state === 'paused') {
      this.state = this.prevState;
      audio.muteEngine(false);
    }
  }

  revive() {
    this.revived = true;
    this.hearts = 1;
    const p = this.player;
    p.invuln = 3;
    p.spin = 0;
    p.angle = 0;
    // clear traffic around the player
    this.entities = this.entities.filter((e) => e.kind === 'pickup' || e.y < p.y - 450);
    this.speed = this.lv.speed[0] * 0.6;
    this.state = 'running';
    audio.startEngine();
    audio.powerup();
    this.popup('SECOND CHANCE!', p.x, p.y - 80, '#ff5fa2', 26);
    this.burst(p.x, p.y, ['#ff5fa2', '#ffffff'], 30, 'star');
  }

  // ── helpers ───────────────────────────────────────────────
  get progress() {
    return this.lv.endless ? 0 : clamp(this.distance / this.target, 0, 1);
  }

  get meters() {
    return Math.floor(this.distance / PX_PER_M);
  }

  popup(text, x, y, color = '#fff', size = 20) {
    this.popups.push({ text, x, y, color, size, life: 1.1, max: 1.1 });
  }

  addParticle(o) {
    if (this.particles.length > 450) return;
    this.particles.push({ vx: 0, vy: 0, size: 3, grav: 0, ground: true, rot: 0, vr: 0, ...o, max: o.life });
  }

  burst(x, y, colors, n, type = 'spark', spd = 260) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = rand(0.3, 1) * spd;
      this.addParticle({ type, x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.4, 0.9), size: rand(2, 5), color: pick(colors), vr: rand(-10, 10) });
    }
  }

  explode(x, y, big = false) {
    this.burst(x, y, ['#ffd23f', '#ff7a1a', '#ffffff'], big ? 50 : 26, 'spark', big ? 380 : 260);
    for (let i = 0; i < (big ? 18 : 9); i++) {
      this.addParticle({ type: 'fire', x: x + rand(-14, 14), y: y + rand(-14, 14), vx: rand(-40, 40), vy: rand(-60, 20), life: rand(0.4, 0.8), size: rand(10, big ? 26 : 18), color: '#ff7a1a' });
    }
    for (let i = 0; i < (big ? 14 : 6); i++) {
      this.addParticle({ type: 'smoke', x: x + rand(-10, 10), y: y + rand(-10, 10), vx: rand(-30, 30), vy: rand(-50, -10), life: rand(0.8, 1.5), size: rand(10, 20), color: '#444' });
    }
    this.addParticle({ type: 'ring', x, y, life: 0.45, size: 10, color: '#ffffff' });
  }

  // ── spawning ──────────────────────────────────────────────
  laneOpenAtTop(lane, margin = 170) {
    return !this.entities.some((e) => e.kind !== 'pickup' && e.lane === lane && e.y - e.h / 2 < margin);
  }

  spawnTraffic() {
    const lv = this.lv;
    const free = [0, 1, 2, 3].filter((l) => this.laneOpenAtTop(l));
    if (free.length <= 1) return; // always keep at least one lane open
    const lane = pick(free);

    if (lv.obstacles.length && Math.random() < 0.17) {
      const type = pick(lv.obstacles);
      const o = OBSTACLES[type];
      this.entities.push({ kind: 'obstacle', type, lane, x: laneX(lane), y: -40, w: o.w, h: o.h, speed: 0, rot: rand(0, 6) });
      return;
    }

    const pool = Object.entries(VEHICLES).filter(([, v]) => !v.minLevel || this.levelIndex >= v.minLevel);
    let r = Math.random() * pool.reduce((s, [, v]) => s + v.weight, 0);
    let type = pool[0][0];
    for (const [k, v] of pool) {
      r -= v.weight;
      if (r <= 0) { type = k; break; }
    }
    const v = VEHICLES[type];
    const base = Math.max(this.lv.speed[0], this.speed * 0.85);
    this.entities.push({
      kind: 'vehicle', type, lane, x: laneX(lane), targetX: laneX(lane), y: -v.h / 2 - 10, w: v.w, h: v.h,
      speed: base * rand(v.frac[0], v.frac[1]),
      color: v.color || pick(TRAFFIC_COLORS),
      changer: type !== 'truck' && Math.random() < this.laneChangeChance(),
      blink: 0, passed: false, brake: false, angle: 0,
    });
  }

  laneChangeChance() {
    return this.lv.endless ? Math.min(0.5, 0.1 + this.meters / 8000) : this.lv.laneChange;
  }

  spawnCoins() {
    const free = [0, 1, 2, 3].filter((l) => this.laneOpenAtTop(l, 60));
    if (!free.length) return;
    let lane = pick(free);
    const n = Math.floor(rand(5, 9));
    const wave = Math.random() < 0.35; // zig-zag pattern
    for (let i = 0; i < n; i++) {
      let x = laneX(lane);
      if (wave) x = laneX(lane) + Math.sin(i * 0.8) * LANE_W * 0.9;
      x = clamp(x, ROAD_X + 16, ROAD_X + ROAD_W - 16);
      this.entities.push({ kind: 'pickup', type: 'coin', lane, x, y: -30 - i * 50, w: 26, h: 26, speed: 0, phase: i * 0.5 });
    }
  }

  spawnPowerup() {
    const free = [0, 1, 2, 3].filter((l) => this.laneOpenAtTop(l, 80));
    if (!free.length) return;
    const lane = pick(free);
    const opts = ['nitro', 'nitro', 'shield', 'shield', 'magnet', 'magnet'];
    if (this.hearts < this.maxHearts) opts.push('heart');
    this.entities.push({ kind: 'pickup', type: pick(opts), lane, x: laneX(lane), y: -40, w: 36, h: 36, speed: 0, phase: rand(0, 6) });
  }

  addScenery(y) {
    for (const side of [0, 1]) {
      if (Math.random() < 0.3) continue;
      const x = side === 0 ? rand(10, ROAD_X - 22) : rand(ROAD_X + ROAD_W + 22, W - 10);
      this.scenery.push({ type: this.theme.scenery, x, y: y + rand(-20, 20), variant: Math.floor(rand(0, 12)), scale: rand(0.8, 1.15) });
    }
  }

  initWeather() {
    this.weather = [];
    const wtype = this.theme.weather;
    const n = wtype === 'snow' ? 70 : wtype === 'rain' ? 80 : wtype === 'embers' ? 45 : 0;
    for (let i = 0; i < n; i++) {
      this.weather.push({ x: rand(0, W), y: rand(0, H), r: rand(1, 3.2), v: rand(0.6, 1.2), ph: rand(0, 6) });
    }
  }

  // ── update ────────────────────────────────────────────────
  update(dt) {
    if (this.state === 'paused') return;
    this.time += dt;
    const lv = this.lv;
    const p = this.player;

    if (this.state === 'demo') {
      this.speed = 300;
      this.spawnT -= dt;
      if (this.spawnT <= 0) { this.spawnTraffic(); this.spawnT = rand(0.7, 1.3); }
    }

    if (this.state === 'countdown') {
      this.countdown -= dt;
      const n = Math.ceil(this.countdown);
      if (n !== this.lastCount && n > 0) { this.lastCount = n; audio.beep(false); }
      if (this.countdown <= 0) {
        this.state = 'running';
        audio.beep(true);
        this.speed = lv.speed[0] * 0.5;
        if (this.headstart) {
          this.power.nitro = 4;
          audio.nitro();
          this.popup('HEAD START!', p.x, p.y - 90, '#ff7a1a', 26);
        }
      }
    }

    if (this.state === 'running') this.updateRunning(dt);

    if (this.state === 'crashing') {
      this.crashT -= dt;
      this.speed = Math.max(0, this.speed - 600 * dt);
      p.angle += p.spin * dt;
      p.spin *= 0.96;
      if (Math.random() < 0.5) this.addParticle({ type: 'smoke', x: p.x + rand(-10, 10), y: p.y, vx: rand(-20, 20), vy: rand(-80, -30), life: 1.2, size: rand(10, 18), color: '#333', ground: false });
      if (this.crashT <= 0) {
        this.state = 'over';
        audio.stopEngine();
        audio.gameOver();
        this.hooks.onGameOver(this.result());
      }
    }

    if (this.state === 'finishing') {
      this.finishT += dt;
      p.y -= (200 + this.finishT * 700) * dt;
      p.x += (laneX(p.lane) - p.x) * Math.min(1, dt * 8);
      if (Math.random() < 0.6) this.burst(rand(0, W), rand(-20, H * 0.3), ['#ff3fd2', '#2de2ff', '#ffe066', '#7cff6b', '#ffffff'], 2, 'confetti', 120);
      this.spawnExhaust(dt, true);
      if (this.finishT > 2.2 && !this.finishedCalled) {
        this.finishedCalled = true;
        audio.stopEngine();
        this.hooks.onComplete(this.result());
      }
    }

    // world scroll
    const scroll = this.speed * dt;
    this.roadOffset = (this.roadOffset + scroll) % 240; // 240 = common multiple of all stripe sizes
    this.sceneryAcc += scroll;
    while (this.sceneryAcc > 70) { this.sceneryAcc -= 70; this.addScenery(-70); }
    for (const s of this.scenery) s.y += scroll;
    this.scenery = this.scenery.filter((s) => s.y < H + 80);

    this.updateEntities(dt);
    this.updateParticles(dt);
    this.updateWeather(dt);

    for (const pp of this.popups) { pp.life -= dt; pp.y -= 50 * dt; }
    this.popups = this.popups.filter((pp) => pp.life > 0);
    this.shake = Math.max(0, this.shake - dt * 40);
    this.flash = Math.max(0, this.flash - dt * 2.5);

    if (p && this.state !== 'demo') {
      const top = this.lv.endless ? lv.speed[1] : lv.speed[1] * 1.6;
      audio.setEngine(clamp(this.speed / top, 0, 1));
    }
  }

  updateRunning(dt) {
    const lv = this.lv;
    const p = this.player;
    const meters = this.meters;

    // speed ramps up through the level
    let base;
    let density;
    if (lv.endless) {
      base = Math.min(lv.speed[1], lv.speed[0] + meters * 0.07);
      density = Math.min(2.4, lv.density + meters / 2500);
      const zone = Math.floor(meters / 800) % STORY_THEMES.length;
      if (zone !== this.zone) {
        this.zone = zone;
        this.theme = STORY_THEMES[zone];
        this.initWeather();
        this.flash = 0.8;
        this.flashColor = '255,255,255';
        this.popup(`ZONE: ${LEVELS[zone].name.toUpperCase()}`, W / 2, H * 0.35, '#ffffff', 24);
        audio.powerup();
      }
    } else {
      base = lerp(lv.speed[0], lv.speed[1], this.progress);
      density = lv.density * (1 + this.progress * 0.25);
    }
    base *= this.car.speed;
    const target = base * (this.power.nitro > 0 ? 1.6 : 1) * (this.slow > 0 ? 0.55 : 1);
    this.speed += (target - this.speed) * Math.min(1, dt * 2.5);
    this.distance += this.speed * dt;

    const mult = this.car.speed * (1 + this.levelIndex * 0.15) * (this.power.nitro > 0 ? 2 : 1);
    this.score += (this.speed * dt / PX_PER_M) * mult;

    // player steering + tilt animation
    const tx = laneX(p.lane);
    p.x += (tx - p.x) * Math.min(1, dt * 11 * this.car.handling);
    const tilt = clamp((tx - p.x) * 0.006, -0.32, 0.32);
    if (p.spin !== 0) {
      p.angle += p.spin * dt;
      p.spin *= Math.pow(0.02, dt);
      if (Math.abs(p.spin) < 0.4) { p.spin = 0; }
    } else {
      p.angle += (tilt - p.angle) * Math.min(1, dt * 14);
    }
    p.invuln = Math.max(0, p.invuln - dt);
    this.slow = Math.max(0, this.slow - dt);

    // power-up timers
    for (const k of ['magnet', 'shield', 'nitro']) {
      if (this.power[k] > 0) {
        this.power[k] -= dt;
        if (this.power[k] <= 0) { this.power[k] = 0; this.popup(`${k.toUpperCase()} OFF`, p.x, p.y - 70, '#94a3b8', 14); }
      }
    }

    // spawns
    this.spawnT -= dt;
    if (this.spawnT <= 0) { this.spawnTraffic(); this.spawnT = rand(0.55, 1.15) / density; }
    this.coinT -= dt;
    if (this.coinT <= 0) { this.spawnCoins(); this.coinT = rand(2.2, 3.6); }
    this.pickupT -= dt;
    if (this.pickupT <= 0) { this.spawnPowerup(); this.pickupT = rand(8, 13); }

    this.spawnExhaust(dt, false);
    if (this.power.nitro > 0 && Math.random() < 0.5) {
      this.addParticle({ type: 'line', x: rand(0, W), y: -40, vx: 0, vy: 1400, life: 0.5, size: rand(30, 80), color: '#ffffff', ground: false });
    }

    this.checkCollisions();

    // finish line reached
    if (!lv.endless && this.distance >= this.target) {
      this.state = 'finishing';
      this.finishT = 0;
      this.finishedCalled = false;
      p.angle = 0;
      audio.levelComplete();
      this.burst(p.x, p.y - 40, ['#ff3fd2', '#2de2ff', '#ffe066', '#7cff6b'], 60, 'confetti', 380);
      this.popup('FINISH!', W / 2, H * 0.4, '#ffe066', 40);
    }
  }

  spawnExhaust(dt, boost) {
    const p = this.player;
    this.exhaustT -= dt;
    if (this.exhaustT > 0) return;
    this.exhaustT = 0.035;
    const nitro = boost || this.power.nitro > 0;
    for (const sx of [-1, 1]) {
      const x = p.x + sx * p.w * 0.22 + Math.sin(p.angle) * -p.h * 0.5;
      const y = p.y + p.h * 0.5;
      if (nitro) {
        this.addParticle({ type: 'fire', x, y, vx: rand(-15, 15), vy: rand(120, 220), life: rand(0.15, 0.3), size: rand(7, 12), color: Math.random() < 0.5 ? '#38bdf8' : '#ff7a1a', ground: false });
      } else if (Math.random() < 0.45) {
        this.addParticle({ type: 'smoke', x, y, vx: rand(-10, 10), vy: rand(10, 40), life: rand(0.3, 0.6), size: rand(3, 6), color: this.theme.night ? '#6b7280' : '#d1d5db' });
      }
    }
  }

  updateEntities(dt) {
    const p = this.player;
    const S = this.speed;

    // traffic: queue behind slower cars in the same lane, occasionally change lanes
    const vehicles = this.entities.filter((e) => e.kind === 'vehicle');
    for (const e of vehicles) e.brake = false;
    for (const a of vehicles) {
      for (const b of vehicles) {
        if (a === b || a.lane !== b.lane) continue;
        // b is ahead of a (smaller y) and too close
        if (b.y < a.y && a.y - a.h / 2 - (b.y + b.h / 2) < 30 && a.speed > b.speed) {
          a.speed = b.speed;
          a.brake = true;
        }
      }
    }

    for (const e of this.entities) {
      e.y += (S - e.speed) * dt;

      if (e.kind === 'vehicle' && this.state !== 'demo') {
        if (e.changer && e.blink <= 0 && e.y > 40 && e.y < H * 0.4 && Math.random() < dt * 0.9) {
          const dir = pick([-1, 1]);
          const nl = e.lane + dir;
          if (nl >= 0 && nl < LANES) {
            const clear = !this.entities.some((o) => o !== e && o.kind !== 'pickup' && o.lane === nl && Math.abs(o.y - e.y) < (o.h + e.h) / 2 + 50);
            if (clear) { e.blink = 0.7; e.nextLane = nl; e.blinkDir = dir; e.changer = false; }
          }
        }
        if (e.blink > 0) {
          e.blink -= dt;
          if (e.blink <= 0 && e.nextLane !== undefined) {
            e.lane = e.nextLane;
            e.targetX = laneX(e.lane);
            e.nextLane = undefined;
            e.blink = -0.01;
          }
        }
        const dx = e.targetX - e.x;
        e.x += dx * Math.min(1, dt * 3);
        e.angle = clamp(dx * 0.008, -0.25, 0.25);
      }

      if (e.kind === 'obstacle' && e.type === 'oil') e.rot += dt * 0.2;

      // coin magnet
      if (e.kind === 'pickup' && e.type === 'coin' && this.power.magnet > 0 && p && this.state === 'running') {
        const dx = p.x - e.x;
        const dy = p.y - e.y;
        const d = Math.hypot(dx, dy);
        if (d < 240) {
          const pull = 900 * dt / Math.max(d, 1);
          e.x += dx * Math.min(1, pull);
          e.y += dy * Math.min(1, pull);
        }
      }

      // near miss detection
      if (e.kind === 'vehicle' && !e.passed && p && this.state === 'running' && e.y - e.h / 2 > p.y + p.h / 2) {
        e.passed = true;
        const gap = Math.abs(e.x - p.x);
        if (gap < LANE_W * 1.15 && gap > (e.w + p.w) / 2) {
          this.nearMisses++;
          const bonus = 25 * (1 + this.levelIndex);
          this.score += bonus;
          this.popup(`NEAR MISS +${bonus}`, p.x, p.y - 60, '#2de2ff', 16);
          audio.nearMiss();
        }
      }
    }

    this.entities = this.entities.filter((e) => !e.dead && e.y < H + 200 && e.y > -600);
  }

  checkCollisions() {
    const p = this.player;
    const px1 = p.x - p.w / 2 + 6;
    const px2 = p.x + p.w / 2 - 6;
    const py1 = p.y - p.h / 2 + 8;
    const py2 = p.y + p.h / 2 - 6;

    for (const e of this.entities) {
      if (e.dead) continue;
      const pad = e.kind === 'pickup' ? -8 : 4;
      const ex1 = e.x - e.w / 2 + pad;
      const ex2 = e.x + e.w / 2 - pad;
      const ey1 = e.y - e.h / 2 + pad;
      const ey2 = e.y + e.h / 2 - pad;
      if (px2 < ex1 || px1 > ex2 || py2 < ey1 || py1 > ey2) continue;

      if (e.kind === 'pickup') { this.collect(e); continue; }

      if (e.kind === 'obstacle' && e.type === 'oil') {
        if (e.hit) continue;
        e.hit = true;
        if (this.power.nitro > 0 || this.power.shield > 0) continue;
        const dir = p.lane === 0 ? 1 : p.lane === LANES - 1 ? -1 : pick([-1, 1]);
        p.lane += dir;
        p.spin = dir * 14;
        this.slow = 0.6;
        this.shake = 6;
        audio.skid();
        this.popup('SLIPPERY!', p.x, p.y - 70, '#a78bfa', 18);
        continue;
      }

      // solid hit
      if (this.power.nitro > 0 || this.power.shield > 0) {
        e.dead = true;
        this.smashes++;
        const bonus = 100;
        this.score += bonus;
        this.explode(e.x, e.y);
        this.shake = 8;
        audio.smash();
        this.popup(`SMASH +${bonus}`, e.x, e.y - 30, '#ffd23f', 20);
        continue;
      }
      if (p.invuln > 0) continue;
      e.dead = true;
      this.hit(e);
      if (this.state !== 'running') return;
    }
  }

  collect(e) {
    const p = this.player;
    e.dead = true;
    switch (e.type) {
      case 'coin':
        this.coinsRun += this.coinMult;
        this.score += 10;
        audio.coin();
        this.burst(e.x, e.y, ['#ffd23f', '#fff7c2'], 6, 'star', 120);
        break;
      case 'nitro':
        this.power.nitro = this.durations.nitro;
        audio.nitro();
        this.shake = 5;
        this.popup('NITRO!', p.x, p.y - 80, '#ff7a1a', 26);
        this.flash = 0.5;
        this.flashColor = '255,140,40';
        break;
      case 'shield':
        this.power.shield = this.durations.shield;
        audio.shield();
        this.popup('SHIELD!', p.x, p.y - 80, '#38bdf8', 26);
        break;
      case 'magnet':
        this.power.magnet = this.durations.magnet;
        audio.powerup();
        this.popup('MAGNET!', p.x, p.y - 80, '#f43f5e', 26);
        break;
      case 'heart':
        this.hearts = Math.min(this.maxHearts, this.hearts + 1);
        audio.heart();
        this.popup('+1 HEART', p.x, p.y - 80, '#ff5fa2', 24);
        break;
    }
    if (e.type !== 'coin') this.burst(e.x, e.y, ['#ffffff', '#ffe066'], 20, 'star', 220);
  }

  hit(e) {
    const p = this.player;
    this.hearts--;
    this.heartsLost++;
    this.explode((p.x + e.x) / 2, (p.y + e.y) / 2, this.hearts <= 0);
    this.shake = 16;
    this.flash = 0.7;
    this.flashColor = '255,60,60';
    audio.crash();
    this.hooks.onHit && this.hooks.onHit();
    if (this.hearts <= 0) {
      this.state = 'crashing';
      this.crashT = 1.6;
      p.spin = (Math.random() < 0.5 ? -1 : 1) * 10;
      this.power = { magnet: 0, shield: 0, nitro: 0 };
      return;
    }
    p.invuln = 1.8;
    this.slow = 1.0;
    p.spin = (e.x < p.x ? 1 : -1) * 8;
    this.popup('-1 ♥', p.x, p.y - 70, '#ff4d6d', 24);
  }

  updateParticles(dt) {
    const S = this.speed;
    for (const q of this.particles) {
      q.life -= dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt + (q.ground ? S * dt : 0);
      q.vy += q.grav * dt;
      q.vx *= 0.97;
      if (q.type !== 'line') q.vy *= 0.97;
      q.rot += q.vr * dt;
      if (q.type === 'confetti') q.vy += 200 * dt;
    }
    this.particles = this.particles.filter((q) => q.life > 0);
  }

  updateWeather(dt) {
    const S = this.speed;
    const wt = this.theme.weather;
    for (const f of this.weather) {
      if (wt === 'snow') {
        f.y += (60 * f.v + S * 0.35) * dt;
        f.x += Math.sin(this.time * 2 + f.ph) * 20 * dt;
      } else if (wt === 'rain') {
        f.y += (700 * f.v + S * 0.5) * dt;
        f.x -= 60 * dt;
      } else if (wt === 'embers') {
        f.y += (S * 0.25 - 80 * f.v) * dt;
        f.x += Math.sin(this.time * 3 + f.ph) * 30 * dt;
      }
      if (f.y > H + 10) { f.y = -10; f.x = rand(0, W); }
      if (f.y < -10) { f.y = H + 10; f.x = rand(0, W); }
      if (f.x < -10) f.x = W + 10;
      if (f.x > W + 10) f.x = -10;
    }
  }

  result() {
    const stars = this.heartsLost === 0 ? 3 : this.heartsLost === 1 ? 2 : 1;
    return {
      level: this.levelIndex,
      score: Math.floor(this.score),
      coins: Math.floor(this.coinsRun),
      meters: this.meters,
      nearMisses: this.nearMisses,
      smashes: this.smashes,
      stars,
      endless: !!this.lv.endless,
    };
  }

  hud() {
    const powers = [];
    for (const k of ['nitro', 'shield', 'magnet']) {
      if (this.power[k] > 0) powers.push({ id: k, frac: this.power[k] / this.durations[k] });
    }
    return {
      score: Math.floor(this.score),
      coins: Math.floor(this.coinsRun),
      hearts: this.hearts,
      maxHearts: this.maxHearts,
      progress: this.progress,
      meters: this.meters,
      endless: !!this.lv.endless,
      powers,
      speed: Math.round(this.speed / 4), // displayed as km/h-ish
    };
  }

  // ── drawing ───────────────────────────────────────────────
  draw() {
    const ctx = this.ctx;
    const th = this.theme;
    const t = this.time;
    ctx.setTransform(this.view, 0, 0, this.view, 0, 0);
    ctx.save();
    if (this.shake > 0) ctx.translate(rand(-1, 1) * this.shake, rand(-1, 1) * this.shake);

    // ground
    ctx.fillStyle = th.bg;
    ctx.fillRect(-20, -20, W + 40, H + 40);
    ctx.fillStyle = th.ground2;
    for (let y = (this.roadOffset % 40) - 40; y < H + 40; y += 40) {
      ctx.fillRect(-20, y, ROAD_X + 20, 20);
      ctx.fillRect(ROAD_X + ROAD_W, y, W - ROAD_X - ROAD_W + 20, 20);
    }

    for (const s of this.scenery) drawScenery(ctx, s, t);

    // road
    const rg = ctx.createLinearGradient(ROAD_X, 0, ROAD_X + ROAD_W, 0);
    rg.addColorStop(0, 'rgba(0,0,0,0.25)');
    rg.addColorStop(0.1, 'rgba(0,0,0,0)');
    rg.addColorStop(0.9, 'rgba(0,0,0,0)');
    rg.addColorStop(1, 'rgba(0,0,0,0.25)');
    ctx.fillStyle = th.road;
    ctx.fillRect(ROAD_X, -20, ROAD_W, H + 40);
    ctx.fillStyle = rg;
    ctx.fillRect(ROAD_X, -20, ROAD_W, H + 40);

    // rumble strips
    for (let y = (this.roadOffset % 60) - 60, i = 0; y < H + 60; y += 30, i++) {
      ctx.fillStyle = (Math.floor((y - this.roadOffset) / 30) & 1) ? th.rumbleA : th.rumbleB;
      ctx.fillRect(ROAD_X - 10, y, 10, 30);
      ctx.fillRect(ROAD_X + ROAD_W, y, 10, 30);
    }

    // glowing road edges
    ctx.save();
    ctx.strokeStyle = th.edge;
    ctx.lineWidth = 3;
    ctx.shadowColor = th.edge;
    ctx.shadowBlur = th.night ? 16 : 6;
    ctx.beginPath();
    ctx.moveTo(ROAD_X + 4, -20); ctx.lineTo(ROAD_X + 4, H + 20);
    ctx.moveTo(ROAD_X + ROAD_W - 4, -20); ctx.lineTo(ROAD_X + ROAD_W - 4, H + 20);
    ctx.stroke();
    ctx.restore();

    // lane dashes
    ctx.fillStyle = th.lane;
    if (th.night) { ctx.shadowColor = th.lane; ctx.shadowBlur = 8; }
    for (let l = 1; l < LANES; l++) {
      const x = ROAD_X + l * LANE_W - 2;
      for (let y = (this.roadOffset % 80) - 80; y < H + 40; y += 80) ctx.fillRect(x, y, 4, 40);
    }
    ctx.shadowBlur = 0;

    // street lamps (night levels)
    if (th.night) {
      const off = this.roadOffset * 2;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let y = (off % 160) - 160; y < H + 160; y += 160) {
        for (const x of [ROAD_X - 14, ROAD_X + ROAD_W + 14]) {
          const g = ctx.createRadialGradient(x, y, 0, x, y, 70);
          g.addColorStop(0, 'rgba(255,220,150,0.28)');
          g.addColorStop(1, 'rgba(255,200,120,0)');
          ctx.fillStyle = g;
          ctx.fillRect(x - 70, y - 70, 140, 140);
        }
      }
      ctx.restore();
      ctx.fillStyle = '#9ca3af';
      for (let y = (off % 160) - 160; y < H + 160; y += 160) {
        ctx.beginPath(); ctx.arc(ROAD_X - 14, y, 4, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(ROAD_X + ROAD_W + 14, y, 4, 0, Math.PI * 2); ctx.fill();
      }
    }

    // finish line
    if (this.player && !this.lv.endless) {
      const fy = this.player.y - this.player.h / 2 - (this.target - this.distance);
      if (fy > -60 && fy < H + 60) this.drawFinish(fy);
    }

    // ground entities, then vehicles (sorted for overlap)
    for (const e of this.entities) {
      if (e.kind === 'obstacle') drawObstacle(ctx, e, t);
      else if (e.kind === 'pickup') drawPickup(ctx, e, t);
    }

    // particles under the cars (smoke)
    this.drawParticles(['smoke']);

    const vs = this.entities.filter((e) => e.kind === 'vehicle').sort((a, b) => a.y - b.y);
    for (const v of vs) drawVehicle(ctx, v, t, th.night);

    if (this.player && this.state !== 'demo') this.drawPlayer();

    this.drawParticles(['spark', 'fire', 'star', 'ring', 'confetti', 'line']);
    this.drawWeather();

    // night vignette
    if (th.night) {
      const vg = ctx.createRadialGradient(W / 2, H * 0.6, H * 0.25, W / 2, H * 0.55, H * 0.85);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,10,0.55)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, W, H);
    }

    // popups
    ctx.textAlign = 'center';
    for (const pp of this.popups) {
      const a = clamp(pp.life / pp.max, 0, 1);
      const sc = 1 + (1 - a) * 0.2 + (a > 0.85 ? (a - 0.85) * 3 : 0);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(pp.x, pp.y);
      ctx.scale(sc, sc);
      ctx.font = `900 ${pp.size}px "Orbitron", "Segoe UI", sans-serif`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(0,0,0,0.65)';
      ctx.strokeText(pp.text, 0, 0);
      ctx.fillStyle = pp.color;
      ctx.fillText(pp.text, 0, 0);
      ctx.restore();
    }

    // countdown
    if (this.state === 'countdown' || (this.state === 'paused' && this.prevState === 'countdown')) {
      const n = Math.max(1, Math.ceil(this.countdown));
      const f = this.countdown - Math.floor(this.countdown);
      ctx.save();
      ctx.translate(W / 2, H * 0.42);
      const sc = 1 + f * 0.6;
      ctx.scale(sc, sc);
      ctx.globalAlpha = 0.4 + (1 - f) * 0.6;
      ctx.font = '900 110px "Orbitron", "Segoe UI", sans-serif';
      ctx.lineWidth = 8;
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.strokeText(n, 0, 40);
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = th.edge;
      ctx.shadowBlur = 30;
      ctx.fillText(n, 0, 40);
      ctx.restore();
      ctx.save();
      ctx.font = '800 22px "Orbitron", "Segoe UI", sans-serif';
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 4;
      const title = this.lv.name.toUpperCase();
      ctx.strokeText(title, W / 2, H * 0.25);
      ctx.fillText(title, W / 2, H * 0.25);
      ctx.font = '600 14px "Segoe UI", sans-serif';
      const sub = this.lv.endless ? 'Survive as long as you can' : `Reach ${this.lv.distance} m`;
      ctx.strokeText(sub, W / 2, H * 0.25 + 26);
      ctx.fillText(sub, W / 2, H * 0.25 + 26);
      ctx.restore();
    }

    // screen flash
    if (this.flash > 0) {
      ctx.fillStyle = `rgba(${this.flashColor},${this.flash * 0.35})`;
      ctx.fillRect(-20, -20, W + 40, H + 40);
    }
    ctx.restore();
  }

  drawFinish(y) {
    const ctx = this.ctx;
    const sq = 12;
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < ROAD_W / sq; c++) {
        ctx.fillStyle = (r + c) % 2 ? '#111' : '#fff';
        ctx.fillRect(ROAD_X + c * sq, y + r * sq - sq, sq, sq);
      }
    }
    // banner poles + arch
    ctx.fillStyle = '#e5e7eb';
    ctx.fillRect(ROAD_X - 18, y - 16, 8, 24);
    ctx.fillRect(ROAD_X + ROAD_W + 10, y - 16, 8, 24);
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = this.theme.edge;
    rr(ctx, ROAD_X - 20, y - 46, ROAD_W + 40, 22, 6);
    ctx.fill();
    ctx.fillStyle = '#0b0820';
    ctx.font = '900 14px "Orbitron", "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FINISH', W / 2, y - 30);
    ctx.restore();
  }

  drawPlayer() {
    const ctx = this.ctx;
    const p = this.player;
    const th = this.theme;
    const t = this.time;

    // headlight beams
    if (th.night && this.state !== 'over') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      for (const sx of [-1, 1]) {
        const g = ctx.createLinearGradient(0, -p.h / 2, 0, -p.h / 2 - 220);
        g.addColorStop(0, 'rgba(255,245,200,0.35)');
        g.addColorStop(1, 'rgba(255,245,200,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(sx * p.w * 0.3 - 5, -p.h / 2);
        ctx.lineTo(sx * p.w * 0.3 + 5, -p.h / 2);
        ctx.lineTo(sx * p.w * 0.3 + 45, -p.h / 2 - 220);
        ctx.lineTo(sx * p.w * 0.3 - 45, -p.h / 2 - 220);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // nitro flame trail
    if (this.power.nitro > 0 || this.state === 'finishing') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      const len = 30 + Math.sin(t * 40) * 8;
      for (const sx of [-1, 1]) {
        const g = ctx.createLinearGradient(0, p.h / 2, 0, p.h / 2 + len);
        g.addColorStop(0, 'rgba(255,255,255,0.95)');
        g.addColorStop(0.3, 'rgba(56,189,248,0.8)');
        g.addColorStop(1, 'rgba(255,122,26,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(sx * p.w * 0.22 - 6, p.h / 2);
        ctx.lineTo(sx * p.w * 0.22 + 6, p.h / 2);
        ctx.lineTo(sx * p.w * 0.22, p.h / 2 + len);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    const blink = p.invuln > 0 && Math.floor(t * 14) % 2 === 0;
    drawCar(ctx, p.x, p.y, {
      w: p.w, h: p.h, color: this.car.color, accent: this.car.accent, style: this.car.style,
      angle: p.angle, night: th.night, brake: this.slow > 0, t: this.distance / 200,
      alpha: blink ? 0.35 : 1,
    });

    // shield bubble
    if (this.power.shield > 0) {
      const ending = this.power.shield < 1.5 && Math.floor(t * 10) % 2 === 0;
      if (!ending) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const r = Math.max(p.w, p.h) * 0.68 + Math.sin(t * 8) * 2;
        const g = ctx.createRadialGradient(p.x, p.y, r * 0.6, p.x, p.y, r);
        g.addColorStop(0, 'rgba(56,189,248,0)');
        g.addColorStop(0.85, 'rgba(56,189,248,0.35)');
        g.addColorStop(1, 'rgba(186,230,253,0.8)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(186,230,253,0.7)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(p.x, p.y, r, t * 3, t * 3 + 1.2); ctx.stroke();
        ctx.beginPath(); ctx.arc(p.x, p.y, r, t * 3 + Math.PI, t * 3 + Math.PI + 1.2); ctx.stroke();
        ctx.restore();
      }
    }

    // magnet aura
    if (this.power.magnet > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(244,63,94,0.35)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const r = ((t * 120 + i * 60) % 180) + 30;
        ctx.globalAlpha = 1 - r / 210;
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
    }
  }

  drawParticles(types) {
    const ctx = this.ctx;
    for (const q of this.particles) {
      if (!types.includes(q.type)) continue;
      const a = clamp(q.life / q.max, 0, 1);
      ctx.save();
      switch (q.type) {
        case 'smoke':
          ctx.globalAlpha = a * 0.45;
          ctx.fillStyle = q.color;
          ctx.beginPath(); ctx.arc(q.x, q.y, q.size * (1.8 - a), 0, Math.PI * 2); ctx.fill();
          break;
        case 'fire': {
          ctx.globalCompositeOperation = 'lighter';
          const r = q.size * (0.5 + a * 0.5);
          const g = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, r);
          g.addColorStop(0, `rgba(255,255,220,${a})`);
          g.addColorStop(0.4, q.color === '#38bdf8' ? `rgba(56,189,248,${a * 0.8})` : `rgba(255,140,30,${a * 0.8})`);
          g.addColorStop(1, 'rgba(255,60,0,0)');
          ctx.fillStyle = g;
          ctx.fillRect(q.x - r, q.y - r, r * 2, r * 2);
          break;
        }
        case 'spark':
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = q.color;
          ctx.globalAlpha = a;
          ctx.lineWidth = q.size * 0.6;
          ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x - q.vx * 0.04, q.y - q.vy * 0.04); ctx.stroke();
          break;
        case 'star':
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = q.color;
          ctx.globalAlpha = a;
          ctx.translate(q.x, q.y);
          ctx.rotate(q.rot);
          ctx.fillRect(-q.size, -1, q.size * 2, 2);
          ctx.fillRect(-1, -q.size, 2, q.size * 2);
          break;
        case 'ring':
          ctx.strokeStyle = q.color;
          ctx.globalAlpha = a;
          ctx.lineWidth = 4 * a;
          ctx.beginPath(); ctx.arc(q.x, q.y, q.size + (1 - a) * 110, 0, Math.PI * 2); ctx.stroke();
          break;
        case 'confetti':
          ctx.fillStyle = q.color;
          ctx.globalAlpha = Math.min(1, a * 2);
          ctx.translate(q.x, q.y);
          ctx.rotate(q.rot);
          ctx.fillRect(-q.size, -q.size / 2, q.size * 2, q.size);
          break;
        case 'line':
          ctx.strokeStyle = 'rgba(255,255,255,0.35)';
          ctx.globalAlpha = a;
          ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x, q.y + q.size); ctx.stroke();
          break;
      }
      ctx.restore();
    }
  }

  drawWeather() {
    const ctx = this.ctx;
    const wt = this.theme.weather;
    if (!wt) return;
    ctx.save();
    if (wt === 'snow') {
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      for (const f of this.weather) { ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill(); }
    } else if (wt === 'rain') {
      ctx.strokeStyle = 'rgba(190,220,255,0.45)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (const f of this.weather) { ctx.moveTo(f.x, f.y); ctx.lineTo(f.x - 4, f.y + 18 * f.v); }
      ctx.stroke();
      ctx.fillStyle = 'rgba(20,40,60,0.12)';
      ctx.fillRect(0, 0, W, H);
    } else if (wt === 'embers') {
      ctx.globalCompositeOperation = 'lighter';
      for (const f of this.weather) {
        const a = 0.5 + Math.sin(this.time * 6 + f.ph) * 0.4;
        ctx.fillStyle = `rgba(255,${120 + f.r * 30},30,${a})`;
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  }
}
