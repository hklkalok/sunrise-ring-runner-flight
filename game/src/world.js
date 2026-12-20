// The archipelago: a handful of hand-placed islands, a ring course that
// threads between them, and a runway on the last island for the landing.

const ISLANDS = [
  // x, z, radius, height
  [-260, -240, 300, 62],
  [330, -160, 260, 84],
  [-90, 180, 340, 96],
  [430, 330, 300, 72],
  [-470, 560, 330, 110],
  [60, 760, 380, 88],
  [560, 820, 300, 64],
  [-240, 1120, 360, 118],
  [330, 1260, 420, 58],   // runway island, kept low and flat-ish
  [-620, 1520, 340, 92],
  [120, 1680, 400, 104],
  [760, 1500, 320, 78],
];

export const RUNWAY = { x: 330, z: 1260, heading: 0, length: 340, width: 34, elevation: 14 };

// Ring centres in course order. The course climbs, banks around the big
// island, drops along the coast, then lines up with the runway island.
export const RINGS = [
  { x: -30, y: 108, z: -330 },
  { x: 90, y: 128, z: -60 },
  { x: 40, y: 150, z: 230 },
  { x: -190, y: 138, z: 470 },
  { x: -330, y: 118, z: 730 },
  { x: -120, y: 142, z: 960 },
  { x: 235, y: 122, z: 905 },
  { x: 330, y: 96, z: 1010 },
  { x: 330, y: 62, z: 1160 },
];

function ridge(x, z) {
  return Math.sin(x * 0.011 + z * 0.006) * 0.5
    + Math.sin(z * 0.017 - x * 0.004) * 0.32
    + Math.sin((x + z) * 0.031) * 0.18;
}

/** Terrain height at a world point. Below 0 is open water. */
export function terrainHeight(x, z) {
  let h = -14;
  for (const [ix, iz, r, peak] of ISLANDS) {
    const dx = x - ix, dz = z - iz;
    const d2 = (dx * dx + dz * dz) / (r * r);
    if (d2 > 2.6) continue;
    const fall = Math.exp(-d2 * 1.9);
    const rough = 1 + ridge(x, z) * 0.26 * Math.min(1, fall * 1.6);
    h = Math.max(h, peak * fall * rough - 10);
  }
  // Flatten the runway strip so a landing is possible.
  const rx = x - RUNWAY.x, rz = z - RUNWAY.z;
  const along = Math.abs(rz), across = Math.abs(rx);
  if (along < RUNWAY.length * 0.72 && across < 90) {
    const t = Math.max(0, 1 - Math.max(along / (RUNWAY.length * 0.72), across / 90));
    h = h * (1 - t) + RUNWAY.elevation * t;
  }
  return h;
}

/** Deterministic pseudo-random from integer grid coords (trees, sparkle). */
export function hash2(a, b) {
  let n = (a * 374761393 + b * 668265263) | 0;
  n = (n ^ (n >> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

export const CLOUDS = Array.from({ length: 46 }, (_, i) => ({
  x: (hash2(i, 7) - 0.5) * 2600,
  y: 265 + hash2(i, 11) * 130,
  z: -700 + hash2(i, 13) * 2800,
  s: 60 + hash2(i, 17) * 110,
}));
