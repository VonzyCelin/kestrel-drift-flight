// world.js — the Sable Coast archipelago: deterministic terrain, airfields, rings and props.
// Everything here is pure data + math so the renderer, flight model and missions share one truth.

export const WORLD = {
  size: 5200,            // metres across the playable square
  seaLevel: 0,
  sunDir: norm3([-0.55, 0.42, -0.72]),
  wind: { x: 3.2, z: 1.4 },          // m/s, a kind crosswind from the west
  gustAmp: 1.6,
};

// Five islands: centre, radius, peak height, character.
export const ISLANDS = [
  { name: 'Kestrel Home', x: 0,     z: 0,     r: 980, peak: 150, seed: 11 },
  { name: 'Gull Rock',    x: 1500,  z: -1250, r: 620, peak: 210, seed: 23 },
  { name: 'Ember Isle',   x: -1450, z: -1050, r: 700, peak: 320, seed: 37 },
  { name: 'Tern Shoal',   x: 1250,  z: 1250,  r: 560, peak: 90,  seed: 41 },
  { name: 'Widow Peak',   x: -1250, z: 1350,  r: 760, peak: 430, seed: 53 },
];

// Home strip on Kestrel Home, heading north (-z). Short strip on Tern Shoal, heading east.
export const RUNWAYS = [
  { name: 'Kestrel Home 36', x: 0, z: 260, heading: 0, length: 560, width: 34, elev: 26 },
  { name: 'Tern Shoal 09',   x: 1250, z: 1250, heading: 90, length: 300, width: 24, elev: 14 },
];

// Ember rings for the ring run: position + the heading you should be flying through them.
export const RINGS = [
  { x: 0,     y: 150, z: -650,  heading: 0 },
  { x: 420,   y: 210, z: -1150, heading: 35 },
  { x: 1050,  y: 260, z: -1250, heading: 90 },
  { x: 1500,  y: 330, z: -760,  heading: 160 },
  { x: 900,   y: 240, z: -150,  heading: 215 },
  { x: 150,   y: 300, z: 350,   heading: 265 },
  { x: -700,  y: 380, z: -250,  heading: 320 },
  { x: -260,  y: 190, z: -620,  heading: 350 },
];
export const RING_RADIUS = 34;

// Cargo buoy in Gull Rock harbour.
export const BUOY = { x: 1500, y: 2, z: -620, radius: 46 };

export function norm3(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const deg = (r) => (r * 180) / Math.PI;
export const rad = (d) => (d * Math.PI) / 180;
export function wrapDeg(d) { d %= 360; return d < 0 ? d + 360 : d; }
export function angleDiff(a, b) { let d = wrapDeg(a - b); return d > 180 ? d - 360 : d; }

// Deterministic value noise (seeded lattice) — same islands every load, no assets.
function hash2(x, z, seed) {
  let h = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453;
  return h - Math.floor(h);
}
function valueNoise(x, z, seed) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  return lerp(
    lerp(hash2(xi, zi, seed), hash2(xi + 1, zi, seed), u),
    lerp(hash2(xi, zi + 1, seed), hash2(xi + 1, zi + 1, seed), u), v);
}
export function fbm(x, z, seed) {
  let sum = 0, amp = 0.55, freq = 1;
  for (let o = 0; o < 4; o++) {
    sum += amp * valueNoise(x * freq, z * freq, seed + o * 17);
    freq *= 2.13; amp *= 0.5;
  }
  return sum; // ~0..1
}

// Distance from a point to a runway centreline segment, and along-track position.
export function runwayLocal(rw, x, z) {
  const h = rad(rw.heading);
  const fx = Math.sin(h), fz = -Math.cos(h);       // forward
  const rx = Math.cos(h), rz = Math.sin(h);        // right
  const dx = x - rw.x, dz = z - rw.z;
  return { along: dx * fx + dz * fz, across: dx * rx + dz * rz, fx, fz };
}
export function onRunway(rw, x, z, margin = 0) {
  const l = runwayLocal(rw, x, z);
  return Math.abs(l.along) <= rw.length / 2 + margin && Math.abs(l.across) <= rw.width / 2 + margin;
}

