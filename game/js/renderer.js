// Kestrel Drift III — WebGL scene renderer: sunlit archipelago, detailed
// seaplane, gold rings, runways, towns, volcano, boats and clouds.
// All geometry is procedural flat-shaded triangles built once at load;
// dynamic bits (plane, rings, boats, windmill blades, particles) redraw per frame.
(function (root) {
  'use strict';
  var G = root.KDGL, W = root.KDWorld;
  var hex = G.hexRgb, shade = G.shade, mixc = G.mixc;

  function terrainColor(isl, h, slope, x, z) {
    var n = W.fbm(x * 0.02 + isl.seed, z * 0.02);
    if (isl.kind === 'volcano') {
      if (h > 236) return mixc(hex(0xffffff), hex(0xdfe9f5), n);            // snowcap
      if (h > 205) return mixc(hex(0x5d4a3a), hex(0x7a5c42), n);             // ash rock
      if (h > 90) return mixc(hex(0x4e7a3a), hex(0x6da34c), n);              // green flanks
    }
    if (isl.kind === 'desert') {
      if (h < 5) return mixc(hex(0xf6e3ae), hex(0xeed193), n);
      if (slope > 0.8) return mixc(hex(0xb97e46), hex(0xcf9a5b), n);
      return mixc(hex(0xecc987), hex(0xdfb96e), n);
    }
    if (h < 3.2) return mixc(hex(0xf7e3ac), hex(0xefce8a), n);               // beach sand
    if (h < 7) return mixc(hex(0x9ed07a), hex(0x7cb95c), n);                 // shore grass
    if (slope > 1.3) return mixc(hex(0x8fa05e), hex(0xa68d6b), Math.min(1, (slope - 1.3) * 1.4));          // rock
    if (h > 150) return mixc(hex(0x7fae5e), hex(0x9db877), n);               // high meadow
    return mixc(hex(0x4f9e44), hex(0x74c356), n);                            // lush green
  }

  function buildTerrain(world) {
    var b = new G.Builder();
    world.islands.forEach(function (isl) {
      var R = isl.r * 1.28, N = 96, step = (R * 2) / N;
      var heights = [];
      for (var j = 0; j <= N; j++) {
        heights.push([]);
        for (var i = 0; i <= N; i++) {
          heights[j].push(world.heightAt(isl.x - R + i * step, isl.z - R + j * step));
        }
      }
      for (var jj = 0; jj < N; jj++) for (var ii = 0; ii < N; ii++) {
        var x0 = isl.x - R + ii * step, z0 = isl.z - R + jj * step;
        var h00 = heights[jj][ii], h10 = heights[jj][ii + 1], h01 = heights[jj + 1][ii], h11 = heights[jj + 1][ii + 1];
        if (Math.max(h00, h10, h01, h11) < -6) continue;      // deep sea floor: skip
        var slope = Math.max(Math.abs(h10 - h00), Math.abs(h01 - h00)) / step;
        var col = terrainColor(isl, (h00 + h11) / 2, slope, x0, z0);
        var glow = 0;
        if (isl.kind === 'volcano') {
          var d = Math.hypot(x0 - isl.x, z0 - isl.z);
          if (d < isl.r * 0.115 && (h00 + h11) / 2 > 228) { col = hex(0xf04a12); glow = 0.85; } // lava lake
          else if (d < isl.r * 0.17 && (h00 + h11) / 2 > 225) { col = hex(0x3a2a22); }
        }
        var p00 = [x0, h00, z0], p10 = [x0 + step, h10, z0], p01 = [x0, h01, z0 + step], p11 = [x0 + step, h11, z0 + step];
        if ((ii + jj) % 2 === 0) { b.tri(p00, p01, p11, col, glow); b.tri(p00, p11, p10, col, glow); }
        else { b.tri(p00, p01, p10, col, glow); b.tri(p10, p01, p11, col, glow); }
      }
    });
    return b;
  }

  function buildProps(world) {
    var b = new G.Builder();
    var trunk = hex(0x7a4a28), winLit = hex(0xfff2b0), winDark = hex(0x2c4a63);
    world.islands.forEach(function (isl) {
      isl.houses.forEach(function (h) {
        var t = { x: h.x, y: h.y + h.ht / 2 - 1, z: h.z, ry: h.rot };
        b.box(t, h.w, h.ht, h.d, hex(h.color));
        b.roof({ x: h.x, y: h.y + h.ht - 1, z: h.z, ry: h.rot }, h.w * 1.12, h.ht * 0.52, h.d * 1.12, hex(h.roof));
        // windows on the two long faces
        var cols = Math.max(2, Math.floor(h.w / 6)), rows = Math.max(1, Math.floor(h.ht / 7));
        for (var s = -1; s <= 1; s += 2) for (var cx = 0; cx < cols; cx++) for (var ry2 = 0; ry2 < rows; ry2++) {
          var lx = (cx - (cols - 1) / 2) * (h.w / cols) * 0.8;
          var ly = 3.4 + ry2 * 6.4;
          var lit = ((cx * 7 + ry2 * 13 + (s > 0 ? 3 : 0)) % 5) < 2;
          b.box({ x: h.x, y: h.y, z: h.z, ry: h.rot }, 0.1, 0.1, 0.1, winDark); // anchor (degenerate, harmless)
          var wx = h.x + Math.cos(h.rot) * lx + Math.sin(h.rot) * s * (h.d / 2 + 0.12);
          var wz = h.z - Math.sin(h.rot) * lx + Math.cos(h.rot) * s * (h.d / 2 + 0.12);
          b.box({ x: wx, y: h.y + ly, z: wz, ry: h.rot }, 2.0, 2.6, 0.24, lit ? winLit : winDark, lit ? 0.55 : 0);
        }
        // door
        var dx = h.x + Math.sin(h.rot) * (h.d / 2 + 0.12), dz = h.z + Math.cos(h.rot) * (h.d / 2 + 0.12);
        b.box({ x: dx, y: h.y + 2.4, z: dz, ry: h.rot }, 2.4, 4.8, 0.24, hex(0x5d3a1a));
      });
      isl.trees.forEach(function (tr) {
        var s = tr.s;
        b.cylinder({ x: tr.x, y: tr.y - 0.5, z: tr.z }, 0.55 * s, 4.4 * s, 5, trunk);
        if (tr.pine) {
          var pine = mixc(hex(0x1e6b34), hex(0x2e8b47), tr.tone);
          b.cone({ x: tr.x, y: tr.y + 3.2 * s, z: tr.z }, 3.6 * s, 8.5 * s, 7, pine);
          b.cone({ x: tr.x, y: tr.y + 7.4 * s, z: tr.z }, 2.5 * s, 6.5 * s, 7, shade(pine, 1.08));
        } else {
          var leaf = mixc(hex(0x3f9e3a), hex(0x86c93f), tr.tone);
          b.sphere({ x: tr.x, y: tr.y + 7.6 * s, z: tr.z }, 4.3 * s, 7, 5, leaf, 0, 0.88);
          b.sphere({ x: tr.x + 2.2 * s, y: tr.y + 5.6 * s, z: tr.z + 1.2 * s }, 2.9 * s, 6, 4, shade(leaf, 0.92), 0, 0.9);
        }
      });
      isl.palms.forEach(function (p) {
        var lean = p.lean, s = p.s;
        for (var seg = 0; seg < 3; seg++) {
          b.cylinder({ x: p.x + Math.sin(p.rot) * lean * seg * 3.4, y: p.y + seg * 3.6 * s, z: p.z + Math.cos(p.rot) * lean * seg * 3.4, rz: lean * 0.55 },
            0.42 * s, 4.0 * s, 5, hex(0x9a6b3f));
        }
        var tx = p.x + Math.sin(p.rot) * lean * 10.2, tz = p.z + Math.cos(p.rot) * lean * 10.2, ty = p.y + 11.4 * s;
        for (var f = 0; f < 7; f++) {
          var a = f / 7 * Math.PI * 2 + p.rot;
          b.box({ x: tx + Math.cos(a) * 3.4 * s, y: ty - 0.7 * s, z: tz + Math.sin(a) * 3.4 * s, ry: -a, rz: 0.5 },
            7.4 * s, 0.22, 1.5 * s, mixc(hex(0x2fae4e), hex(0x57c84a), (f % 3) / 2));
        }
        b.sphere({ x: tx, y: ty - 0.4, z: tz }, 0.8 * s, 6, 4, hex(0x6e4a22));
      });
      isl.rocks.forEach(function (r) {
        b.sphere({ x: r.x, y: r.y + r.s * 0.25, z: r.z, ry: r.rot }, r.s, 6, 4,
          mixc(hex(0x8d8378), hex(0xa79b8a), (r.rot % 1)), 0, 0.62);
      });
      isl.windmills.forEach(function (wm) {
        b.cylinder({ x: wm.x, y: wm.y - 1, z: wm.z }, 3.4, 30, 8, hex(0xf3ead8), 0, 2.2);
        b.cone({ x: wm.x, y: wm.y + 29, z: wm.z }, 3.6, 5.5, 8, hex(0xc0392b));
        b.box({ x: wm.x, y: wm.y + 4, z: wm.z + 3.2 }, 2.6, 5.5, 0.4, hex(0x5d3a1a));
      });
    });
    // lighthouses: red/white bands, gallery, glowing lamp
    world.lighthouses.forEach(function (lh) {
      var bands = [0xffffff, 0xd63a2f, 0xffffff, 0xd63a2f, 0xffffff];
      for (var i = 0; i < 5; i++) {
        b.cylinder({ x: lh.x, y: lh.y + i * 7.2, z: lh.z }, 4.6 - i * 0.42, 7.2, 10, hex(bands[i]), 0, 4.6 - (i + 1) * 0.42);
      }
      b.cylinder({ x: lh.x, y: lh.y + 36, z: lh.z }, 3.6, 1.6, 10, hex(0x333a44));
      b.cylinder({ x: lh.x, y: lh.y + 37.6, z: lh.z }, 2.3, 4.2, 8, hex(0xffd95e), 1.25);
      b.cone({ x: lh.x, y: lh.y + 41.8, z: lh.z }, 3.1, 3.6, 8, hex(0x27313d));
      lh.lampY = lh.y + 39.7;
    });
    // airstrips: asphalt, centreline dashes, thresholds, edge lights
    [world.runway, world.strip].forEach(function (st) {
      var t = { x: st.x, y: st.y + 0.25, z: st.z, ry: st.heading };
      b.box(t, st.width, 0.5, st.length, hex(0x3c434c));
      b.box({ x: st.x, y: st.y + 0.12, z: st.z, ry: st.heading }, st.width + 10, 0.24, st.length + 16, hex(0x9aa0a3));
      for (var i = -8; i <= 8; i++) {
        var along = i * (st.length / 18);
        b.box({ x: st.x + Math.sin(st.heading) * along, y: st.y + 0.56, z: st.z + Math.cos(st.heading) * along, ry: st.heading },
          1.6, 0.12, 11, hex(0xffffff), 0.18);
      }
      for (var e = -1; e <= 1; e += 2) for (var k = 0; k < 6; k++) {
        var off = (k - 2.5) * (st.width / 6.4);
        var endAlong = e * (st.length / 2 - 7);
        b.box({ x: st.x + Math.sin(st.heading) * endAlong + Math.cos(st.heading) * off,
                y: st.y + 0.56, z: st.z + Math.cos(st.heading) * endAlong - Math.sin(st.heading) * off, ry: st.heading },
          2.2, 0.12, 13, hex(0xffffff), 0.18);
      }
      for (var s2 = -1; s2 <= 1; s2 += 2) for (var m = 0; m <= 10; m++) {
        var al = (m / 10 - 0.5) * st.length;
        var ac = s2 * (st.width / 2 + 2.4);
        b.sphere({ x: st.x + Math.sin(st.heading) * al + Math.cos(st.heading) * ac, y: st.y + 1.0,
                   z: st.z + Math.cos(st.heading) * al - Math.sin(st.heading) * ac },
          0.85, 6, 4, hex(0xffc94d), 0.95);
      }
      // hangar + windsock pole beside each strip
      var hx = st.x + Math.cos(st.heading) * (st.width / 2 + 34), hz = st.z - Math.sin(st.heading) * (st.width / 2 + 34);
      var hy = world.heightAt(hx, hz);
      b.box({ x: hx, y: hy + 6, z: hz, ry: st.heading }, 30, 12, 38, hex(0xdfe6ea));
      b.roof({ x: hx, y: hy + 12, z: hz, ry: st.heading }, 32, 8, 40, hex(0x2471a3));
      b.box({ x: hx - Math.cos(st.heading) * 15.2, y: hy + 5.4, z: hz + Math.sin(st.heading) * 15.2, ry: st.heading },
        0.5, 10.8, 30, hex(0x5b7183));
    });
    // Aurelia church tower + town hall dome for a recognisable skyline
    var cx = -70, cz = 60, cy = world.heightAt(cx, cz);
    b.box({ x: cx, y: cy + 13, z: cz }, 15, 27, 15, hex(0xfaf3e3));
    b.cone({ x: cx, y: cy + 26.5, z: cz }, 10.5, 22, 4, hex(0x1a6e8c));
    b.box({ x: cx, y: cy + 52, z: cz }, 0.7, 7, 0.7, hex(0xffd95e), 0.7);
    b.box({ x: cx, y: cy + 53.5, z: cz }, 4.4, 0.7, 0.7, hex(0xffd95e), 0.7);
    var tx2 = 150, tz2 = 170, ty2 = world.heightAt(tx2, tz2);
    b.cylinder({ x: tx2, y: ty2, z: tz2 }, 17, 15, 10, hex(0xf2dfba));
    b.sphere({ x: tx2, y: ty2 + 15, z: tz2 }, 16.4, 10, 6, hex(0x1a9e8c), 0, 0.72);
    b.cylinder({ x: tx2, y: ty2 + 26, z: tz2 }, 1.1, 7, 6, hex(0xffd95e), 0.6);
    return b;
  }

  function buildClouds(world) {
    var b = new G.Builder();
    world.clouds.forEach(function (c) {
      for (var i = 0; i < c.puffs; i++) {
        var a = i * 2.4, rr = c.s * 0.34 * (i % 3);
        b.sphere({ x: c.x + Math.cos(a) * rr, y: c.y + (i % 2) * c.s * 0.1, z: c.z + Math.sin(a) * rr * 0.7 },
          c.s * (0.42 - i * 0.03), 8, 5, hex(0xffffff), 0.30, 0.66);
      }
    });
    return b;
  }

  // ---- the Kestrel: red/cream high-wing floatplane, built nose = +Z ----
  function buildPlane(propAngle, rudder, aileron, hideProp) {
    var b = new G.Builder();
    var red = hex(0xd62828), cream = hex(0xfff4dd), dark = hex(0x27313d),
        glass = hex(0x9fd8ef), metal = hex(0xb9c4cc), gold = hex(0xffb703);
    // fuselage: tapered segments (cylinder axis Y -> rotate rx 90deg to lie along Z)
    var segs = [
      // [zCentre, length, rBack, rFront]
      [4.6, 2.6, 1.28, 1.05], [2.2, 2.6, 1.42, 1.30], [-0.4, 2.8, 1.30, 1.44],
      [-3.0, 2.6, 0.92, 1.30], [-5.4, 2.4, 0.52, 0.92], [-7.3, 1.8, 0.24, 0.52]
    ];
    segs.forEach(function (s, i) {
      b.cylinder({ x: 0, y: 0, z: s[0] - s[1] / 2, rx: Math.PI / 2 }, s[2], s[1], 12,
        i === 1 ? cream : red, 0, s[3]);
    });
    // cheatline stripe + belly
    b.box({ x: 0, y: -0.55, z: 0.6 }, 2.62, 0.5, 7.6, gold);
    b.box({ x: 0, y: -1.18, z: 0.2 }, 1.9, 0.5, 6.4, cream);
    // engine cowling + intake + exhausts
    b.cylinder({ x: 0, y: 0, z: 5.35, rx: Math.PI / 2 }, 1.06, 1.1, 12, red, 0, 0.88);
    b.box({ x: 0, y: -0.72, z: 6.15 }, 1.15, 0.55, 0.8, dark);
    b.cylinder({ x: 1.05, y: -0.55, z: 4.45, rx: Math.PI / 2 }, 0.17, 1.5, 6, metal);
    b.cylinder({ x: -1.05, y: -0.55, z: 4.45, rx: Math.PI / 2 }, 0.17, 1.5, 6, metal);
    // cabin glasshouse
    b.box({ x: 0, y: 1.05, z: 1.15, rx: -0.16 }, 2.15, 1.25, 3.5, glass, 0.22);
    b.box({ x: 0, y: 1.72, z: 0.9 }, 2.3, 0.28, 3.9, red);
    // cabin window frames
    [-1.09, 1.09].forEach(function (sx) {
      b.box({ x: sx, y: 1.02, z: 2.15 }, 0.1, 1.15, 1.15, glass, 0.25);
      b.box({ x: sx, y: 1.02, z: 0.55 }, 0.1, 1.15, 1.35, glass, 0.25);
      b.box({ x: sx, y: 1.02, z: 1.35 }, 0.12, 1.3, 0.22, cream);
    });
    // main wing (high, slight dihedral via two panels) + tips + ailerons
    [1, -1].forEach(function (s) {
      b.box({ x: s * 3.1, y: 1.98, z: 0.9, rz: s * 0.045 }, 6.2, 0.36, 3.15, cream);
      b.box({ x: s * 8.6, y: 2.22, z: 0.72, rz: s * 0.045 }, 5.2, 0.3, 2.35, cream);
      b.box({ x: s * 10.9, y: 2.32, z: 0.68, rz: s * 0.045 }, 1.5, 0.34, 2.25, red);
      b.box({ x: s * 5.6, y: 1.8, z: 0.9, rz: s * 0.045 }, 11.2, 0.1, 2.2, gold);
      b.box({ x: s * 5.6, y: 2.16, z: 2.32, rz: s * 0.045 }, 11.0, 0.3, 0.34, red);
      b.box({ x: s * 8.6, y: 2.02, z: -0.95, rz: s * (0.045 + (aileron || 0) * 0.35) }, 4.6, 0.2, 0.85, red);
      // wing struts
      b.box({ x: s * 2.6, y: 0.55, z: 1.7, rz: s * 0.85 }, 4.6, 0.22, 0.22, metal);
      b.box({ x: s * 2.6, y: 0.55, z: 0.1, rz: s * 0.85 }, 4.6, 0.22, 0.22, metal);
      // nav light
      b.sphere({ x: s * 11.65, y: 2.32, z: 0.85 }, 0.3, 6, 4, s > 0 ? hex(0x2bff62) : hex(0xff2b2b), 1.4);
    });
    b.box({ x: 0, y: 2.02, z: 0.85 }, 3.4, 0.4, 3.1, red);
    [1, -1].forEach(function (s) {
      b.box({ x: s * 6.4, y: 2.28, z: 0.85, rz: s * 0.045 }, 2.0, 0.12, 2.92, red);
      b.box({ x: s * 3.4, y: 2.15, z: 0.85, rz: s * 0.045 }, 1.1, 0.12, 2.92, gold);
    });
    // tail: fin, rudder, stabilizer, elevators
    b.box({ x: 0, y: 1.3, z: -7.15, rx: 0.22 }, 0.34, 2.5, 2.5, red);
    b.box({ x: 0, y: 1.75, z: -8.15, ry: rudder || 0 }, 0.28, 2.7, 1.15, cream);
    b.box({ x: 0, y: 2.5, z: -7.6 }, 0.4, 0.45, 2.2, gold);
    [1, -1].forEach(function (s) {
      b.box({ x: s * 2.15, y: 0.55, z: -7.35 }, 4.3, 0.26, 1.9, cream);
      b.box({ x: s * 4.15, y: 0.55, z: -7.35 }, 0.9, 0.3, 1.9, red);
    });
    // floats + struts + spreader bars
    [1, -1].forEach(function (s) {
      b.cylinder({ x: s * 2.05, y: -2.85, z: 0.7, rx: Math.PI / 2 }, 0.52, 3.4, 9, red, 0, 0.18);
      b.cylinder({ x: s * 2.05, y: -2.85, z: -2.7, rx: Math.PI / 2 }, 0.55, 3.6, 9, cream, 0, 0.52);
      b.cylinder({ x: s * 2.05, y: -2.85, z: -4.6, rx: Math.PI / 2 }, 0.30, 2.0, 9, red, 0, 0.55);
      b.box({ x: s * 2.05, y: -2.28, z: 0.2 }, 1.0, 0.22, 6.8, gold);
      b.box({ x: s * 1.35, y: -1.75, z: 2.3, rz: s * 0.62 }, 2.9, 0.24, 0.24, metal);
      b.box({ x: s * 1.35, y: -1.75, z: -1.6, rz: s * 0.62 }, 2.9, 0.24, 0.24, metal);
      b.box({ x: s * 1.5, y: -1.9, z: 0.4, rx: 0.5, rz: s * 0.45 }, 0.22, 2.6, 0.22, metal);
    });
    b.box({ x: 0, y: -2.6, z: 2.3 }, 4.3, 0.22, 0.22, metal);
    b.box({ x: 0, y: -2.6, z: -1.6 }, 4.3, 0.22, 0.22, metal);
    // propeller: spinner, 3 blades, translucent disc hint (thin pale ring)
    b.cone({ x: 0, y: 0, z: 5.95, rx: Math.PI / 2 }, 0.52, 1.25, 10, gold);
    for (var i = 0; i < (hideProp ? 0 : 3); i++) {
      var a = propAngle + i * Math.PI * 2 / 3;
      b.box({ x: Math.cos(a) * 1.7, y: Math.sin(a) * 1.7, z: 6.62, rz: a + Math.PI / 2, ry: 0.42 },
        0.5, 3.0, 0.13, hex(0x4a3423));
      b.box({ x: Math.cos(a) * 2.95, y: Math.sin(a) * 2.95, z: 6.62, rz: a + Math.PI / 2, ry: 0.42 },
        0.52, 0.65, 0.15, gold);
    }
    // registration flash on fin + beacon
    b.sphere({ x: 0, y: 2.85, z: -7.6 }, 0.24, 6, 4, hex(0xff4040), 1.5);
    return b;
  }

  function buildBoat(boat, time) {
    var b = new G.Builder();
    var bob = Math.sin(time * 1.3 + boat.x * 0.01) * 0.35;
    var t = { x: boat.x, y: bob, z: boat.z, ry: boat.heading, rz: Math.sin(time * 0.9 + boat.z * 0.01) * 0.05 };
    var hull = hex(boat.hull);
    b.box({ x: t.x, y: t.y + 1.1, z: t.z, ry: t.ry, rz: t.rz }, 4.6, 2.2, 13, hull);
    b.cone({ x: t.x + Math.sin(t.ry) * 8.6, y: t.y + 0.2, z: t.z + Math.cos(t.ry) * 8.6, ry: t.ry, rx: Math.PI / 2 },
      2.25, 4.6, 4, hull);
    b.box({ x: t.x, y: t.y + 2.35, z: t.z, ry: t.ry }, 4.9, 0.4, 13.4, hex(0xfff4dd));
    if (boat.sail) {
      b.cylinder({ x: t.x, y: t.y + 2.2, z: t.z, ry: t.ry }, 0.22, 13, 5, hex(0x7a4a28));
      var mx = t.x, mz = t.z;
      var fx = Math.sin(t.ry), fz = Math.cos(t.ry);
      var top = [mx, t.y + 14.8, mz];
      b.tri(top, [mx - fx * 6.4, t.y + 3.0, mz - fz * 6.4], [mx, t.y + 3.0, mz], hex(0xffffff), 0.12);
      b.tri(top, [mx, t.y + 3.0, mz], [mx + fx * 4.6, t.y + 3.0, mz + fz * 4.6], hex(0xffd95e), 0.12);
      b.box({ x: mx, y: t.y + 15.3, z: mz, ry: t.ry }, 0.14, 1.1, 2.2, hex(0xd62828), 0.3);
    } else {
      b.box({ x: t.x - Math.sin(t.ry) * 1.5, y: t.y + 4.1, z: t.z - Math.cos(t.ry) * 1.5, ry: t.ry },
        3.6, 3.2, 5.2, hex(0xffffff));
      b.box({ x: t.x - Math.sin(t.ry) * 1.5, y: t.y + 5.9, z: t.z - Math.cos(t.ry) * 1.5, ry: t.ry },
        3.9, 0.4, 5.6, hex(0x2471a3));
      b.cylinder({ x: t.x - Math.sin(t.ry) * 4.4, y: t.y + 5.4, z: t.z - Math.cos(t.ry) * 4.4 },
        0.5, 3.6, 6, hex(0x333a44));
    }
    // wake
    b.box({ x: t.x - Math.sin(t.ry) * 11, y: 0.32, z: t.z - Math.cos(t.ry) * 11, ry: t.ry },
      3.4, 0.14, 10, hex(0xeaf7ff), 0.3);
    return b;
  }

  function buildWindmillBlades(wm, time) {
    var b = new G.Builder();
    var hubY = wm.y + 26.5, hubZ = wm.z + 4.4;
    b.sphere({ x: wm.x, y: hubY, z: hubZ }, 1.15, 7, 5, hex(0xc0392b));
    for (var i = 0; i < 4; i++) {
      var a = time * 0.9 + wm.phase + i * Math.PI / 2;
      b.box({ x: wm.x + Math.cos(a) * 6.8, y: hubY + Math.sin(a) * 6.8, z: hubZ, rz: a },
        12.6, 2.1, 0.3, hex(0xfff8ea));
      b.box({ x: wm.x + Math.cos(a) * 12.2, y: hubY + Math.sin(a) * 12.2, z: hubZ, rz: a },
        1.9, 2.3, 0.34, hex(0xd62828));
    }
    return b;
  }

  function createRenderer(canvas, world) {
    var gl = canvas.getContext('webgl', { antialias: true, preserveDrawingBuffer: true });
    if (!gl) throw new Error('WebGL unavailable');
    var solid = G.program(gl, G.SHADERS.VERT, G.SHADERS.FRAG);
    var sky = G.program(gl, G.SHADERS.SKY_VERT, G.SHADERS.SKY_FRAG);
    var water = G.program(gl, G.SHADERS.WATER_VERT, G.SHADERS.WATER_FRAG);
    var pts = G.program(gl, G.SHADERS.PTS_VERT, G.SHADERS.PTS_FRAG);

    var terrainMesh = buildTerrain(world).build(gl);
    var propsMesh = buildProps(world).build(gl);
    var cloudMesh = buildClouds(world).build(gl);

    // sea: one huge quad, shader does the sparkle
    var seaB = new G.Builder();
    var S = 9000;
    seaB.quad([-S, 0, -S], [-S, 0, S], [S, 0, S], [S, 0, -S], hex(0x0a5a8a));
    var seaMesh = seaB.build(gl);
    var skyBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, skyBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

    function bindMesh(prog, mesh) {
      function attr(name, buf, size) {
        var loc = prog.a[name];
        if (loc == null || loc < 0) return;
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
      }
      attr('aPos', mesh.pos, 3); attr('aNorm', mesh.norm, 3);
      attr('aCol', mesh.col, 3); attr('aGlow', mesh.glow, 1);
    }
    function drawMesh(prog, mesh, vp, model, pal, cam, alpha) {
      gl.useProgram(prog.prog);
      gl.uniformMatrix4fv(prog.u.uMVP, false, G.matMul(vp, model));
      gl.uniformMatrix4fv(prog.u.uModel, false, model);
      gl.uniform3fv(prog.u.uSunDir, pal.sunNorm);
      gl.uniform3fv(prog.u.uSunCol, pal.sunCol);
      gl.uniform3fv(prog.u.uCam, cam);
      gl.uniform3fv(prog.u.uFogCol, pal.fog);
      gl.uniform1f(prog.u.uFogFar, pal.fogFar);
      gl.uniform1f(prog.u.uAlpha, alpha == null ? 1 : alpha);
      bindMesh(prog, mesh);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
    }
    function drawBuilder(builder, vp, model, pal, cam, alpha) {
      var mesh = builder.build(gl);
      drawMesh(solid, mesh, vp, model, pal, cam, alpha);
      gl.deleteBuffer(mesh.pos); gl.deleteBuffer(mesh.norm);
      gl.deleteBuffer(mesh.col); gl.deleteBuffer(mesh.glow);
    }

    var particles = [];   // {x,y,z,vx,vy,vz,life,maxLife,col,size}
    function spawnParticle(p) { if (particles.length < 900) particles.push(p); }
    function drawParticles(vp, dt) {
      for (var i = particles.length - 1; i >= 0; i--) {
        var p = particles[i];
        p.life -= dt;
        if (p.life <= 0) { particles.splice(i, 1); continue; }
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        p.vy += (p.buoy || 0) * dt;
      }
      if (!particles.length) return;
      var pos = [], col = [], size = [];
      particles.forEach(function (p) {
        pos.push(p.x, p.y, p.z); col.push(p.col[0], p.col[1], p.col[2]);
        size.push(p.size * (0.6 + 0.7 * (1 - p.life / p.maxLife)));
      });
      gl.useProgram(pts.prog);
      gl.uniformMatrix4fv(pts.u.uMVP, false, vp);
      function attr(name, arr, n) {
        var buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.DYNAMIC_DRAW);
        gl.enableVertexAttribArray(pts.a[name]);
        gl.vertexAttribPointer(pts.a[name], n, gl.FLOAT, false, 0, 0);
        return buf;
      }
      var b1 = attr('aPos', pos, 3), b2 = attr('aCol', col, 3), b3 = attr('aSize', size, 1);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.drawArrays(gl.POINTS, 0, particles.length);
      gl.depthMask(true); gl.disable(gl.BLEND);
      gl.deleteBuffer(b1); gl.deleteBuffer(b2); gl.deleteBuffer(b3);
    }

    // state: {plane, palette, camPos, camTarget, camUp, time, dt, rings, nextRing,
    //         pads, crates, showPlane, objective, beacons}
    function draw(state) {
      var w = canvas.width, h = canvas.height;
      gl.viewport(0, 0, w, h);
      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      var pal = state.palette;
      pal.sunNorm = G.norm3(pal.sun);
      var proj = G.matPerspective(1.08, w / h, 0.5, 14000);
      var view = G.matLookAt(state.camPos, state.camTarget, state.camUp || [0, 1, 0]);
      var vp = G.matMul(proj, view);
      var ident = G.matIdentity();

      // sky
      gl.depthMask(false);
      gl.useProgram(sky.prog);
      gl.uniform3fv(sky.u.uTop, pal.skyTop); gl.uniform3fv(sky.u.uMid, pal.skyMid);
      gl.uniform3fv(sky.u.uBot, pal.skyBot); gl.uniform3fv(sky.u.uSunDir, pal.sunNorm);
      gl.uniformMatrix4fv(sky.u.uInvVP, false, G.matInvert(vp));
      gl.uniform3fv(sky.u.uCam, state.camPos);
      gl.bindBuffer(gl.ARRAY_BUFFER, skyBuf);
      gl.enableVertexAttribArray(sky.a.aXY);
      gl.vertexAttribPointer(sky.a.aXY, 2, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.depthMask(true);
      gl.clear(gl.DEPTH_BUFFER_BIT);

      // sea
      gl.useProgram(water.prog);
      gl.uniformMatrix4fv(water.u.uMVP, false, vp);
      gl.uniform3fv(water.u.uCam, state.camPos);
      gl.uniform3fv(water.u.uSunDir, pal.sunNorm);
      gl.uniform3fv(water.u.uFogCol, pal.fog);
      gl.uniform1f(water.u.uFogFar, pal.fogFar);
      gl.uniform1f(water.u.uTime, state.time);
      gl.bindBuffer(gl.ARRAY_BUFFER, seaMesh.pos);
      gl.enableVertexAttribArray(water.a.aPos);
      gl.vertexAttribPointer(water.a.aPos, 3, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, seaMesh.count);

      drawMesh(solid, terrainMesh, vp, ident, pal, state.camPos);
      drawMesh(solid, propsMesh, vp, ident, pal, state.camPos);

      // clouds drift slowly, wrap around the archipelago
      var drift = (state.time * 4.5) % 5200;
      drawMesh(solid, cloudMesh, vp, G.matTranslateScale(drift - 2600, 0, 0, 1), pal, state.camPos, 0.96);
      drawMesh(solid, cloudMesh, vp, G.matTranslateScale(drift - 2600 + 5200, 0, 0, 1), pal, state.camPos, 0.96);

      // boats + windmill blades
      world.boats.forEach(function (boat) {
        drawBuilder(buildBoat(boat, state.time), vp, ident, pal, state.camPos);
      });
      world.islands.forEach(function (isl) {
        isl.windmills.forEach(function (wm) {
          drawBuilder(buildWindmillBlades(wm, state.time), vp, ident, pal, state.camPos);
        });
      });
      // lighthouse beams (soft translucent cones sweeping)
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      world.lighthouses.forEach(function (lh, i) {
        var a = state.time * 0.45 + i * 1.7;
        var bb = new G.Builder();
        var ex = lh.x + Math.cos(a) * 330, ez = lh.z + Math.sin(a) * 330;
        bb.cone({ x: lh.x, y: lh.lampY, z: lh.z, ry: -a + Math.PI / 2, rx: Math.PI / 2 + 0.06 },
          1.2, 330, 8, hex(0xfff3b0), 0.9, 34);
        drawBuilder(bb, vp, ident, pal, state.camPos, 0.16);
        void ex; void ez;
      });
      gl.depthMask(true); gl.disable(gl.BLEND);

      // birds: little flapping Vs
      var birdB = new G.Builder();
      world.birds.forEach(function (flock) {
        for (var i = 0; i < flock.n; i++) {
          var a = state.time * 0.11 + flock.phase + i * 0.16;
          var bx = flock.cx + Math.cos(a) * flock.r + (i % 3 - 1) * 9;
          var bz = flock.cz + Math.sin(a) * flock.r + Math.floor(i / 3) * 10;
          var by = flock.y + Math.sin(state.time * 2 + i) * 2.5;
          var flap = Math.sin(state.time * 9 + i * 1.3) * 0.85;
          var hd = a + Math.PI / 2;
          birdB.box({ x: bx, y: by, z: bz, ry: -hd, rz: flap }, 4.6, 0.16, 1.15, hex(0xffffff), 0.15);
          birdB.box({ x: bx, y: by, z: bz, ry: -hd, rz: -flap }, 4.6, 0.16, 1.15, hex(0xf2f2f2), 0.15);
        }
      });
      drawBuilder(birdB, vp, ident, pal, state.camPos);

      // mission rings
      if (state.rings) {
        state.rings.forEach(function (r, i) {
          if (r.done) return;
          var isNext = i === state.nextRing;
          var pulse = isNext ? 1 + Math.sin(state.time * 4.2) * 0.045 : 1;
          var rb = new G.Builder();
          rb.torus({ x: 0, y: 0, z: 0 }, r.r, isNext ? 2.1 : 1.5, 36, 8,
            isNext ? hex(0xffb703) : hex(0xff8c42), isNext ? 1.05 : 0.55);
          // pennant flags around the rim
          for (var f = 0; f < 8; f++) {
            var fa = f / 8 * Math.PI * 2 + state.time * (isNext ? 0.7 : 0.15);
            rb.box({ x: Math.cos(fa) * r.r, y: Math.sin(fa) * r.r, z: 0, rz: fa },
              5.2, 3.0, 0.3, f % 2 ? hex(0xd62828) : hex(0xffffff), 0.3);
          }
          drawBuilder(rb, vp, G.matCompose(r.x, r.y, r.z, r.heading, 0, 0, pulse), pal, state.camPos);
        });
      }
      // cargo pads: target rings on the ground + light pillar on the active pad
      if (state.pads) {
        state.pads.forEach(function (pad, i) {
          var y = world.heightAt(pad.x, pad.z);
          var pb = new G.Builder();
          pb.cylinder({ x: pad.x, y: y + 0.4, z: pad.z }, 30, 0.8, 24, hex(0xffffff), 0.25);
          pb.cylinder({ x: pad.x, y: y + 0.9, z: pad.z }, 21, 0.8, 24, hex(0xd62828), 0.3);
          pb.cylinder({ x: pad.x, y: y + 1.4, z: pad.z }, 12, 0.8, 20, hex(0xffffff), 0.25);
          pb.cylinder({ x: pad.x, y: y + 1.9, z: pad.z }, 5, 0.8, 14, hex(0xffb703), 0.6);
          drawBuilder(pb, vp, ident, pal, state.camPos);
          if (i === state.nextPad && !pad.done) {
            gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
            var pillar = new G.Builder();
            pillar.cylinder({ x: pad.x, y: y, z: pad.z }, 7, 260, 10, hex(0xffd95e), 1.1);
            drawBuilder(pillar, vp, ident, pal, state.camPos, 0.20);
            gl.depthMask(true); gl.disable(gl.BLEND);
          }
        });
      }
      // falling / landed crates
      if (state.crates) {
        state.crates.forEach(function (c) {
          var cb = new G.Builder();
          cb.box({ x: c.x, y: c.y, z: c.z, ry: c.rot, rz: c.tilt }, 4.4, 4.4, 4.4, hex(0xb07a3f));
          cb.box({ x: c.x, y: c.y, z: c.z, ry: c.rot, rz: c.tilt }, 4.7, 1.1, 4.7, hex(0xd62828));
          if (!c.landed) {
            cb.cone({ x: c.x, y: c.y + 4.6, z: c.z }, 5.6, 3.0, 9, hex(0xff8c42), 0.15, 0.6);
          }
          drawBuilder(cb, vp, ident, pal, state.camPos);
        });
      }
      // objective beacon marker (floating diamond)
      if (state.objective) {
        var o = state.objective;
        var ob = new G.Builder();
        var bobY = o.y + Math.sin(state.time * 2.6) * 4;
        ob.cone({ x: o.x, y: bobY, z: o.z, ry: state.time * 1.8 }, 6.5, 11, 4, hex(0xffb703), 1.15);
        ob.cone({ x: o.x, y: bobY, z: o.z, ry: state.time * 1.8, rx: Math.PI }, 6.5, 11, 4, hex(0xff8c42), 1.0);
        drawBuilder(ob, vp, ident, pal, state.camPos);
      }

      // the plane itself
      if (state.showPlane !== false && state.plane) {
        var p = state.plane;
        var model = G.matCompose(p.x, p.y, p.z, p.heading, p.pitch, -p.bank, 1.32);
        drawBuilder(buildPlane(p.propAngle, state.rudder || 0, state.aileron || 0, state.cockpit),
          vp, model, pal, state.camPos);
        // soft blob shadow on terrain/water below
        var gy = Math.max(world.heightAt(p.x, p.z), 0);
        var agl = p.y - gy;
        if (agl < 420) {
          gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
          var sb = new G.Builder();
          var sr = 15 + agl * 0.05;
          sb.cylinder({ x: p.x, y: gy + 0.7, z: p.z }, sr, 0.5, 18, hex(0x06283d), 0);
          drawBuilder(sb, vp, ident, pal, state.camPos, Math.max(0.05, 0.34 - agl / 1400));
          gl.depthMask(true); gl.disable(gl.BLEND);
        }
      }

      drawParticles(vp, state.dt || 0.016);
    }

    return { draw: draw, spawnParticle: spawnParticle, gl: gl };
  }

  root.KDRenderer = { createRenderer: createRenderer, buildPlane: buildPlane };
})(typeof window !== 'undefined' ? window : globalThis);
