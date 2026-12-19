/* Kestrel Drift II — deterministic archipelago: 5 islands, towns, props. */
(function (root) {
  'use strict';
  function mulberry32(seed) {
    return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }

  var ISLAND_DEFS = [
    { name: 'Aurelia',    x: 0,     z: 0,     r: 980, h: 210, kind: 'town',   seed: 11, houses: 46, trees: 90,  windmills: 2, lighthouse: true,  runway: true },
    { name: 'Brine Cay',  x: 2750,  z: 1950,  r: 660, h: 130, kind: 'fishing',seed: 23, houses: 26, trees: 55,  windmills: 1, lighthouse: false, runway: false },
    { name: 'Cinder Peak',x: -2550, z: 2750,  r: 800, h: 430, kind: 'volcano',seed: 37, houses: 10, trees: 70,  windmills: 0, lighthouse: false, runway: false },
    { name: 'Dunehaven',  x: 1950,  z: -2350, r: 740, h: 150, kind: 'desert', seed: 41, houses: 30, trees: 26,  windmills: 3, lighthouse: false, runway: true },
    { name: 'Ember Isle', x: -2750, z: -1950, r: 640, h: 175, kind: 'town',   seed: 53, houses: 38, trees: 64,  windmills: 1, lighthouse: true,  runway: true }
  ];

  function terrainHeight(island, x, z) {
    var dx = x - island.x, dz = z - island.z;
    var d = Math.sqrt(dx * dx + dz * dz) / island.r;
    if (d >= 1) return 0;
    var dome = Math.cos(d * Math.PI * 0.5);
    return island.h * dome * dome;
  }
  function groundHeight(islands, x, z) {
    var g = 0;
    for (var i = 0; i < islands.length; i++) g = Math.max(g, terrainHeight(islands[i], x, z));
    return g;
  }

  function buildWorld() {
    var islands = ISLAND_DEFS.map(function (def) {
      var rnd = mulberry32(def.seed * 7919);
      var isl = Object.assign({}, def, { housesList: [], treesList: [], windmillList: [] });
      var i, a, d, x, z;
      for (i = 0; i < def.houses; i++) {
        a = rnd() * Math.PI * 2; d = 0.18 + rnd() * 0.58;
        x = def.x + Math.cos(a) * def.r * d; z = def.z + Math.sin(a) * def.r * d;
        isl.housesList.push({ x: x, z: z, y: terrainHeight(def, x, z),
          w: 26 + rnd() * 30, h: 20 + rnd() * 34, hue: rnd(), lit: rnd() > 0.35 });
      }
      for (i = 0; i < def.trees; i++) {
        a = rnd() * Math.PI * 2; d = 0.12 + rnd() * 0.76;
        x = def.x + Math.cos(a) * def.r * d; z = def.z + Math.sin(a) * def.r * d;
        isl.treesList.push({ x: x, z: z, y: terrainHeight(def, x, z), s: 16 + rnd() * 22, hue: rnd() });
      }
      for (i = 0; i < def.windmills; i++) {
        a = rnd() * Math.PI * 2; d = 0.45 + rnd() * 0.3;
        x = def.x + Math.cos(a) * def.r * d; z = def.z + Math.sin(a) * def.r * d;
        isl.windmillList.push({ x: x, z: z, y: terrainHeight(def, x, z), phase: rnd() * 6.28 });
      }
      if (def.lighthouse) {
        isl.lighthousePos = { x: def.x + def.r * 0.82, z: def.z + def.r * 0.3 };
        isl.lighthousePos.y = terrainHeight(def, isl.lighthousePos.x, isl.lighthousePos.z);
      }
      if (def.runway) {
        isl.runwayPos = { x: def.x - def.r * 0.35, z: def.z - def.r * 0.42, heading: 0.5 };
        isl.runwayPos.y = terrainHeight(def, isl.runwayPos.x, isl.runwayPos.z);
      }
      return isl;
    });

    var rnd = mulberry32(20261220);
    var clouds = [], boats = [], birds = [], i;
    for (i = 0; i < 70; i++) clouds.push({ x: (rnd() - 0.5) * 11000, y: 520 + rnd() * 420,
      z: (rnd() - 0.5) * 11000, s: 180 + rnd() * 340, drift: 2 + rnd() * 5, puffs: 4 + (rnd() * 4 | 0), seed: rnd() * 100 });
    for (i = 0; i < 16; i++) boats.push({ x: (rnd() - 0.5) * 8000, z: (rnd() - 0.5) * 8000,
      heading: rnd() * 6.28, speed: 4 + rnd() * 7, hue: rnd(), sail: rnd() > 0.4 });
    for (i = 0; i < 9; i++) birds.push({ cx: (rnd() - 0.5) * 6000, cy: 300 + rnd() * 260,
      cz: (rnd() - 0.5) * 6000, r: 160 + rnd() * 320, speed: 0.05 + rnd() * 0.08, phase: rnd() * 6.28, count: 5 + (rnd() * 6 | 0) });
    return { islands: islands, clouds: clouds, boats: boats, birds: birds };
  }

  var api = { mulberry32: mulberry32, ISLAND_DEFS: ISLAND_DEFS, buildWorld: buildWorld,
    terrainHeight: terrainHeight, groundHeight: groundHeight };
  root.KDWorld = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
