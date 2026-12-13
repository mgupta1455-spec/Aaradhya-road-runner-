// Save game progress in the browser (localStorage).
// Wrapped in try/catch so the game still runs in private mode.

const KEY = 'neon-road-rush-save-v1';

const DEFAULT = {
  coins: 150,
  best: 0,
  unlocked: 1,               // number of story levels unlocked
  stars: [0, 0, 0, 0, 0, 0], // best stars per story level
  cars: ['spark'],           // owned cars
  car: 'spark',              // selected car
  upgrades: { magnet: 0, shield: 0, nitro: 0, coinValue: 0 },
  items: { headstart: 0, revive: 0 },
  music: true,
  sfx: true,
  vibrate: true,
  lastDaily: '',
  runs: 0,
};

export function load() {
  const fresh = JSON.parse(JSON.stringify(DEFAULT));
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fresh;
    const s = JSON.parse(raw);
    return {
      ...fresh,
      ...s,
      upgrades: { ...fresh.upgrades, ...(s.upgrades || {}) },
      items: { ...fresh.items, ...(s.items || {}) },
      stars: fresh.stars.map((v, i) => (s.stars && s.stars[i]) || v),
    };
  } catch {
    return fresh;
  }
}

export function persist(save) {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    /* storage unavailable – progress just won't persist */
  }
}

export function resetSave() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}
