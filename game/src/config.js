// Sunrise Ring Runner — shared tuning values.
// Distances are metres-ish, speeds are shown to the player in knots.

export const COURSE = {
  ringRadius: 27,
  startTime: 150,
  ringTimeBonus: 4,
  ringScore: 1000,
  centreBonus: 500,
};

export const PLANE = {
  minSpeed: 34,        // world units per second at idle
  maxSpeed: 86,        // world units per second at full throttle
  stallSpeed: 40,
  pitchRate: 0.85,     // radians per second
  rollRate: 2.4,
  maxPitch: 0.62,
  maxRoll: 1.15,
  ceiling: 420,
};

export const PALETTE = {
  skyTop: '#2b4a7a',
  skyMid: '#7fb0d8',
  skyLow: '#f9bd7e',
  horizon: '#ffd9a0',
  sun: '#fff3c4',
  waterDeep: '#14506e',
  waterShallow: '#2e8fa3',
  sand: '#ecd29a',
  grass: '#6cab5e',
  forest: '#3a7d4e',
  rock: '#8a7a68',
  peak: '#cbb9a3',
  ringNext: '#ffd23f',
  ringLater: '#37e0c8',
  ringDone: '#7be495',
  ink: '#10222e',
  paper: '#fff7e8',
  coral: '#ff6b57',
  teal: '#0e7c86',
};

export const START = { x: -40, y: 105, z: -560, heading: 0.06, pitch: 0, roll: 0, throttle: 0.62 };
