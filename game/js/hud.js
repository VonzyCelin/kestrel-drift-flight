// Kestrel Drift III — HUD: compass strip, minimap, and the lit cockpit panel.
(function (root) {
  'use strict';
  var F = root.KDFlight;

  function drawCompass(cv, headingDeg, objectiveBearing) {
    var ctx = cv.getContext('2d'), W = cv.width, H = cv.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(8,32,52,0.55)';
    roundRect(ctx, 0, 0, W, H, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.stroke();
    var pxPerDeg = W / 110;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var startDeg = Math.floor((headingDeg - 62) / 5) * 5;
    for (var dd = startDeg; dd <= headingDeg + 62; dd += 5) {
      var d = dd - headingDeg;
      var deg = ((dd % 360) + 360) % 360;
      var x = W / 2 + d * pxPerDeg;
      if (deg % 45 === 0) {
        ctx.fillStyle = deg === 0 ? '#ffd95e' : '#ffffff';
        ctx.font = 'bold 17px system-ui, sans-serif';
        ctx.fillText(F.compassPoint(deg), x, H / 2 - 2);
      } else if (deg % 15 === 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.fillRect(x - 1, H / 2 - 8, 2, 9);
        if (deg % 30 === 0) {
          ctx.font = '10px system-ui, sans-serif';
          ctx.fillText(String(deg / 10), x, H - 9);
        }
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.4)';
        ctx.fillRect(x - 0.5, H / 2 - 5, 1, 6);
      }
    }
    if (objectiveBearing != null) {
      var rel = ((objectiveBearing - headingDeg + 540) % 360) - 180;
      if (Math.abs(rel) < 58) {
        var ox = W / 2 + rel * pxPerDeg;
        ctx.fillStyle = '#ffb703';
        ctx.beginPath();
        ctx.moveTo(ox, 4); ctx.lineTo(ox - 6, 14); ctx.lineTo(ox + 6, 14);
        ctx.closePath(); ctx.fill();
      }
    }
    ctx.fillStyle = '#ff5a3c';
    ctx.beginPath();
    ctx.moveTo(W / 2, H - 3); ctx.lineTo(W / 2 - 6, H - 13); ctx.lineTo(W / 2 + 6, H - 13);
    ctx.closePath(); ctx.fill();
  }

  function drawMinimap(cv, world, plane, objective, rings, nextRing) {
    var ctx = cv.getContext('2d'), W = cv.width, H = cv.height;
    var scale = W / 4200, cx = W / 2, cy = H / 2;
    ctx.clearRect(0, 0, W, H);
    var grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, W / 2);
    grad.addColorStop(0, 'rgba(10,90,140,0.88)');
    grad.addColorStop(1, 'rgba(6,52,92,0.92)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(cx, cy, W / 2 - 2, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, W / 2 - 2, 0, Math.PI * 2); ctx.clip();
    function mx(x) { return cx + x * scale; }
    function mz(z) { return cy - z * scale; }
    world.islands.forEach(function (isl) {
      ctx.fillStyle = isl.kind === 'desert' ? '#e8c987' : isl.kind === 'volcano' ? '#7a9a52' : '#57b24a';
      ctx.beginPath(); ctx.arc(mx(isl.x), mz(isl.z), isl.r * scale * 0.92, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,240,200,0.85)';
      ctx.beginPath(); ctx.arc(mx(isl.x), mz(isl.z), isl.r * scale * 0.98, 0, Math.PI * 2);
      ctx.globalCompositeOperation = 'destination-over'; ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.font = '600 8.5px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(isl.name, mx(isl.x), mz(isl.z) + 3);
    });
    if (rings) rings.forEach(function (r, i) {
      if (r.done) return;
      ctx.fillStyle = i === nextRing ? '#ffb703' : 'rgba(255,233,168,0.8)';
      ctx.beginPath(); ctx.arc(mx(r.x), mz(r.z), i === nextRing ? 4 : 2.6, 0, Math.PI * 2); ctx.fill();
    });
    if (objective) {
      ctx.strokeStyle = '#ffb703'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(mx(objective.x), mz(objective.z), 6 + Math.sin(Date.now() / 220) * 1.6, 0, Math.PI * 2); ctx.stroke();
    }
    // plane arrow
    ctx.save();
    ctx.translate(mx(plane.x), mz(plane.z));
    ctx.rotate(plane.heading);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#d62828'; ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -8); ctx.lineTo(5.5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5.5, 6);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, W / 2 - 2, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffd95e'; ctx.font = 'bold 12px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('N', cx, 14);
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // ---- cockpit instrument panel: six lit gauges + yoke, drawn over the 3D nose ----
  function gauge(ctx, x, y, r, label, frac, ticks, fmt, redFrom, fullCircle) {
    ctx.save();
    var g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.15, x, y, r);
    g.addColorStop(0, '#3d4b5c'); g.addColorStop(0.8, '#141d28'); g.addColorStop(1, '#0a1119');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#c8a24a'; ctx.lineWidth = Math.max(2, r * 0.07); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(x, y, r * 0.88, 0, Math.PI * 2); ctx.stroke();
    var a0 = fullCircle ? -Math.PI / 2 : Math.PI * 0.75, a1 = fullCircle ? Math.PI * 1.5 : Math.PI * 2.25;
    if (redFrom != null) {
      ctx.strokeStyle = '#ff4a3c'; ctx.lineWidth = r * 0.1;
      ctx.beginPath(); ctx.arc(x, y, r * 0.8, a0 + (a1 - a0) * redFrom, a1); ctx.stroke();
    }
    ctx.fillStyle = '#f4ecd8'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (var i = 0; i <= ticks; i++) {
      var a = a0 + (a1 - a0) * i / ticks;
      var c = Math.cos(a), s = Math.sin(a);
      ctx.strokeStyle = '#f4ecd8'; ctx.lineWidth = Math.max(1.4, r * 0.035);
      ctx.beginPath();
      ctx.moveTo(x + c * r * 0.72, y + s * r * 0.72);
      ctx.lineTo(x + c * r * 0.84, y + s * r * 0.84);
      ctx.stroke();
      if (fmt) {
        ctx.font = '600 ' + Math.round(r * 0.21) + 'px system-ui, sans-serif';
        ctx.fillText(fmt(i / ticks), x + c * r * 0.5, y + s * r * 0.5);
      }
    }
    var na = a0 + (a1 - a0) * Math.max(0, Math.min(1, frac));
    ctx.strokeStyle = '#ffb703'; ctx.lineWidth = Math.max(2.4, r * 0.07); ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - Math.cos(na) * r * 0.18, y - Math.sin(na) * r * 0.18);
    ctx.lineTo(x + Math.cos(na) * r * 0.78, y + Math.sin(na) * r * 0.78);
    ctx.stroke();
    ctx.fillStyle = '#e8eef4';
    ctx.beginPath(); ctx.arc(x, y, r * 0.13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd95e';
    ctx.font = '700 ' + Math.round(r * 0.26) + 'px system-ui, sans-serif';
    ctx.fillText(label, x, y + r * 0.68);
    ctx.restore();
  }

  function drawCockpit(cv, plane, aglFt) {
    var ctx = cv.getContext('2d'), W = cv.width, H = cv.height;
    ctx.clearRect(0, 0, W, H);
    var panelY = H * 0.665;
    // glareshield + panel body with a warm gradient
    var g = ctx.createLinearGradient(0, panelY - 26, 0, H);
    g.addColorStop(0, '#4a3423'); g.addColorStop(0.14, '#2e2118');
    g.addColorStop(0.2, '#1c2733'); g.addColorStop(1, '#101820');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, H); ctx.lineTo(0, panelY + 34);
    ctx.quadraticCurveTo(W * 0.5, panelY - 58, W, panelY + 34);
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,200,110,0.5)'; ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, panelY + 34);
    ctx.quadraticCurveTo(W * 0.5, panelY - 58, W, panelY + 34);
    ctx.stroke();
    // rivets
    ctx.fillStyle = 'rgba(255,220,160,0.55)';
    for (var i = 0; i <= 16; i++) {
      var rx = W * (0.03 + i * 0.0587);
      var ry = panelY + 40 - Math.sin(i / 16 * Math.PI) * 34;
      ctx.beginPath(); ctx.arc(rx, ry, 2.6, 0, Math.PI * 2); ctx.fill();
    }
    var r = Math.min(W * 0.072, H * 0.128);
    var cy = panelY + (H - panelY) * 0.52;
    var xs = [0.155, 0.315, 0.475, 0.635, 0.795, 0.925];
    // artificial horizon in the middle-left slot
    (function horizon(x, y) {
      ctx.save();
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
      ctx.translate(x, y); ctx.rotate(-plane.bank);
      var pitchPx = plane.pitch * r * 1.5;
      ctx.fillStyle = '#3f9be0'; ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
      ctx.fillStyle = '#8a5a2e'; ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(-r * 1.6, pitchPx - 1.5, r * 3.2, 3);
      ctx.restore();
      ctx.strokeStyle = '#c8a24a'; ctx.lineWidth = Math.max(2, r * 0.07);
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#ffd95e'; ctx.lineWidth = Math.max(2.4, r * 0.07); ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - r * 0.62, y); ctx.lineTo(x - r * 0.2, y); ctx.lineTo(x, y + r * 0.16);
      ctx.lineTo(x + r * 0.2, y); ctx.lineTo(x + r * 0.62, y); ctx.stroke();
      ctx.fillStyle = '#ffd95e'; ctx.textAlign = 'center';
      ctx.font = '700 ' + Math.round(r * 0.26) + 'px system-ui, sans-serif';
      ctx.fillText('ATTITUDE', x, y + r * 0.58);
    })(W * xs[1], cy);
    gauge(ctx, W * xs[0], cy, r, 'KNOTS', F.knots(plane) / 220, 11,
      function (f) { return String(Math.round(f * 22)); }, 0.82);
    gauge(ctx, W * xs[2], cy, r, 'ALT ×100FT', (F.feet(plane.y) % 1000) / 1000, 10,
      function (f) { return String(Math.round(f * 10) % 10); }, null);
    gauge(ctx, W * xs[3], cy, r, 'HEADING', F.headingDeg(plane) / 360, 12,
      function (f) { return ['N', '', '', 'E', '', '', 'S', '', '', 'W', '', ''][Math.round(f * 12) % 12]; }, null, true);
    gauge(ctx, W * xs[4], cy, r, 'THROTTLE', plane.throttle, 5,
      function (f) { return String(Math.round(f * 100)); }, 0.92);
    gauge(ctx, W * xs[5], cy, r * 0.86, 'FUEL', plane.fuel / 100, 4,
      function (f) { return ['E', '¼', '½', '¾', 'F'][Math.round(f * 4)]; }, null);
    // warning lamps
    var lamps = [
      ['STALL', plane.stalled, '#ff4a3c'], ['GEAR·FLOAT', plane.onGround, '#2bff62'],
      ['LOW FUEL', plane.fuel < 18, '#ffb703'], ['AGL ' + Math.max(0, aglFt) + 'FT', aglFt < 220 && !plane.onGround, '#ffb703']
    ];
    lamps.forEach(function (lamp, i) {
      var lx = W * (0.06 + i * 0.115), ly = H - 38;
      ctx.fillStyle = lamp[1] ? lamp[2] : 'rgba(255,255,255,0.13)';
      roundRect(ctx, lx, ly - 13, W * 0.1, 26, 6); ctx.fill();
      ctx.fillStyle = lamp[1] ? '#1a1206' : 'rgba(255,255,255,0.45)';
      ctx.font = '700 ' + Math.round(Math.min(15, W * 0.012)) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(lamp[0], lx + W * 0.05, ly);
    });
    // yoke
    var yx = W * 0.5, yy = H + r * 0.95;
    ctx.save();
    ctx.translate(yx, yy); ctx.rotate(-plane.bank * 0.8);
    ctx.strokeStyle = '#141a21'; ctx.lineWidth = r * 0.34; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, r * 1.55, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
    ctx.strokeStyle = '#2c3947'; ctx.lineWidth = r * 0.2;
    ctx.beginPath(); ctx.arc(0, 0, r * 1.55, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
    ctx.fillStyle = '#d62828';
    ctx.beginPath(); ctx.arc(0, -r * 1.55, r * 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff4dd'; ctx.font = '700 ' + Math.round(r * 0.3) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('K', 0, -r * 1.55);
    ctx.restore();
  }

  root.KDHud = { drawCompass: drawCompass, drawMinimap: drawMinimap, drawCockpit: drawCockpit };
})(typeof window !== 'undefined' ? window : globalThis);
