// ─────────────────────────────────────────────────────────────
// Game data: world size, cars, upgrades, shop items and levels.
// Tweak numbers here to rebalance the game without touching logic.
// ─────────────────────────────────────────────────────────────

// Logical game resolution (the canvas is scaled to fit any screen).
export const W = 450;
export const H = 800;

// Road layout
export const ROAD_X = 70;
export const ROAD_W = 310;
export const LANES = 4;
export const LANE_W = ROAD_W / LANES;
export const laneX = (i) => ROAD_X + LANE_W * (i + 0.5);

// 20 pixels of scrolling = 1 metre
export const PX_PER_M = 20;

// ── Player cars (Garage) ─────────────────────────────────────
// speed    → road speed and score multiplier
// handling → how fast you switch lanes
// armor    → extra hearts
export const CARS = [
  { id: 'spark',   name: 'Spark GT',   price: 0,    color: '#ff3b6b', accent: '#ffe066', style: 'coupe', speed: 1.0,  handling: 1.0,  armor: 0, desc: 'Trusty starter coupe. Balanced and forgiving.' },
  { id: 'volt',    name: 'Volt Racer', price: 600,  color: '#22d3ee', accent: '#ffffff', style: 'racer', speed: 1.06, handling: 1.25, armor: 0, desc: 'Electric open-wheeler with razor-sharp lane changes.' },
  { id: 'dune',    name: 'Dune Buggy', price: 1400, color: '#ff9f1c', accent: '#1f2937', style: 'buggy', speed: 1.0,  handling: 1.1,  armor: 1, desc: 'Roll-cage tough. Starts with one extra heart.' },
  { id: 'phantom', name: 'Phantom X',  price: 2800, color: '#8b5cf6', accent: '#f0abfc', style: 'super', speed: 1.14, handling: 1.25, armor: 0, desc: 'Stealth wedge supercar. Faster speed, bigger scores.' },
  { id: 'titan',   name: 'Titan 4x4',  price: 4500, color: '#22c55e', accent: '#d9f99d', style: 'truck', speed: 1.02, handling: 0.95, armor: 2, desc: 'Armoured pickup. Two extra hearts.' },
  { id: 'nova',    name: 'Nova Hyper', price: 8000, color: '#f8fafc', accent: '#ff2fd0', style: 'hyper', speed: 1.22, handling: 1.4,  armor: 1, desc: 'Top-of-the-line hypercar. Best at everything.' },
];

// ── Permanent upgrades (Shop) ────────────────────────────────
export const UPGRADES = [
  { id: 'magnet',    name: 'Coin Magnet',  icon: '🧲', desc: 'Magnet lasts +2 s per level',     cost: [200, 400, 800, 1400, 2200] },
  { id: 'shield',    name: 'Force Shield', icon: '🛡️', desc: 'Shield lasts +1.5 s per level',   cost: [200, 400, 800, 1400, 2200] },
  { id: 'nitro',     name: 'Nitro Tank',   icon: '🔥', desc: 'Nitro lasts +1 s per level',      cost: [250, 500, 900, 1500, 2400] },
  { id: 'coinValue', name: 'Coin Doubler', icon: '💰', desc: 'Coins are worth +25% per level',  cost: [300, 600, 1100, 1800, 2800] },
];

export const upgradeStats = (up) => ({
  magnet: 6 + 2 * up.magnet,
  shield: 5 + 1.5 * up.shield,
  nitro: 3.5 + 1 * up.nitro,
  coinMult: 1 + 0.25 * up.coinValue,
});

// ── Consumable items (Shop) ──────────────────────────────────
export const ITEMS = [
  { id: 'headstart', name: 'Head Start',    icon: '🚀', desc: 'Auto-used: begin your next run with a nitro blast', price: 120 },
  { id: 'revive',    name: 'Second Chance', icon: '💖', desc: 'Continue a run after losing your last heart',      price: 250 },
];

export const DAILY_REWARD = 200;

// ── Levels ───────────────────────────────────────────────────
// distance in metres, speed = [start, end] in px/s, density = traffic amount
export const LEVELS = [
  {
    name: 'Neon City', tagline: 'Night drive through downtown', distance: 1000, speed: [300, 420], density: 0.8, laneChange: 0,
    obstacles: ['cone'], reward: 100,
    theme: { bg: '#0d0a24', ground2: '#17123a', road: '#1b1838', lane: '#ff3fd2', edge: '#2de2ff', rumbleA: '#ff3fd2', rumbleB: '#2de2ff', scenery: 'city', weather: null, night: true },
  },
  {
    name: 'Sunset Desert', tagline: 'Dust, cacti and heat haze', distance: 1300, speed: [360, 500], density: 1.15, laneChange: 0.1,
    obstacles: ['cone', 'oil'], reward: 200,
    theme: { bg: '#d98a4e', ground2: '#c9783d', road: '#3a2b3f', lane: '#ffe27a', edge: '#ff7a59', rumbleA: '#ffffff', rumbleB: '#ff5a3c', scenery: 'cactus', weather: null, night: false },
  },
  {
    name: 'Frost Pass', tagline: 'Icy mountain switchbacks', distance: 1600, speed: [380, 530], density: 1.25, laneChange: 0.2,
    obstacles: ['cone', 'oil'], reward: 300,
    theme: { bg: '#dbeafe', ground2: '#c7dcf5', road: '#3b4a63', lane: '#ffffff', edge: '#7fd3ff', rumbleA: '#ffffff', rumbleB: '#3b82f6', scenery: 'pine', weather: 'snow', night: false },
  },
  {
    name: 'Jungle Storm', tagline: 'Rain-soaked tropical highway', distance: 1900, speed: [400, 560], density: 1.35, laneChange: 0.25,
    obstacles: ['cone', 'oil', 'barrier'], reward: 400,
    theme: { bg: '#1d5235', ground2: '#174429', road: '#2b2b30', lane: '#ffd23f', edge: '#9bff6a', rumbleA: '#ffd23f', rumbleB: '#1f2937', scenery: 'palm', weather: 'rain', night: false },
  },
  {
    name: 'Cyber Grid', tagline: 'Inside the machine', distance: 2200, speed: [430, 600], density: 1.5, laneChange: 0.35,
    obstacles: ['cone', 'oil', 'barrier'], reward: 500,
    theme: { bg: '#05010f', ground2: '#0d0526', road: '#0a0820', lane: '#00ffa3', edge: '#ff00e6', rumbleA: '#00ffa3', rumbleB: '#ff00e6', scenery: 'grid', weather: null, night: true },
  },
  {
    name: 'Volcano Run', tagline: 'Lava fields at full throttle', distance: 2600, speed: [460, 650], density: 1.65, laneChange: 0.45,
    obstacles: ['cone', 'oil', 'barrier'], reward: 700,
    theme: { bg: '#2a0b06', ground2: '#3a1009', road: '#1e1513', lane: '#ff9d00', edge: '#ff3b00', rumbleA: '#ff9d00', rumbleB: '#1e1513', scenery: 'rock', weather: 'embers', night: true },
  },
  {
    name: 'Endless Highway', tagline: 'How far can you go?', distance: 0, endless: true, speed: [340, 760], density: 1.1, laneChange: 0.3,
    obstacles: ['cone', 'oil', 'barrier'], reward: 0,
    theme: null, // cycles through all the other themes
  },
];
