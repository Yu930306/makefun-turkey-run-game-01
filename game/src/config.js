// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720, groundY: 620 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  width: 64,
  height: 64,
  duckHeight: 34,
  xMin: 130,
  xMax: 330,
  startX: 230,
  shiftSpeed: 460,
  jumpVelocity: 1050,
  gravity: 2400,
  invulnerable: 1.5,
  /** Jumps before touching the ground again: one from the ground, one in the air. */
  maxJumps: 2,
};

export const LIVES = 3;

/** The forest gate: reach this distance in metres and the turkey is free. */
export const GOAL_M = 1200;
export const PX_PER_M = 40;

/** The farmer chasing from behind. gap 100 is far away, 0 is caught. */
export const FARMER = { gapStart: 100, drift: 1.0, hitLoss: 28, cornGain: 6 };

export const OBSTACLE = {
  // The gap between obstacles stays wide enough that one jump is always enough:
  // the turkey's airtime is 0.875 s, so the tightest gap is 1.15 s even at the
  // kitchen, and the difficulty comes from the speed and the knives, not from
  // obstacles piling up faster than the turkey can land.
  intervalStart: 1.35,
  intervalEnd: 1.15,
  intervalJitter: 0.15,
};

/** A falling carving knife: it lands where its marker says, so it is always dodgeable. */
export const KNIFE = {
  intervalStart: 2.6,
  intervalEnd: 1.6,
  fallSpeed: 560,
  width: 24,
  height: 66,
};

export const CORN = { size: 26, interval: 1.0, intervalJitter: 0.5, points: 10 };

/** The run's stages: dangers grow harder from the farmyard to the kitchen. */
export const STAGES = [
  { until: 400, name: 'Farmyard' },
  { until: 800, name: 'Pumpkin Patch' },
  { until: 1200, name: 'Kitchen Yard' },
];

/** How many falling or standing things can exist at once; pools are allocated once, at boot. */
export const POOL_SIZE = 48;

export const PALETTE = {
  backdrop: '#2b1d16',
  skyTop: '#ffd98a',
  skyBottom: '#ff9e57',
  sun: '#fff3c4',
  cloud: 'rgba(255, 248, 235, 0.92)',
  hillFar: '#c97e3f',
  hillNear: '#a8642f',
  barn: '#a63d2f',
  barnRoof: '#7d2b20',
  tree: '#5d7a35',
  treeAutumn: '#c96a1e',
  ground: '#7a5230',
  grass: '#7fae4c',
  grassDry: '#c9a13c',
  player: '#8a5230',
  tail: ['#a0522d', '#d2691e', '#e8a33c'],
  head: '#f2e3c9',
  beak: '#e8a33c',
  wattle: '#e5534b',
  farmerShirt: '#b03a2e',
  farmerOveralls: '#3a5a8c',
  farmerHat: '#d9a441',
  farmerSkin: '#e8b98a',
  farmerBeard: '#6b4a2f',
  oven: '#5a5f6a',
  ovenDoor: '#2f333d',
  fire: '#ff7b1c',
  fireBright: '#ffc93c',
  knife: '#d7dce3',
  knifeGlint: '#ffffff',
  handle: '#7a4a26',
  corn: '#f2c94c',
  cornHusk: '#5d8a3c',
  fence: '#8a6a42',
  bale: '#d9a441',
  baleBand: '#b07f2a',
  branch: '#6b4a2f',
  leaf: '#5d8a3c',
  pumpkin: '#e07b28',
  panel: '#2b1d16',
  text: '#fff6e8',
  muted: '#e8c9a0',
  accent: '#ffc93c',
  danger: '#e5534b',
  heart: '#e5534b',
  heartEmpty: '#5a4636',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'turkey-run.best';
