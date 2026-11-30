// Ember Isle — tuning numbers and colours in one place. The playfield is a fixed 1280x720
// logical view over a larger island; the renderer scales it to the window, so no rule below
// depends on the screen size.
export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 2560, height: 1920, tile: 64 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Seconds for one full day/night cycle. Day is the first 55% of it, night the long dark stretch. */
export const DAY_LENGTH = 150;
export const NIGHT_START = 0.58;
export const NIGHT_END = 0.94;

export const PLAYER = {
  radius: 16,
  speed: 215,
  reach: 105,
  swingTime: 0.28,
  attackCooldown: 0.32,
  invulnerable: 1.0,
  maxHp: 100,
  maxHunger: 100,
};

export const HUNGER = {
  /** Hunger points drained per second while awake and moving. */
  drainPerSecond: 0.42,
  /** Health regained per second while well fed. */
  regenPerSecond: 0.9,
  /** Health lost per second while starving. */
  starvePerSecond: 2.5,
  berryFood: 26,
  meatFood: 42,
  meatHeal: 6,
};

export const RESOURCE = {
  treeHits: 3,
  woodPerHit: 1,
  woodBonus: 2,
  rockHits: 3,
  stonePerHit: 1,
  stoneBonus: 2,
  bushHits: 1,
  berriesPerBush: 3,
  bushRegrowSeconds: 50,
  counts: { trees: 48, rocks: 26, bushes: 20 },
};

/** What each buildable costs, and what it does once it stands. */
export const BUILD = {
  campfire: { wood: 5, stone: 3, name: 'Campfire', key: '1', light: 190, healPerSecond: 1.6, warmRadius: 170 },
  shelter: { wood: 10, stone: 4, name: 'Shelter', key: '2', light: 60, healPerSecond: 2.2, warmRadius: 200 },
  trap: { wood: 4, stone: 2, name: 'Spike Trap', key: '3', light: 0, healPerSecond: 0, warmRadius: 0 },
};

export const WOLF = {
  radius: 15,
  hp: 3,
  speed: 132,
  speedPerDay: 9,
  damage: 12,
  attackCooldown: 1.1,
  spawnInterval: 8,
  maxAtOnce: 6,
  meatDrop: 2,
};

export const PALETTE = {
  backdrop: '#0d1420',
  grass: ['#5d8a46', '#5a8743', '#608d49', '#578440'],
  grassDry: '#7d9a4e',
  sand: '#d9c184',
  sandWet: '#c2a869',
  water: '#2f6f8f',
  waterDeep: '#245a75',
  waterShallow: '#4a8ba3',
  treeTrunk: '#6b4a2f',
  treeLeaf: '#2f6b2a',
  treeLeafLight: '#4a8f35',
  treeLeafDark: '#24511f',
  rock: '#8d8f96',
  rockDark: '#6e7076',
  bush: '#3d7a33',
  berry: '#d9394f',
  flower: ['#e86a8a', '#f2d24b', '#e8e8e8', '#c77fe8'],
  playerTunic: '#2e7f8f',
  playerSkin: '#e8b98a',
  playerHair: '#4a3220',
  wolf: '#4a4a55',
  wolfDark: '#33333d',
  wolfEye: '#ff5340',
  fireCore: '#ffd23e',
  fireMid: '#ff8c2e',
  fireEdge: '#e5532e',
  shelter: '#a8763e',
  shelterRoof: '#7d5a2e',
  trapWood: '#8a6a42',
  nightTint: '#0a1230',
  duskTint: '#2a1a3a',
  panel: 'rgba(16, 22, 34, 0.88)',
  panelEdge: '#3a4a63',
  text: '#f2ead8',
  muted: '#b8b39a',
  heart: '#e5534b',
  hunger: '#f2a541',
  barBack: 'rgba(0, 0, 0, 0.55)',
  hotbarSlot: 'rgba(16, 22, 34, 0.78)',
  hotbarEdge: '#5a6a85',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best survival (days) is kept between visits (this browser only). */
export const BEST_KEY = 'ember-isle.best-days';
