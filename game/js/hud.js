/* Kestrel Drift II — HUD: instruments, compass tape, minimap, banners. */
(function (root) {
  'use strict';
  function el(id) { return document.getElementById(id); }
  var Hud = function () {
    this.alt = el('hud-alt'); this.spd = el('hud-spd'); this.hdg = el('hud-hdg');
    this.fuel = el('hud-fuel-fill'); this.hull = el('hud-hull-fill');
    this.score = el('hud-score'); this.objective = el('hud-objective');
    this.banner = el('hud-banner'); this.warn = el('hud-warn');
    this.compass = el('hud-compass'); this.map = el('hud-map');
    this.mapCtx = this.map.getContext('2d');
    this.bannerUntil = 0;
  };
  Hud.prototype.showBanner = function (text, now) {
    this.banner.textContent = text; this.banner.style.opacity = '1';
    this.bannerUntil = now + 2.6;
  };
  Hud.prototype.update = function (st) {
    var F = root.KDFlight, p = st.plane;
    var ground = root.KDWorld.groundHeight(st.world.islands, p.x, p.z);
    this.alt.textContent = Math.round(p.y * 3.28) + ' ft';
    this.spd.textContent = Math.round(p.speed * 1.94) + ' kt';
    var deg = F.headingDeg(p);
    this.hdg.textContent = String(Math.round(deg)).padStart(3, '0') + '° ' + F.compassPoint(deg);
    this.fuel.style.width = p.fuel + '%';
    this.fuel.style.background = p.fuel < 22 ? '#ff6a5a' : '#ffc46b';
    this.hull.style.width = p.hull + '%';
    this.hull.style.background = p.hull < 35 ? '#ff6a5a' : '#5ad08a';
    this.score.textContent = st.score.toLocaleString('en-US');
    this.objective.textContent = st.objectiveText || '';
    el('hud-agl').textContent = 'AGL ' + Math.max(0, Math.round((p.y - ground) * 3.28)) + ' ft';
    el('hud-throttle-fill').style.width = (p.throttle * 100) + '%';
    this.warn.textContent = p.stalled ? '⚠ STALL — nose down, add power'
      : p.fuel < 18 ? '⚠ LOW FUEL' : (p.y - ground < 45 && p.vy < -18) ? '⚠ SINK RATE' : '';
    this.warn.style.opacity = this.warn.textContent ? '1' : '0';
    if (st.t > this.bannerUntil) this.banner.style.opacity = '0';
    this.drawCompass(deg, st);
    this.drawMap(st);
  };
  Hud.prototype.drawCompass = function (deg, st) {
    var ctx = this.compass.getContext('2d'), W = this.compass.width, H = this.compass.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(10,14,26,0.55)';
    ctx.beginPath(); ctx.roundRect(0, 0, W, H, 10); ctx.fill();
    ctx.font = '700 13px system-ui'; ctx.textAlign = 'center';
    for (var d = -60; d <= 60; d += 15) {
      var hd = ((deg + d) % 360 + 360) % 360;
      var x = W / 2 + d * (W / 130);
      var nearest = Math.round(hd / 45) * 45 % 360;
      var label = Math.abs(((hd - nearest + 540) % 360) - 180) <= 7
        ? root.KDFlight.compassPoint(nearest) : '';
      ctx.fillStyle = label ? '#ffffff' : 'rgba(255,255,255,0.4)';
      if (label) ctx.fillText(label, x, 19);
      ctx.fillRect(x - 0.75, H - 9, 1.5, 6);
    }
    if (st.objectivePos) {
      var brg = root.KDFlight.bearingTo(st.plane, st.objectivePos) * 180 / Math.PI;
      var rel = ((brg - deg + 540) % 360) - 180;
      if (Math.abs(rel) <= 62) {
        var ox = W / 2 + rel * (W / 130);
        ctx.fillStyle = '#ffc46b';
        ctx.beginPath(); ctx.moveTo(ox, 24); ctx.lineTo(ox - 6, 34); ctx.lineTo(ox + 6, 34);
        ctx.closePath(); ctx.fill();
      }
    }
    ctx.fillStyle = '#ffc46b'; ctx.fillRect(W / 2 - 1.5, 2, 3, 10);
  };
  Hud.prototype.drawMap = function (st) {
    var ctx = this.mapCtx, W = this.map.width, H = this.map.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(8,32,52,0.72)';
    ctx.beginPath(); ctx.roundRect(0, 0, W, H, 12); ctx.fill();
    var scale = W / 7600;
    function mx(x) { return W / 2 + x * scale; }
    function mz(z) { return H / 2 - z * scale; }
    st.world.islands.forEach(function (isl) {
      ctx.beginPath(); ctx.ellipse(mx(isl.x), mz(isl.z), isl.r * scale, isl.r * scale, 0, 0, 6.29);
      ctx.fillStyle = isl.kind === 'desert' ? '#d9b877' : isl.kind === 'volcano' ? '#8a6a52' : '#4a9c52';
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.font = '600 8.5px system-ui'; ctx.textAlign = 'center';
      ctx.fillText(isl.name, mx(isl.x), mz(isl.z) + 3);
    });
    if (st.objectivePos) {
      ctx.beginPath(); ctx.arc(mx(st.objectivePos.x), mz(st.objectivePos.z),
        5 + 2 * Math.sin(st.t * 5), 0, 6.29);
      ctx.strokeStyle = '#ffc46b'; ctx.lineWidth = 2.4; ctx.stroke();
    }
    var p = st.plane;
    ctx.save(); ctx.translate(mx(p.x), mz(p.z)); ctx.rotate(p.heading);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(5.5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5.5, 6);
    ctx.closePath(); ctx.fill(); ctx.restore();
  };
  root.KDHud = { Hud: Hud };
})(window);