// Terrain height in metres. Islands rise from the sea; airfield plateaus are flattened.
export function terrainHeight(x, z) {
  let h = -26; // seabed
  for (const isl of ISLANDS) {
    const d = Math.hypot(x - isl.x, z - isl.z) / isl.r;
    if (d > 1.35) continue;
    const dome = Math.max(0, 1 - d * d);
    const ridge = fbm(x / 420 + isl.seed, z / 420, isl.seed);
    const detail = fbm(x / 130, z / 130, isl.seed + 5);
    let ih = -18 + dome * isl.peak * (0.45 + 0.75 * ridge) + (detail - 0.5) * 26 * dome;
    // A crater-ish dip on Ember Isle so it reads as a volcano from the air.
    if (isl.name === 'Ember Isle') ih -= 70 * Math.exp(-(d * d) / 0.02);
    h = Math.max(h, ih);
  }
  // Flatten airfield plateaus with a soft shoulder so strips sit in the landscape.
  for (const rw of RUNWAYS) {
    const l = runwayLocal(rw, x, z);
    const da = Math.max(0, Math.abs(l.along) - rw.length / 2);
    const dc = Math.max(0, Math.abs(l.across) - rw.width / 2);
    const dist = Math.hypot(da, dc);
    const blend = clamp(1 - dist / 310, 0, 1);
    const t = blend * blend * (3 - 2 * blend);
    h = lerp(h, rw.elev, t);
  }
  return h;
}
export function groundHeight(x, z) { return Math.max(WORLD.seaLevel, terrainHeight(x, z)); }

// Surface colour by height and slope: sand, meadow, forest, rock, snowcap.
export function terrainColor(x, z, h, slope) {
  const n = fbm(x / 90, z / 90, 99);
  let c;
  if (h < 3) c = [0.76, 0.68, 0.48];                       // wet sand
  else if (h < 14) c = [0.82, 0.74, 0.52];                 // dry sand
  else if (h < 70) c = [0.34 + n * 0.14, 0.55 + n * 0.13, 0.27]; // meadow
  else if (h < 170) c = [0.2 + n * 0.11, 0.42 + n * 0.11, 0.24];  // forest
  else if (h < 300) c = [0.42, 0.38, 0.34];                // rock
  else c = [0.9, 0.92, 0.95];                              // snow
  if (slope > 0.55 && h > 10) {                            // cliffs go grey
    const t = clamp((slope - 0.55) * 1.6, 0, 0.8);
    c = [lerp(c[0], 0.45, t), lerp(c[1], 0.42, t), lerp(c[2], 0.4, t)];
  }
  return c;
}

// Seeded scatter for trees / houses / clouds so every load grows the same coast.
export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export function scatterProps() {
  const rand = rng(20261219);
  const trees = [], houses = [], rocks = [];
  for (let i = 0; i < 2600; i++) {
    const x = (rand() - 0.5) * WORLD.size * 0.92;
    const z = (rand() - 0.5) * WORLD.size * 0.92;
    const h = terrainHeight(x, z);
    if (h < 6 || h > 190) continue;
    if (RUNWAYS.some((rw) => onRunway(rw, x, z, 55))) continue;
    if (rand() < 0.82) trees.push({ x, z, h, s: 0.7 + rand() * 0.9, hue: rand() });
    else if (h < 60 && rand() < 0.5) houses.push({ x, z, h, rot: rand() * Math.PI, hue: rand() });
    else rocks.push({ x, z, h, s: 0.6 + rand() * 1.6, rot: rand() * Math.PI });
  }
  const clouds = [];
  for (let i = 0; i < 46; i++) {
    clouds.push({
      x: (rand() - 0.5) * WORLD.size, z: (rand() - 0.5) * WORLD.size,
      y: 640 + rand() * 460, s: 70 + rand() * 130, puffs: 4 + Math.floor(rand() * 4),
      seed: Math.floor(rand() * 1e6),
    });
  }
  return { trees, houses, rocks, clouds };
}
