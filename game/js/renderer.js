/* Kestrel Drift II — Canvas2D pseudo-3D renderer: archipelago, plane, cockpit. */
(function (root) {
  'use strict';
  var PALETTES = {
    golden: { sky: ['#2e4a7a', '#7a6aa8', '#e88a5a', '#ffc46b'], sea: ['#1d5f7a', '#0d3a55'], sun: '#ffd98a',
      sunAz: -0.36, sunEl: 0.16, sand: '#e8c98f', grass: '#5d9c52', grass2: '#3f7d43', rock: '#8a6a52',
      cloud: 'rgba(255,214,190,', cloudShade: 'rgba(190,130,160,', fog: 'rgba(255,190,130,', night: 0 },
    day: { sky: ['#2f7fd0', '#6db7e8', '#bfe6f5', '#eaf7ff'], sea: ['#1b8ab0', '#0d5a80'], sun: '#fff3c4',
      sunAz: 0.5, sunEl: 0.62, sand: '#f2dda6', grass: '#62b356', grass2: '#43904a', rock: '#9a7a5c',
      cloud: 'rgba(255,255,255,', cloudShade: 'rgba(170,200,225,', fog: 'rgba(210,240,255,', night: 0 },
    storm: { sky: ['#232c3d', '#3d4a5e', '#5e6d7d', '#8b98a3'], sea: ['#274b5c', '#122c3a'], sun: '#cfd8dc',
      sunAz: 0.3, sunEl: 0.4, sand: '#b8a888', grass: '#4a7a4c', grass2: '#33573a', rock: '#6a5a4c',
      cloud: 'rgba(120,135,155,', cloudShade: 'rgba(70,85,105,', fog: 'rgba(140,160,175,', night: 0.25 },
    night: { sky: ['#050a1e', '#0d1b3d', '#1c2f5e', '#33477a'], sea: ['#0d2c4a', '#061a30'], sun: '#f4f0dc',
      sunAz: 0.85, sunEl: 0.5, sand: '#8a7a5e', grass: '#2c5a3c', grass2: '#1e4230', rock: '#4c4038',
      cloud: 'rgba(90,110,160,', cloudShade: 'rgba(45,60,100,', fog: 'rgba(60,85,140,', night: 1 }
  };

  function Renderer(canvas) { this.cv = canvas; this.ctx = canvas.getContext('2d'); this.W = 1280; this.H = 720; }
  Renderer.prototype.resize = function () {
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    this.W = window.innerWidth; this.H = window.innerHeight;
    this.cv.width = this.W * dpr; this.cv.height = this.H * dpr;
    this.cv.style.width = this.W + 'px'; this.cv.style.height = this.H + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  function makeProjector(cam, W, H) {
    var f = H * 0.92, sinH = Math.sin(cam.heading), cosH = Math.cos(cam.heading);
    var pitch = cam.pitch || 0, sinP = Math.sin(pitch), cosP = Math.cos(pitch);
    return function (x, y, z) {
      var dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
      var cx = dx * cosH - dz * sinH;
      var cz = dx * sinH + dz * cosH;
      var cy = dy * cosP - cz * sinP;
      var fz = dy * sinP + cz * cosP;
      if (fz < 6) return null;
      return { x: W / 2 + cx * f / fz, y: H / 2 - cy * f / fz, s: f / fz, d: fz };
    };
  }

  Renderer.prototype.draw = function (st) {
    var ctx = this.ctx, W = this.W, H = this.H;
    var pal = PALETTES[st.palette] || PALETTES.golden;
    var plane = st.plane, t = st.t;
    var cam;
    if (st.view === 'cockpit') {
      cam = { x: plane.x, y: plane.y + 3, z: plane.z, heading: plane.heading, pitch: plane.pitch * 0.8 - 0.03 };
    } else {
      var back = 46, up = 15;
      cam = { x: plane.x - Math.sin(plane.heading) * back, y: plane.y + up,
        z: plane.z - Math.cos(plane.heading) * back, heading: plane.heading, pitch: -0.10 + plane.pitch * 0.45 };
    }
    var P = makeProjector(cam, W, H);
    this.P = P; this.cam = cam; this.pal = pal;

    this.drawSky(st, pal, cam);
    this.drawSea(st, pal, cam, P);
    this.drawClouds(st, pal, P, true);
    this.drawIslands(st, pal, P, cam);
    this.drawBoats(st, pal, P, t);
    this.drawObjectives(st, pal, P, t);
    this.drawBirds(st, pal, P, t);
    this.drawClouds(st, pal, P, false);
    this.drawParticles(st, P);
    if (st.palette === 'storm') this.drawRain(st, t);
    if (st.view === 'cockpit') this.drawCockpit(st, pal);
    else this.drawPlane(st, pal);
    // warm vignette
    var vg = ctx.createRadialGradient(W/2, H/2, H*0.42, W/2, H/2, H*0.95);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(10,8,24,0.34)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  };

  Renderer.prototype.drawSky = function (st, pal, cam) {
    var ctx = this.ctx, W = this.W, H = this.H;
    var g = ctx.createLinearGradient(0, 0, 0, H * 0.72);
    g.addColorStop(0, pal.sky[0]); g.addColorStop(0.45, pal.sky[1]);
    g.addColorStop(0.78, pal.sky[2]); g.addColorStop(1, pal.sky[3]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    var horizon = H / 2 + Math.tan(-(cam.pitch || 0)) * H * 0.92;
    this.horizon = horizon;
    if (pal.night > 0.5) { // stars
      ctx.fillStyle = '#ffffff';
      for (var i = 0; i < 220; i++) {
        var sx = (i * 173.3) % W, sy = (i * 97.7) % (H * 0.55);
        ctx.globalAlpha = 0.25 + ((i * 37) % 10) / 14;
        ctx.fillRect(sx, sy, i % 7 === 0 ? 2.4 : 1.4, i % 7 === 0 ? 2.4 : 1.4);
      }
      ctx.globalAlpha = 1;
    }
    // sun / moon positioned by azimuth relative to heading
    var rel = pal.sunAz - cam.heading;
    while (rel > Math.PI) rel -= Math.PI * 2; while (rel < -Math.PI) rel += Math.PI * 2;
    if (Math.abs(rel) < 1.5) {
      var sx2 = W / 2 + Math.tan(rel) * H * 0.92;
      var sy2 = horizon - pal.sunEl * H * 0.92;
      var glow = ctx.createRadialGradient(sx2, sy2, 4, sx2, sy2, H * 0.42);
      glow.addColorStop(0, pal.night > 0.5 ? 'rgba(230,235,255,0.5)' : 'rgba(255,205,120,0.75)');
      glow.addColorStop(1, 'rgba(255,205,120,0)');
      ctx.fillStyle = glow; ctx.fillRect(sx2 - H*0.42, sy2 - H*0.42, H*0.84, H*0.84);
      ctx.beginPath(); ctx.arc(sx2, sy2, pal.night > 0.5 ? 30 : 42, 0, 6.29);
      ctx.fillStyle = pal.sun; ctx.fill();
      if (pal.night > 0.5) { ctx.beginPath(); ctx.arc(sx2 - 13, sy2 - 8, 25, 0, 6.29);
        ctx.fillStyle = pal.sky[1]; ctx.globalAlpha = 0.55; ctx.fill(); ctx.globalAlpha = 1; }
      this.sunScreen = { x: sx2, y: sy2 };
    } else this.sunScreen = null;
    if (st.palette === 'storm' && (st.t % 7) < 0.09) { ctx.fillStyle = 'rgba(220,230,255,0.28)'; ctx.fillRect(0, 0, W, H); }
  };

  Renderer.prototype.drawSea = function (st, pal, cam, P) {
    var ctx = this.ctx, W = this.W, H = this.H, horizon = Math.max(0, Math.min(H, this.horizon));
    var g = ctx.createLinearGradient(0, horizon, 0, H);
    g.addColorStop(0, pal.sea[0]); g.addColorStop(1, pal.sea[1]);
    ctx.fillStyle = g; ctx.fillRect(0, horizon, W, H - horizon);
    // sun glitter path
    if (this.sunScreen && pal.night < 0.5) {
      var grd = ctx.createLinearGradient(0, horizon, 0, H);
      grd.addColorStop(0, 'rgba(255,190,110,0.34)'); grd.addColorStop(1, 'rgba(255,190,110,0)');
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.moveTo(this.sunScreen.x - 26, horizon); ctx.lineTo(this.sunScreen.x + 26, horizon);
      ctx.lineTo(this.sunScreen.x + W * 0.07, H); ctx.lineTo(this.sunScreen.x - W * 0.07, H);
      ctx.closePath(); ctx.fill();
    }
    // projected wave sparkles on a world grid around the camera
    var step = 260, range = 5200;
    var gx0 = Math.round((cam.x - range) / step), gx1 = Math.round((cam.x + range) / step);
    var gz0 = Math.round((cam.z - range) / step), gz1 = Math.round((cam.z + range) / step);
    ctx.lineWidth = 1.6;
    for (var gx = gx0; gx <= gx1; gx++) for (var gz = gz0; gz <= gz1; gz++) {
      var hsh = Math.sin(gx * 127.1 + gz * 311.7) * 43758.5;
      var frac = hsh - Math.floor(hsh);
      if (frac < 0.45) continue;
      var wx = gx * step + frac * 160, wz = gz * step + ((frac * 7) % 1) * 160;
      var p = P(wx, 0, wz); if (!p || p.x < -60 || p.x > W + 60 || p.y < horizon || p.y > H + 20) continue;
      var len = Math.min(46, 26 * p.s);
      var tw = 0.5 + 0.5 * Math.sin(st.t * 1.7 + frac * 40);
      ctx.strokeStyle = pal.night > 0.5 ? 'rgba(160,190,255,' + (0.10 + tw * 0.16) + ')'
        : 'rgba(255,255,255,' + (0.08 + tw * 0.22) + ')';
      ctx.beginPath(); ctx.moveTo(p.x - len / 2, p.y); ctx.lineTo(p.x + len / 2, p.y); ctx.stroke();
    }
  };

  function poly(ctx, pts, fill) {
    if (pts.length < 3) return;
    ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  }

  Renderer.prototype.drawIslands = function (st, pal, P, cam) {
    var ctx = this.ctx, W = this.W, H = this.H;
    var islands = st.world.islands.slice().sort(function (a, b) {
      var da = (a.x-cam.x)*(a.x-cam.x) + (a.z-cam.z)*(a.z-cam.z);
      var db = (b.x-cam.x)*(b.x-cam.x) + (b.z-cam.z)*(b.z-cam.z);
      return db - da;
    });
    for (var ii = 0; ii < islands.length; ii++) {
      var isl = islands[ii];
      var centre = P(isl.x, isl.h * 0.4, isl.z);
      if (!centre && Math.hypot(isl.x - cam.x, isl.z - cam.z) > isl.r + 400) continue;
      var N = 30, rim = [], mid = [], i, a;
      for (i = 0; i < N; i++) {
        a = i / N * Math.PI * 2;
        var wob = 1 + 0.10 * Math.sin(a * 3 + isl.seed) + 0.06 * Math.sin(a * 5 + isl.seed * 2);
        var rx = isl.x + Math.cos(a) * isl.r * wob, rz = isl.z + Math.sin(a) * isl.r * wob;
        var rp = P(rx, 2, rz); if (rp) rim.push(rp);
        var mx = isl.x + Math.cos(a) * isl.r * 0.62 * wob, mz = isl.z + Math.sin(a) * isl.r * 0.62 * wob;
        var mp = P(mx, isl.h * 0.55, mz); if (mp) mid.push(mp);
      }
      // foam ring + sand + grass skirt
      ctx.beginPath();
      rim.forEach(function (p, k) { k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); });
      ctx.closePath(); ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 3; ctx.stroke();
      poly(ctx, rim, pal.sand);
      var skirt = rim.map(function (p) { return { x: p.x, y: p.y - Math.max(2, isl.h * 0.10 * p.s) }; });
      poly(ctx, skirt, isl.kind === 'desert' ? '#d9b877' : pal.grass);
      // peak facets
      var summit = P(isl.x, isl.h, isl.z);
      if (summit && mid.length > 4) {
        for (i = 0; i < mid.length; i++) {
          var p1 = mid[i], p2 = mid[(i + 1) % mid.length];
          var shade = (i % 2 === 0);
          var col = isl.kind === 'volcano' ? (shade ? '#6e5546' : '#57423a')
            : isl.kind === 'desert' ? (shade ? '#e3c07e' : '#cda35e')
            : (shade ? pal.grass : pal.grass2);
          poly(ctx, [p1, p2, summit], col);
        }
        if (isl.kind === 'volcano') {
          ctx.beginPath(); ctx.ellipse(summit.x, summit.y, Math.max(4, 90 * summit.s), Math.max(2, 30 * summit.s), 0, 0, 6.29);
          ctx.fillStyle = '#ff7a33'; ctx.fill();
          ctx.beginPath(); ctx.ellipse(summit.x, summit.y, Math.max(2, 46 * summit.s), Math.max(1, 15 * summit.s), 0, 0, 6.29);
          ctx.fillStyle = '#ffc46b'; ctx.fill();
        }
        if (isl.h > 380) { // snowcap
          var cap = P(isl.x, isl.h * 0.86, isl.z);
          if (cap) { ctx.beginPath(); ctx.ellipse(cap.x, cap.y, Math.max(3, 120 * cap.s), Math.max(2, 34 * cap.s), 0, 0, 6.29);
            ctx.fillStyle = 'rgba(245,250,255,0.9)'; ctx.fill(); }
        }
      }
      // props sorted far-to-near
      var props = [];
      isl.treesList.forEach(function (tr) { props.push({ k: 'tree', o: tr }); });
      isl.housesList.forEach(function (ho) { props.push({ k: 'house', o: ho }); });
      isl.windmillList.forEach(function (wm) { props.push({ k: 'mill', o: wm }); });
      if (isl.lighthousePos) props.push({ k: 'light', o: isl.lighthousePos });
      props.sort(function (a2, b2) {
        var da = (a2.o.x-cam.x)*(a2.o.x-cam.x) + (a2.o.z-cam.z)*(a2.o.z-cam.z);
        var db = (b2.o.x-cam.x)*(b2.o.x-cam.x) + (b2.o.z-cam.z)*(b2.o.z-cam.z);
        return db - da;
      });
      for (i = 0; i < props.length; i++) {
        var pr = props[i], p = P(pr.o.x, pr.o.y, pr.o.z);
        if (!p || p.x < -80 || p.x > W + 80 || p.y < -80 || p.y > H + 80 || p.s < 0.012) continue;
        if (pr.k === 'tree') this.drawTree(p, pr.o, pal);
        else if (pr.k === 'house') this.drawHouse(p, pr.o, pal, st);
        else if (pr.k === 'mill') this.drawWindmill(p, pr.o, pal, st.t);
        else this.drawLighthouse(p, pal, st);
      }
      if (isl.runwayPos) this.drawRunway(isl, pal, P, st);
      // island name tag when close-ish
      if (centre && centre.s > 0.05 && centre.x > 0 && centre.x < W) {
        ctx.font = '600 13px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        var tw2 = ctx.measureText(isl.name).width;
        ctx.beginPath(); ctx.roundRect(centre.x - tw2/2 - 8, centre.y - isl.h * centre.s - 34, tw2 + 16, 20, 10); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.fillText(isl.name, centre.x, centre.y - isl.h * centre.s - 20);
      }
    }
  };

  Renderer.prototype.drawTree = function (p, tr, pal) {
    var ctx = this.ctx, s = tr.s * p.s;
    if (s < 2) { ctx.fillStyle = pal.grass2; ctx.fillRect(p.x - 1, p.y - 3, 2, 3); return; }
    ctx.fillStyle = '#6a4a30'; ctx.fillRect(p.x - s*0.06, p.y - s*0.35, s*0.12, s*0.35);
    ctx.fillStyle = tr.hue > 0.5 ? '#2f7d3e' : '#3f9c4a';
    if (pal.night > 0.5) ctx.fillStyle = '#1e4a2e';
    ctx.beginPath(); ctx.moveTo(p.x, p.y - s * 1.5);
    ctx.lineTo(p.x - s * 0.55, p.y - s * 0.3); ctx.lineTo(p.x + s * 0.55, p.y - s * 0.3);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(p.x, p.y - s * 1.85);
    ctx.lineTo(p.x - s * 0.4, p.y - s * 0.85); ctx.lineTo(p.x + s * 0.4, p.y - s * 0.85);
    ctx.closePath(); ctx.fill();
  };

  Renderer.prototype.drawHouse = function (p, ho, pal, st) {
    var ctx = this.ctx, w = ho.w * p.s, h = ho.h * p.s;
    if (w < 2.5) { if (pal.night > 0.5 && ho.lit) { ctx.fillStyle = '#ffd98a'; ctx.fillRect(p.x, p.y - 2, 2, 2); } return; }
    if (pal.night > 0.5 && ho.lit) {
      var lg = ctx.createRadialGradient(p.x, p.y - h * 0.5, 1, p.x, p.y - h * 0.5, Math.max(9, w * 1.15));
      lg.addColorStop(0, 'rgba(255,205,120,0.5)'); lg.addColorStop(1, 'rgba(255,205,120,0)');
      ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(p.x, p.y - h * 0.5, Math.max(9, w * 1.15), 0, 6.29); ctx.fill();
    }
    var walls = ['#f5ead6', '#f2c9a0', '#e8a0a0', '#a8c8e0', '#f5d76e', '#ffffff'];
    var roofs = ['#b84a3a', '#8a4a5e', '#4a6a8a', '#c46a3a'];
    ctx.fillStyle = pal.night > 0.5 ? '#3a4258' : walls[(ho.hue * walls.length) | 0];
    ctx.fillRect(p.x - w/2, p.y - h, w, h);
    ctx.fillStyle = pal.night > 0.5 ? '#2a3048' : roofs[(ho.hue * 7 % 1 * roofs.length) | 0];
    ctx.beginPath(); ctx.moveTo(p.x - w*0.62, p.y - h); ctx.lineTo(p.x, p.y - h - w*0.42);
    ctx.lineTo(p.x + w*0.62, p.y - h); ctx.closePath(); ctx.fill();
    if (w > 9) {
      var cols = Math.max(1, (w / 13) | 0), rows = Math.max(1, (h / 15) | 0);
      for (var cx = 0; cx < cols; cx++) for (var cy = 0; cy < rows; cy++) {
        var lit = pal.night > 0.5 ? ((cx * 7 + cy * 13 + (ho.hue * 100 | 0)) % 3 !== 0)
          : (st.palette === 'golden' && ho.lit && (cx + cy) % 2 === 0);
        ctx.fillStyle = lit ? '#ffd98a' : 'rgba(40,60,90,0.75)';
        var ww = pal.night > 0.5 ? 6 : 4.5;
        ctx.fillRect(p.x - w/2 + 3 + cx * (w - 6) / cols, p.y - h + 4 + cy * (h - 7) / rows, ww, ww + 1);
      }
    }
  };

  Renderer.prototype.drawWindmill = function (p, wm, pal, t) {
    var ctx = this.ctx, h = 95 * p.s; if (h < 4) return;
    ctx.strokeStyle = pal.night > 0.5 ? '#9aa4b8' : '#f0ead8'; ctx.lineWidth = Math.max(1.4, 5 * p.s);
    ctx.beginPath(); ctx.moveTo(p.x - 14 * p.s, p.y); ctx.lineTo(p.x, p.y - h);
    ctx.lineTo(p.x + 14 * p.s, p.y); ctx.stroke();
    var cx = p.x, cy = p.y - h, r = 52 * p.s;
    ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = Math.max(1.2, 4 * p.s);
    for (var i = 0; i < 4; i++) {
      var a = t * 1.6 + wm.phase + i * Math.PI / 2;
      ctx.beginPath(); ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(cx, cy, Math.max(1.6, 6 * p.s), 0, 6.29);
    ctx.fillStyle = '#e86a4a'; ctx.fill();
  };

  Renderer.prototype.drawLighthouse = function (p, pal, st) {
    var ctx = this.ctx, h = 150 * p.s; if (h < 5) return;
    var w = 30 * p.s;
    for (var i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#e84a4a' : '#ffffff';
      var y0 = p.y - h * i / 5, y1 = p.y - h * (i + 1) / 5;
      var w0 = w * (1 - i * 0.09), w1 = w * (1 - (i + 1) * 0.09);
      ctx.beginPath(); ctx.moveTo(p.x - w0/2, y0); ctx.lineTo(p.x + w0/2, y0);
      ctx.lineTo(p.x + w1/2, y1); ctx.lineTo(p.x - w1/2, y1); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#2a3048'; ctx.fillRect(p.x - w*0.34, p.y - h - 16 * p.s, w * 0.68, 16 * p.s);
    var lampY = p.y - h - 8 * p.s;
    var glow = ctx.createRadialGradient(p.x, lampY, 1, p.x, lampY, Math.max(14, 130 * p.s));
    glow.addColorStop(0, 'rgba(255,230,150,0.95)'); glow.addColorStop(1, 'rgba(255,230,150,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(p.x, lampY, Math.max(14, 130 * p.s), 0, 6.29); ctx.fill();
    if (pal.night > 0.3 || st.palette === 'golden') {
      var ang = st.t * 0.7;
      ctx.fillStyle = 'rgba(255,238,170,' + (0.10 + pal.night * 0.16) + ')';
      ctx.beginPath(); ctx.moveTo(p.x, lampY);
      ctx.lineTo(p.x + Math.cos(ang) * 420 * p.s * 3, lampY + Math.sin(ang) * 60 * p.s - 26 * p.s);
      ctx.lineTo(p.x + Math.cos(ang) * 420 * p.s * 3, lampY + Math.sin(ang) * 60 * p.s + 26 * p.s);
      ctx.closePath(); ctx.fill();
    }
  };

  Renderer.prototype.drawRunway = function (isl, pal, P, st) {
    var ctx = this.ctx, rp = isl.runwayPos;
    var dirx = Math.sin(rp.heading), dirz = Math.cos(rp.heading);
    var px = dirz, pz = -dirx, L = 620, Wd = 64;
    var corners = [[-L/2,-Wd/2],[L/2,-Wd/2],[L/2,Wd/2],[-L/2,Wd/2]].map(function (c) {
      return P(rp.x + dirx * c[0] + px * c[1], rp.y + 3, rp.z + dirz * c[0] + pz * c[1]);
    });
    if (corners.some(function (c) { return !c; })) return;
    poly(ctx, corners, pal.night > 0.5 ? '#232a3d' : '#4a4f58');
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2; ctx.setLineDash([14, 12]);
    var a = P(rp.x - dirx * L/2, rp.y + 4, rp.z - dirz * L/2);
    var b = P(rp.x + dirx * L/2, rp.y + 4, rp.z + dirz * L/2);
    if (a && b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
    ctx.setLineDash([]);
    for (var i = 0; i <= 8; i++) for (var side = -1; side <= 1; side += 2) {
      var lp = P(rp.x + dirx * (i / 8 - 0.5) * L + px * side * Wd/2, rp.y + 6,
                 rp.z + dirz * (i / 8 - 0.5) * L + pz * side * Wd/2);
      if (lp) { ctx.beginPath(); ctx.arc(lp.x, lp.y, Math.max(1.4, 5 * lp.s), 0, 6.29);
        ctx.fillStyle = '#ffd98a'; ctx.fill(); }
    }
  };

  Renderer.prototype.drawBoats = function (st, pal, P, t) {
    var ctx = this.ctx;
    var boats = st.world.boats.concat(st.rescueBoat ? [st.rescueBoat] : []);
    for (var i = 0; i < boats.length; i++) {
      var b = boats[i], p = P(b.x, 0, b.z);
      if (!p || p.s < 0.02 || p.x < -100 || p.x > this.W + 100) continue;
      var w = 90 * p.s, bob = Math.sin(t * 1.4 + i * 2) * 3 * p.s;
      ctx.fillStyle = b.flare ? '#e84a4a' : ['#c46a3a', '#4a7ab8', '#e8e0d0', '#3a9c6a'][(b.hue * 4) | 0];
      ctx.beginPath(); ctx.moveTo(p.x - w/2, p.y + bob); ctx.lineTo(p.x + w/2, p.y + bob);
      ctx.lineTo(p.x + w*0.34, p.y + bob + w*0.2); ctx.lineTo(p.x - w*0.34, p.y + bob + w*0.2);
      ctx.closePath(); ctx.fill();
      if (b.sail) {
        ctx.strokeStyle = '#5a4632'; ctx.lineWidth = Math.max(1, 3 * p.s);
        ctx.beginPath(); ctx.moveTo(p.x, p.y + bob); ctx.lineTo(p.x, p.y + bob - w * 0.95); ctx.stroke();
        ctx.fillStyle = pal.night > 0.5 ? '#aab6cc' : '#ffffff';
        ctx.beginPath(); ctx.moveTo(p.x, p.y + bob - w * 0.95);
        ctx.lineTo(p.x + w * 0.42, p.y + bob - w * 0.08); ctx.lineTo(p.x, p.y + bob - w * 0.08);
        ctx.closePath(); ctx.fill();
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.ellipse(p.x, p.y + bob + w * 0.24, w * 0.62, w * 0.1, 0, 0, 6.29); ctx.stroke();
      if (b.flare) {
        var fy = p.y - w * (1.6 + 0.3 * Math.sin(t * 3));
        var glow = ctx.createRadialGradient(p.x, fy, 1, p.x, fy, 60 * p.s + 18);
        glow.addColorStop(0, 'rgba(255,90,60,0.95)'); glow.addColorStop(1, 'rgba(255,90,60,0)');
        ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(p.x, fy, 60 * p.s + 18, 0, 6.29); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.font = '700 13px system-ui'; ctx.textAlign = 'center';
        ctx.fillText('RESCUE', p.x, fy - 26 * p.s - 10);
      }
    }
  };

  Renderer.prototype.drawObjectives = function (st, pal, P, t) {
    var ctx = this.ctx, i, p;
    if (st.rings) for (i = 0; i < st.rings.length; i++) {
      var r = st.rings[i]; p = P(r.x, r.y, r.z); if (!p) continue;
      var rad = r.r * p.s; if (rad < 3 || rad > this.H * 0.85 || p.d < 110) continue;
      var isNext = i === st.ringIdx, done = i < st.ringIdx;
      if (done && rad > 230) continue;
      var col = done ? 'rgba(90,220,130,' : isNext ? 'rgba(255,196,80,' : 'rgba(90,220,255,';
      ctx.lineWidth = Math.max(2, rad * 0.07);
      ctx.strokeStyle = col + (done ? '0.35)' : '0.95)');
      ctx.beginPath(); ctx.ellipse(p.x, p.y, rad, rad * 0.94, 0, 0, 6.29); ctx.stroke();
      ctx.lineWidth = Math.max(1, rad * 0.025); ctx.strokeStyle = col + '0.5)';
      ctx.beginPath(); ctx.ellipse(p.x, p.y, rad * 1.14, rad * 1.07, 0, 0, 6.29); ctx.stroke();
      if (isNext) {
        var pulse = 1 + 0.06 * Math.sin(t * 5);
        ctx.strokeStyle = 'rgba(255,230,160,0.8)'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.ellipse(p.x, p.y, rad * pulse, rad * 0.94 * pulse, 0, 0, 6.29); ctx.stroke();
        ctx.fillStyle = '#ffe9b0'; ctx.font = '800 ' + Math.max(13, rad * 0.34) + 'px system-ui';
        ctx.textAlign = 'center'; ctx.fillText(String(i + 1), p.x, p.y + rad * 0.13);
        this.beaconColumn(p, rad, 'rgba(255,196,80,');
      }
    }
    if (st.zones) for (i = 0; i < st.zones.length; i++) {
      var zn = st.zones[i];
      var gy = root.KDWorld.groundHeight(st.world.islands, zn.x, zn.z);
      p = P(zn.x, gy + 4, zn.z); if (!p) continue;
      var zr = zn.r * p.s, active = i === st.zoneIdx;
      ctx.strokeStyle = active ? 'rgba(255,90,90,0.95)' : 'rgba(255,255,255,0.45)';
      ctx.lineWidth = Math.max(2, zr * 0.05);
      [1, 0.66, 0.33].forEach(function (f) {
        ctx.beginPath(); ctx.ellipse(p.x, p.y, zr * f, zr * f * 0.36, 0, 0, 6.29); ctx.stroke();
      });
      if (active) this.beaconColumn(p, zr * 0.5, 'rgba(255,90,90,');
    }
    if (st.beacons) for (i = 0; i < st.beacons.length; i++) {
      var bc = st.beacons[i]; p = P(bc.x, bc.y, bc.z); if (!p) continue;
      var active2 = i === st.beaconIdx;
      var br = Math.max(6, 60 * p.s);
      var glow2 = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, br * 2.4);
      glow2.addColorStop(0, active2 ? 'rgba(255,220,140,0.95)' : 'rgba(150,190,255,0.6)');
      glow2.addColorStop(1, 'rgba(255,220,140,0)');
      ctx.fillStyle = glow2; ctx.beginPath(); ctx.arc(p.x, p.y, br * 2.4, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = '700 12px system-ui'; ctx.textAlign = 'center';
      ctx.fillText(bc.name, p.x, p.y - br - 6);
      if (active2) this.beaconColumn(p, br, 'rgba(255,220,140,');
    }
    if (st.crates) for (i = 0; i < st.crates.length; i++) {
      var cr = st.crates[i]; p = P(cr.x, cr.y, cr.z); if (!p) continue;
      var cs = Math.max(3, 22 * p.s);
      ctx.fillStyle = '#c98a4a'; ctx.fillRect(p.x - cs/2, p.y - cs/2, cs, cs);
      ctx.strokeStyle = '#7a5226'; ctx.lineWidth = 1.6; ctx.strokeRect(p.x - cs/2, p.y - cs/2, cs, cs);
      if (!cr.landed) { ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.beginPath(); ctx.arc(p.x, p.y - cs * 0.9, cs * 0.85, Math.PI, 0); ctx.stroke(); }
    }
  };

  Renderer.prototype.beaconColumn = function (p, rad, colPrefix) {
    var ctx = this.ctx;
    var g = ctx.createLinearGradient(0, p.y - rad * 6, 0, p.y);
    g.addColorStop(0, colPrefix + '0)'); g.addColorStop(1, colPrefix + '0.30)');
    ctx.fillStyle = g;
    ctx.fillRect(p.x - rad * 0.16, p.y - rad * 6, rad * 0.32, rad * 6);
  };

  Renderer.prototype.drawClouds = function (st, pal, P, far) {
    var ctx = this.ctx;
    for (var i = 0; i < st.world.clouds.length; i++) {
      var c = st.world.clouds[i];
      var x = c.x + ((st.t * c.drift) % 12000);
      if (x > 6000) x -= 12000;
      var p = P(x, c.y, c.z); if (!p) continue;
      if (far !== (p.d > 2600)) continue;
      var s = Math.min(230, c.s * p.s * 0.55); if (s < 8 || p.x < -s * 2 || p.x > this.W + s * 2) continue;
      for (var k = 0; k < c.puffs; k++) {
        var off = (k - c.puffs / 2) * s * 0.42;
        var lift = Math.sin(c.seed + k * 1.7) * s * 0.13;
        var r = s * (0.34 + 0.1 * Math.sin(c.seed * 2 + k * 2.3));
        ctx.fillStyle = pal.cloudShade + '0.34)';
        ctx.beginPath(); ctx.ellipse(p.x + off, p.y + lift + r * 0.22, r * 1.35, r * 0.62, 0, 0, 6.29); ctx.fill();
        ctx.fillStyle = pal.cloud + '0.62)';
        ctx.beginPath(); ctx.ellipse(p.x + off, p.y + lift, r * 1.35, r * 0.66, 0, 0, 6.29); ctx.fill();
      }
    }
  };

  Renderer.prototype.drawBirds = function (st, pal, P, t) {
    var ctx = this.ctx;
    ctx.strokeStyle = pal.night > 0.5 ? 'rgba(200,215,255,0.7)' : 'rgba(30,40,60,0.55)';
    ctx.lineWidth = 2;
    for (var i = 0; i < st.world.birds.length; i++) {
      var fl = st.world.birds[i];
      var a = t * fl.speed + fl.phase;
      var cx = fl.cx + Math.cos(a) * fl.r, cz = fl.cz + Math.sin(a) * fl.r;
      for (var k = 0; k < fl.count; k++) {
        var bx = cx + (k % 3 - 1) * 34 - k * 9, bz = cz + k * 22;
        var p = P(bx, fl.cy + Math.sin(t * 2 + k) * 6, bz);
        if (!p || p.s < 0.03) continue;
        var w = Math.min(20, Math.max(3.5, 17 * p.s)), flap = Math.sin(t * 9 + k * 1.3) * w * 0.45;
        ctx.beginPath();
        ctx.moveTo(p.x - w, p.y - flap); ctx.quadraticCurveTo(p.x - w * 0.4, p.y + w * 0.18, p.x, p.y);
        ctx.quadraticCurveTo(p.x + w * 0.4, p.y + w * 0.18, p.x + w, p.y - flap);
        ctx.stroke();
      }
    }
  };

  Renderer.prototype.drawParticles = function (st, P) {
    var ctx = this.ctx;
    (st.particles || []).forEach(function (pt) {
      var p = P(pt.x, pt.y, pt.z); if (!p || p.d < 95) return;
      var r = Math.min(26, Math.max(1, pt.size * p.s));
      ctx.fillStyle = 'rgba(255,255,255,' + (pt.life * 0.38) + ')';
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 6.29); ctx.fill();
    });
  };

  Renderer.prototype.drawRain = function (st, t) {
    var ctx = this.ctx, W = this.W, H = this.H;
    ctx.strokeStyle = 'rgba(200,220,240,0.4)'; ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (var i = 0; i < 130; i++) {
      var x = ((i * 137.5 + t * 620) % (W + 120)) - 60;
      var y = ((i * 89.3 + t * 980) % H);
      ctx.moveTo(x, y); ctx.lineTo(x - 9, y + 30);
    }
    ctx.stroke();
  };

  /* Detailed chase-view seaplane, banked with the flight model. */
  Renderer.prototype.drawPlane = function (st, pal) {
    var ctx = this.ctx, W = this.W, H = this.H, plane = st.plane;
    var cx = W / 2, cy = H * 0.655 + Math.sin(st.t * 2.1) * 3 - plane.pitch * H * 0.05;
    var S = Math.min(W, H) / 720 * 0.86;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(-plane.bank * 0.85); ctx.scale(S, S);
    // shadow blob far below handled by sea; here: tailplane, wings, fuselage
    var body = '#e84a3a', cream = '#fff3dd', dark = '#8a2a20', teal = '#177e89';
    // main wing (behind fuselage top)
    var wingGrad = ctx.createLinearGradient(-260, 0, 260, 0);
    wingGrad.addColorStop(0, dark); wingGrad.addColorStop(0.5, body); wingGrad.addColorStop(1, dark);
    ctx.fillStyle = wingGrad;
    ctx.beginPath();
    ctx.moveTo(-268, -34); ctx.quadraticCurveTo(-120, -52, 0, -46);
    ctx.quadraticCurveTo(120, -52, 268, -34); ctx.lineTo(252, -6);
    ctx.quadraticCurveTo(110, -20, 0, -16); ctx.quadraticCurveTo(-110, -20, -252, -6);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = cream;
    ctx.fillRect(-268, -36, 44, 26); ctx.fillRect(224, -36, 44, 26);
    ctx.fillStyle = teal;
    ctx.beginPath(); ctx.arc(-140, -30, 17, 0, 6.29); ctx.arc(140, -30, 17, 0, 6.29); ctx.fill();
    ctx.fillStyle = cream;
    ctx.beginPath(); ctx.arc(-140, -30, 10, 0, 6.29); ctx.arc(140, -30, 10, 0, 6.29); ctx.fill();
    // wing struts to floats
    ctx.strokeStyle = 'rgba(60,40,30,0.85)'; ctx.lineWidth = 5;
    [[-150, -14, -118, 66], [150, -14, 118, 66], [-70, -12, -118, 66], [70, -12, 118, 66]].forEach(function (l) {
      ctx.beginPath(); ctx.moveTo(l[0], l[1]); ctx.lineTo(l[2], l[3]); ctx.stroke();
    });
    // floats
    [-118, 118].forEach(function (fx) {
      var fg = ctx.createLinearGradient(fx - 18, 0, fx + 18, 0);
      fg.addColorStop(0, '#0f5a63'); fg.addColorStop(0.5, teal); fg.addColorStop(1, '#0f5a63');
      ctx.fillStyle = fg;
      ctx.beginPath(); ctx.ellipse(fx, 82, 19, 46, 0, 0, 6.29); ctx.fill();
      ctx.fillStyle = cream; ctx.fillRect(fx - 19, 62, 38, 9);
    });
    // fuselage (tapered, nose away = up-screen)
    var fus = ctx.createLinearGradient(-46, 0, 46, 0);
    fus.addColorStop(0, dark); fus.addColorStop(0.42, body); fus.addColorStop(0.58, '#ff7a5c'); fus.addColorStop(1, dark);
    ctx.fillStyle = fus;
    ctx.beginPath();
    ctx.moveTo(0, -128);
    ctx.quadraticCurveTo(40, -104, 44, -40);
    ctx.quadraticCurveTo(46, 30, 30, 92);
    ctx.quadraticCurveTo(16, 128, 0, 132);
    ctx.quadraticCurveTo(-16, 128, -30, 92);
    ctx.quadraticCurveTo(-46, 30, -44, -40);
    ctx.quadraticCurveTo(-40, -104, 0, -128);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = cream; ctx.fillRect(-43, 18, 86, 13);
    ctx.fillStyle = teal; ctx.fillRect(-41, 36, 82, 8);
    // canopy
    var can = ctx.createLinearGradient(-26, -96, 26, -30);
    can.addColorStop(0, '#bfe9ff'); can.addColorStop(0.5, '#4a90c4'); can.addColorStop(1, '#1d4a73');
    ctx.fillStyle = can;
    ctx.beginPath(); ctx.ellipse(0, -62, 27, 42, 0, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(-8, -76, 11, 22, -0.3, 0, 6.29); ctx.stroke();
    ctx.strokeStyle = dark; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-27, -62); ctx.lineTo(27, -62); ctx.stroke();
    // tail fin + tailplane
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.moveTo(-108, 104); ctx.lineTo(108, 104); ctx.lineTo(92, 128); ctx.lineTo(-92, 128);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = cream; ctx.fillRect(-108, 104, 30, 24); ctx.fillRect(78, 104, 30, 24);
    ctx.fillStyle = teal;
    ctx.beginPath(); ctx.moveTo(0, 62); ctx.quadraticCurveTo(20, 96, 14, 132);
    ctx.lineTo(-14, 132); ctx.quadraticCurveTo(-20, 96, 0, 62); ctx.closePath(); ctx.fill();
    ctx.fillStyle = cream; ctx.font = '900 26px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('K', 0, 118);
    // registration
    ctx.fillStyle = 'rgba(255,243,221,0.95)'; ctx.font = '800 17px system-ui';
    ctx.fillText('KD-II', 0, 8);
    // prop blur at nose
    ctx.save(); ctx.translate(0, -132);
    ctx.fillStyle = 'rgba(30,30,40,0.20)';
    ctx.beginPath(); ctx.ellipse(0, 0, 86, 15, Math.sin(plane.prop) * 0.12, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(30,30,40,0.5)'; ctx.lineWidth = 6;
    var pa = plane.prop % Math.PI;
    ctx.beginPath(); ctx.moveTo(-Math.cos(pa) * 84, -Math.sin(pa) * 12);
    ctx.lineTo(Math.cos(pa) * 84, Math.sin(pa) * 12); ctx.stroke();
    ctx.fillStyle = '#2a2a33'; ctx.beginPath(); ctx.arc(0, 0, 10, 0, 6.29); ctx.fill();
    ctx.restore();
    // nav lights
    var blink = (st.t % 1.2) < 0.12;
    ctx.fillStyle = '#ff4444'; ctx.beginPath(); ctx.arc(-266, -24, blink ? 7 : 4.5, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#44ff88'; ctx.beginPath(); ctx.arc(266, -24, blink ? 7 : 4.5, 0, 6.29); ctx.fill();
    ctx.restore();
  };

  Renderer.prototype.drawCockpit = function (st, pal) {
    var ctx = this.ctx, W = this.W, H = this.H, plane = st.plane;
    var bank = -plane.bank * 0.35;
    ctx.save(); ctx.translate(W/2, H); ctx.rotate(bank); ctx.translate(-W/2, -H);
    // dashboard
    var dashY = H * 0.70;
    var g = ctx.createLinearGradient(0, dashY, 0, H);
    g.addColorStop(0, '#3a3f4d'); g.addColorStop(0.12, '#232733'); g.addColorStop(1, '#14161f');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(-W*0.1, H);
    ctx.lineTo(-W*0.1, dashY + 46);
    ctx.quadraticCurveTo(W*0.5, dashY - 58, W*1.1, dashY + 46);
    ctx.lineTo(W*1.1, H); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#c98a4a'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-W*0.1, dashY + 46);
    ctx.quadraticCurveTo(W*0.5, dashY - 58, W*1.1, dashY + 46); ctx.stroke();
    // nose + prop arc above dash
    ctx.fillStyle = '#e84a3a';
    ctx.beginPath(); ctx.moveTo(W/2 - 92, dashY + 8);
    ctx.quadraticCurveTo(W/2, dashY - 92, W/2 + 92, dashY + 8);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff3dd'; ctx.fillRect(W/2 - 92, dashY - 6, 184, 10);
    ctx.strokeStyle = 'rgba(25,25,35,0.4)'; ctx.lineWidth = 9;
    var pa = plane.prop % Math.PI;
    ctx.beginPath(); ctx.moveTo(W/2 - Math.cos(pa) * 210, dashY - 78 - Math.sin(pa) * 26);
    ctx.lineTo(W/2 + Math.cos(pa) * 210, dashY - 78 + Math.sin(pa) * 26); ctx.stroke();
    // gauges
    var F = root.KDFlight;
    var gauges = [
      { label: 'SPEED', val: plane.speed / 120, text: Math.round(plane.speed * 1.94) + ' kt' },
      { label: 'ALT', val: plane.y / 900, text: Math.round(plane.y * 3.28) + ' ft' },
      { label: 'HDG', val: F.headingDeg(plane) / 360, text: Math.round(F.headingDeg(plane)) + '° ' + F.compassPoint(F.headingDeg(plane)) },
      { label: 'FUEL', val: plane.fuel / 100, text: Math.round(plane.fuel) + '%' }
    ];
    var gy = dashY + H * 0.115, gr = Math.min(W, H) * 0.078;
    gauges.forEach(function (ga, i) {
      var gx = W/2 + (i - 1.5) * gr * 2.45;
      ctx.beginPath(); ctx.arc(gx, gy, gr, 0, 6.29);
      ctx.fillStyle = '#0d0f16'; ctx.fill();
      ctx.strokeStyle = '#c9ccd8'; ctx.lineWidth = 3.5; ctx.stroke();
      for (var k = 0; k <= 10; k++) {
        var a = Math.PI * 0.75 + k / 10 * Math.PI * 1.5;
        ctx.strokeStyle = k > 8 ? '#ff6a5a' : '#e8ecf5'; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(gx + Math.cos(a) * gr * 0.8, gy + Math.sin(a) * gr * 0.8);
        ctx.lineTo(gx + Math.cos(a) * gr * 0.94, gy + Math.sin(a) * gr * 0.94); ctx.stroke();
      }
      var na = Math.PI * 0.75 + Math.max(0, Math.min(1, ga.val)) * Math.PI * 1.5;
      ctx.strokeStyle = '#ffc46b'; ctx.lineWidth = 4.5;
      ctx.beginPath(); ctx.moveTo(gx, gy);
      ctx.lineTo(gx + Math.cos(na) * gr * 0.76, gy + Math.sin(na) * gr * 0.76); ctx.stroke();
      ctx.beginPath(); ctx.arc(gx, gy, 6, 0, 6.29); ctx.fillStyle = '#e8ecf5'; ctx.fill();
      ctx.fillStyle = '#9aa4b8'; ctx.font = '700 13px system-ui'; ctx.textAlign = 'center';
      ctx.fillText(ga.label, gx, gy - gr * 0.42);
      ctx.fillStyle = '#ffffff'; ctx.font = '800 17px system-ui';
      ctx.fillText(ga.text, gx, gy + gr * 0.68);
    });
    // yoke
    ctx.save(); ctx.translate(W/2, H * 1.03); ctx.rotate(-plane.bank * 0.9);
    ctx.strokeStyle = '#10121a'; ctx.lineWidth = 17; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, W * 0.068, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -H * 0.05); ctx.stroke();
    ctx.restore();
    // placard
    ctx.fillStyle = '#c98a4a'; ctx.font = '800 15px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('KESTREL DRIFT II · KD-II', W * 0.155, H * 0.945);
    ctx.restore();
    // windshield frame pillars (unrotated)
    ctx.fillStyle = 'rgba(18,20,28,0.92)';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W * 0.055, 0); ctx.lineTo(W * 0.16, H * 0.74); ctx.lineTo(0, H * 0.8);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(W, 0); ctx.lineTo(W * 0.945, 0); ctx.lineTo(W * 0.84, H * 0.74); ctx.lineTo(W, H * 0.8);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(0, 0, W, H * 0.035);
    ctx.fillStyle = 'rgba(190,225,255,0.07)'; ctx.fillRect(0, 0, W, H * 0.72);
  };

  root.KDRenderer = { Renderer: Renderer, PALETTES: PALETTES };
})(window);
