// Kestrel Drift III — the Sunlit Archipelago: five procedural islands, towns,
// lighthouse, volcano, windmills, boats. Pure data + heightfield (Node-testable);
// the WebGL renderer turns this into geometry. Deterministic seeded layout so
// every player (and every screenshot) sees the same world.
(function (root) {
  'use strict';

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function smoothstep(a, b, v) {
    var t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }
  // cheap value noise from a hash grid
  function hash2(x, z) {
    var s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
    return s - Math.floor(s);
  }
  function noise2(x, z) {
    var xi = Math.floor(x), zi = Math.floor(z);
    var xf = x - xi, zf = z - zi;
    var u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
    var a = hash2(xi, zi), b = hash2(xi + 1, zi), c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, z) {
    return noise2(x, z) * 0.55 + noise2(x * 2.13 + 7, z * 2.13 + 3) * 0.3 + noise2(x * 4.7 + 13, z * 4.7 + 9) * 0.15;
  }

  // Island definitions. kind drives palette + props. peaks: extra gaussian hills.
  var ISLAND_DEFS = [
    { name: 'Aurelia',    x: 0,     z: 0,     r: 620, h: 120, kind: 'town',    seed: 11,
      peaks: [[-260, -180, 300, 95], [240, 260, 260, 60]] },
    { name: 'Brine Cay',  x: -1250, z: 780,   r: 430, h: 62,  kind: 'fishing', seed: 23,
      peaks: [[120, -140, 220, 40]] },
    { name: 'Cinder Peak',x: 1350,  z: 950,   r: 560, h: 330, kind: 'volcano', seed: 37,
      peaks: [] },
    { name: 'Dunehaven',  x: 1050,  z: -1050, r: 500, h: 74,  kind: 'desert',  seed: 41,
      peaks: [[-180, 160, 300, 55], [220, -200, 240, 38]] },
    { name: 'Ember Isle', x: -1150, z: -950,  r: 470, h: 96,  kind: 'ember',   seed: 53,
      peaks: [[160, 180, 260, 70]] }
  ];

  function islandHeight(isl, x, z) {
    var dx = x - isl.x, dz = z - isl.z;
    var d = Math.sqrt(dx * dx + dz * dz);
    if (d > isl.r * 1.35) return -30;
    var t = clamp(1 - d / isl.r, 0, 1);
    var base;
    if (isl.kind === 'volcano') {
      // steep cone with a crater bowl at the summit
      var cone = Math.pow(t, 1.35) * isl.h;
      var crater = smoothstep(0.16, 0.0, d / isl.r) * 46;
      base = cone - crater;
    } else {
      base = Math.pow(smoothstep(0, 1, t), 1.25) * isl.h;
    }
    for (var i = 0; i < isl.peaks.length; i++) {
      var pk = isl.peaks[i];
      var pdx = x - (isl.x + pk[0]), pdz = z - (isl.z + pk[1]);
      var pd2 = pdx * pdx + pdz * pdz;
      base += pk[3] * Math.exp(-pd2 / (pk[2] * pk[2] * 0.55)) * smoothstep(0, 0.25, t);
    }
    var rough = (fbm(x * 0.004 + isl.seed, z * 0.004 - isl.seed) - 0.5) * 34 * smoothstep(0.02, 0.4, t);
    var beach = smoothstep(1.12, 0.92, d / isl.r) * 6 - 4; // shelf dipping under water
    return base + rough + beach - 3;
  }

  function buildWorld() {
    var islands = ISLAND_DEFS.map(function (def) {
      return {
        name: def.name, x: def.x, z: def.z, r: def.r, h: def.h, kind: def.kind,
        seed: def.seed, peaks: def.peaks,
        houses: [], trees: [], windmills: [], palms: [], rocks: []
      };
    });
    var world = {
      islands: islands,
      seaLevel: 0,
      runway: { x: 60, z: -330, heading: 0.12, length: 380, width: 34, y: 9 },
      strip: { x: 1050, z: -980, heading: -0.5, length: 300, width: 30, y: 16 },
      lighthouses: [
        { x: 470, z: 330, island: 'Aurelia' },
        { x: -1420, z: 1080, island: 'Brine Cay' },
        { x: -820, z: -680, island: 'Ember Isle' },
        { x: 780, z: -760, island: 'Dunehaven' }
      ],
      boats: [], clouds: [], birds: []
    };

    function heightAt(x, z) {
      var best = -30;
      for (var i = 0; i < islands.length; i++) {
        var h = islandHeight(islands[i], x, z);
        if (h > best) best = h;
      }
      // flatten the two airstrips so landings are fair
      best = flatten(best, x, z, world.runway);
      best = flatten(best, x, z, world.strip);
      return best;
    }
    function flatten(h, x, z, strip) {
      var dx = x - strip.x, dz = z - strip.z;
      var along = dx * Math.sin(strip.heading) + dz * Math.cos(strip.heading);
      var across = dx * Math.cos(strip.heading) - dz * Math.sin(strip.heading);
      var fa = smoothstep(strip.length * 0.72, strip.length * 0.42, Math.abs(along));
      var fc = smoothstep(strip.width * 7.5, strip.width * 1.2, Math.abs(across));
      var f = Math.min(fa, fc);
      return h * (1 - f) + strip.y * f;
    }
    world.heightAt = heightAt;

    // ---- scatter props deterministically per island ----
    var housePalettes = {
      town:    [0xf7e8c9, 0xf2b880, 0xe8836b, 0xffffff, 0xf9d976, 0xa8d8ea, 0xf6c6d9],
      fishing: [0xffffff, 0x7fd1c8, 0xf2b880, 0x5b8e7d, 0xf9d976],
      volcano: [0xf7e8c9, 0xd9c7a7],
      desert:  [0xf3e2b8, 0xe8c98a, 0xffffff, 0xd9a05b],
      ember:   [0xffe3b3, 0xf2b880, 0xe8836b, 0xffffff, 0xc9a0dc]
    };
    var roofPalettes = {
      town: [0xc0392b, 0x8e44ad, 0x2471a3, 0xca6f1e, 0x707b7c],
      fishing: [0x2471a3, 0xc0392b, 0x148f77],
      volcano: [0x6e2c00], desert: [0xb9770e, 0x935116], ember: [0x922b21, 0x6c3483, 0x1a5276]
    };
    islands.forEach(function (isl) {
      var rng = mulberry32(isl.seed * 7919);
      var houseCount = isl.kind === 'town' ? 95 : isl.kind === 'volcano' ? 10 : 46;
      var treeCount = isl.kind === 'desert' ? 40 : isl.kind === 'volcano' ? 70 : 190;
      var tries = 0;
      while (isl.houses.length < houseCount && tries++ < houseCount * 40) {
        var a = rng() * Math.PI * 2, rr = Math.sqrt(rng()) * isl.r * 0.78;
        var x = isl.x + Math.cos(a) * rr, z = isl.z + Math.sin(a) * rr;
        var h = heightAt(x, z);
        if (h < 4 || h > (isl.kind === 'volcano' ? 60 : 78)) continue;
        if (Math.abs(heightAt(x + 14, z) - h) > 7) continue;      // not on a cliff
        if (nearStrip(world, x, z)) continue;
        isl.houses.push({
          x: x, z: z, y: h, rot: rng() * Math.PI * 2,
          w: 16 + rng() * 15, d: 15 + rng() * 12, ht: 11 + rng() * 16,
          color: pick(rng, housePalettes[isl.kind]), roof: pick(rng, roofPalettes[isl.kind])
        });
      }
      tries = 0;
      while (isl.trees.length < treeCount && tries++ < treeCount * 30) {
        var a2 = rng() * Math.PI * 2, rr2 = Math.sqrt(rng()) * isl.r * 0.92;
        var x2 = isl.x + Math.cos(a2) * rr2, z2 = isl.z + Math.sin(a2) * rr2;
        var h2 = heightAt(x2, z2);
        if (h2 < 3.5 || h2 > 215) continue;
        if (isl.kind === 'volcano' && h2 > 150) continue;
        isl.trees.push({ x: x2, z: z2, y: h2, s: 1.15 + rng() * 1.15, pine: rng() < 0.45, tone: rng() });
      }
      // palms hug the beaches
      tries = 0;
      var palmTarget = isl.kind === 'desert' ? 26 : 34;
      while (isl.palms.length < palmTarget && tries++ < 900) {
        var a3 = rng() * Math.PI * 2, rr3 = isl.r * (0.8 + rng() * 0.2);
        var x3 = isl.x + Math.cos(a3) * rr3, z3 = isl.z + Math.sin(a3) * rr3;
        var h3 = heightAt(x3, z3);
        if (h3 < 1.2 || h3 > 14) continue;
        isl.palms.push({ x: x3, z: z3, y: h3, lean: (rng() - 0.5) * 0.5, rot: rng() * Math.PI * 2, s: 0.85 + rng() * 0.5 });
      }
      tries = 0;
      while (isl.rocks.length < 26 && tries++ < 500) {
        var a4 = rng() * Math.PI * 2, rr4 = isl.r * (0.55 + rng() * 0.55);
        var x4 = isl.x + Math.cos(a4) * rr4, z4 = isl.z + Math.sin(a4) * rr4;
        var h4 = heightAt(x4, z4);
        if (h4 < -4 || h4 > 240) continue;
        isl.rocks.push({ x: x4, z: z4, y: Math.max(h4, -2), s: 3 + rng() * 9, rot: rng() * Math.PI * 2 });
      }
    });
    // windmills on Dunehaven + Aurelia ridge
    var wmSpots = [[880, -1180], [1210, -1180], [1240, -860], [860, -840], [-330, -260], [330, 330], [-90, 430]];
    wmSpots.forEach(function (s, i) {
      var isl = i < 4 ? islands[3] : islands[0];
      isl.windmills.push({ x: s[0], z: s[1], y: heightAt(s[0], s[1]), phase: i * 1.37 });
    });
    world.lighthouses.forEach(function (lh) { lh.y = Math.max(heightAt(lh.x, lh.z), 2); });

    var rngB = mulberry32(4242);
    var boatSpots = [[-620, 420], [700, 520], [-420, -620], [560, -480], [-980, 240], [980, 180], [240, 1080], [-240, -1180], [1520, -320], [-1560, -240]];
    boatSpots.forEach(function (s, i) {
      world.boats.push({
        x: s[0] + (rngB() - 0.5) * 120, z: s[1] + (rngB() - 0.5) * 120,
        heading: rngB() * Math.PI * 2, speed: 3 + rngB() * 4,
        hull: [0xc0392b, 0x2471a3, 0x148f77, 0xca6f1e][i % 4], sail: i % 3 !== 2
      });
    });
    var rngC = mulberry32(777);
    for (var ci = 0; ci < 46; ci++) {
      world.clouds.push({
        x: (rngC() - 0.5) * 4600, y: 400 + rngC() * 300, z: (rngC() - 0.5) * 4600,
        s: 60 + rngC() * 130, puffs: 4 + Math.floor(rngC() * 4), drift: 1.5 + rngC() * 2.5
      });
    }
    for (var bi = 0; bi < 5; bi++) {
      world.birds.push({
        cx: (rngC() - 0.5) * 2200, cz: (rngC() - 0.5) * 2200, y: 150 + rngC() * 130,
        r: 120 + rngC() * 160, phase: rngC() * 9, n: 5 + Math.floor(rngC() * 4)
      });
    }
    return world;
  }
  function pick(rng, arr) { return arr[Math.floor(rng() * arr.length) % arr.length]; }
  function nearStrip(world, x, z) {
    var strips = [world.runway, world.strip];
    for (var i = 0; i < strips.length; i++) {
      var dx = x - strips[i].x, dz = z - strips[i].z;
      if (dx * dx + dz * dz < 300 * 300) return true;
    }
    return false;
  }

  var api = { buildWorld: buildWorld, ISLAND_DEFS: ISLAND_DEFS, mulberry32: mulberry32, clamp: clamp, fbm: fbm };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KDWorld = api;
})(typeof window !== 'undefined' ? window : globalThis);
