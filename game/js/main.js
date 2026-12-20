// Kestrel Drift III — Sunlit Archipelago Air Rally. Game state, cameras,
// mission logic, HUD wiring, and deterministic screenshot scenes (?shot=...).
(function () {
  'use strict';
  var F = window.KDFlight, W = window.KDWorld, M = window.KDMissions,
      R = window.KDRenderer, H = window.KDHud, A = window.KDAudio, I = window.KDInput;

  var canvas = document.getElementById('game');
  var cockpitCv = document.getElementById('cockpit');
  var world = W.buildWorld();
  var renderer = R.createRenderer(canvas, world);
  I.init(canvas);

  var $ = function (id) { return document.getElementById(id); };
  var els = {
    hud: $('hud'), menu: $('menu'), results: $('results'), grid: $('sortie-grid'),
    sortie: $('hud-sortie'), objective: $('hud-objective'), score: $('hud-score'),
    banner: $('hud-banner'), warn: $('hud-warn'), alt: $('hud-alt'), agl: $('hud-agl'),
    spd: $('hud-spd'), hdg: $('hud-hdg'), compass: $('hud-compass'), map: $('hud-map'),
    fuel: $('hud-fuel-fill'), hull: $('hud-hull-fill'), throttle: $('hud-throttle-fill'),
    timer: $('hud-timer'), best: $('menu-best'),
    resGrade: $('results-grade'), resTitle: $('results-title'), resDetail: $('results-detail')
  };

  window.addEventListener('error', function (e) {
    var d = document.createElement('div');
    d.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99;background:#b00020;color:#fff;' +
      'font:13px monospace;padding:8px 12px;border-radius:8px;max-width:80vw';
    d.textContent = 'Error: ' + e.message;
    document.body.appendChild(d);
  });
  var params = new URLSearchParams(location.search);
  var shot = params.get('shot');

  var state = 'menu';            // menu | flying | paused | results
  var sortie = null, plane = F.createPlane(60, 220, -820, 0.05);
  var cameraMode = 'chase';      // chase | cockpit
  var score = 0, elapsed = 0, bannerTimer = 0, warnCooldown = 0;
  var rings = null, nextRing = 0, pads = null, nextPad = 0, crates = [], cratesLeft = 0;
  var beacons = null, freeStats = null, landed = null, finished = false;
  var camPos = [0, 300, -1000], camTarget = [0, 150, 0], camUp = [0, 1, 0];
  var menuAngle = 0.6, time = 0, lastTs = 0, prevPlanePos = null, splashCooldown = 0;
  var best = {};
  try { best = JSON.parse(localStorage.getItem('kestrel-drift-3-best') || '{}'); } catch (e) { best = {}; }

  function palette() {
    var name = sortie ? sortie.palette : 'golden';
    return M.PALETTES[name];
  }
  function banner(text, ms) {
    els.banner.textContent = text;
    els.banner.classList.add('show');
    bannerTimer = (ms || 2600) / 1000;
  }
  function objectivePos() {
    if (!sortie) return null;
    if (rings && nextRing < rings.length) return rings[nextRing];
    if (pads && nextPad < pads.length) {
      var p = pads[nextPad];
      return { x: p.x, y: world.heightAt(p.x, p.z) + 30, z: p.z };
    }
    if (beacons && beacons.length) {
      var lh = beacons[0];
      return { x: lh.x, y: lh.lampY + 16, z: lh.z };
    }
    if (sortie.id === 'landing') return { x: world.strip.x, y: world.strip.y + 26, z: world.strip.z };
    if (sortie.id === 'lighthouses') return { x: world.runway.x, y: world.runway.y + 26, z: world.runway.z };
    return null;
  }
  function bearingTo(o) {
    var dx = o.x - plane.x, dz = o.z - plane.z;
    return ((Math.atan2(dx, dz) * 180 / Math.PI) + 360) % 360;
  }

  function startSortie(def) {
    sortie = def;
    plane = F.createPlane(def.start.x, def.start.y, def.start.z, def.start.heading);
    plane.speed = 64; plane.throttle = 0.66;
    score = 0; elapsed = 0; finished = false; landed = null;
    rings = def.rings ? def.rings.map(function (r) {
      return { x: r.x, y: r.y, z: r.z, heading: r.heading, r: r.r, done: false };
    }) : null;
    nextRing = 0;
    pads = def.pads ? def.pads.map(function (p) { return { x: p.x, z: p.z, label: p.label, done: false }; }) : null;
    nextPad = 0; crates = []; cratesLeft = pads ? pads.length + 2 : 0;
    beacons = def.id === 'lighthouses' ? world.lighthouses.slice() : null;
    freeStats = { low: 0, bank: 0, high: 0 };
    prevPlanePos = { x: plane.x, y: plane.y, z: plane.z };
    state = 'flying';
    els.menu.classList.add('hidden');
    els.results.classList.add('hidden');
    els.hud.classList.remove('hidden');
    els.sortie.textContent = def.icon + ' ' + def.name;
    updateObjective();
    banner(def.icon + ' ' + def.name, 2400);
    A.ensure(); A.click();
    snapCamera();
  }
  function updateObjective() {
    if (!sortie) return;
    var o = objectivePos();
    var dist = o ? Math.round(Math.hypot(o.x - plane.x, o.z - plane.z)) + ' m' : '';
    var text = '';
    if (rings) text = nextRing < rings.length
      ? 'Ring ' + (nextRing + 1) + ' of ' + rings.length + ' · ' + dist : 'All rings threaded!';
    else if (pads) text = nextPad < pads.length
      ? 'Drop a crate on ' + pads[nextPad].label + ' (Space) · ' + dist + ' · ' + cratesLeft + ' crates'
      : 'All pads supplied!';
    else if (sortie.id === 'landing') text = 'Land on the Dunehaven strip · ' + dist;
    else if (sortie.id === 'lighthouses') text = beacons && beacons.length
      ? 'Buzz the ' + beacons[0].island + ' lighthouse · ' + dist + ' · ' + (4 - beacons.length) + '/4'
      : 'All beacons buzzed — land at Aurelia · ' + dist;
    else if (sortie.id === 'free') text = 'Free flight — low passes, steep banks, altitude pay. Esc to finish.';
    els.objective.textContent = text;
  }
  function finishSortie(title, detail) {
    if (finished) return;
    finished = true;
    var bonus = M.timeBonus(elapsed, sortie.par);
    if (bonus > 0) score += bonus;
    score += Math.round(plane.hull);
    var grade = M.gradeFor(score, sortie.par, true);
    var prevBest = best[sortie.id];
    if (!prevBest || score > prevBest.score) {
      best[sortie.id] = { score: score, grade: grade };
      try { localStorage.setItem('kestrel-drift-3-best', JSON.stringify(best)); } catch (e) {}
    }
    state = 'results';
    els.resGrade.textContent = grade;
    els.resTitle.textContent = title;
    els.resDetail.innerHTML = detail + '<br><b>Score ' + score.toLocaleString() + '</b>' +
      (bonus > 0 ? ' (incl. +' + bonus + ' time bonus)' : '') +
      ' · ' + Math.floor(elapsed / 60) + ':' + String(Math.floor(elapsed % 60)).padStart(2, '0') +
      ' · hull ' + Math.round(plane.hull) + '%';
    els.results.classList.remove('hidden');
    A.fanfare();
    renderMenuBest();
  }
  function toMenu() {
    state = 'menu'; sortie = null;
    els.hud.classList.add('hidden');
    els.results.classList.add('hidden');
    els.menu.classList.remove('hidden');
    cockpitCv.classList.add('hidden');
    renderMenuBest();
  }
  function renderMenuBest() {
    var parts = M.SORTIES.filter(function (s) { return best[s.id]; })
      .map(function (s) { return s.name + ' ' + best[s.id].grade + ' · ' + best[s.id].score.toLocaleString(); });
    els.best.textContent = parts.length ? '★ Best: ' + parts.join('   ') : '';
    document.querySelectorAll('.sortie-card').forEach(function (card) {
      var id = card.getAttribute('data-id');
      var tag = card.querySelector('.sortie-best');
      if (tag) tag.textContent = best[id] ? 'Best ' + best[id].grade + ' · ' + best[id].score.toLocaleString() : '';
    });
  }

  // ---- mission updates ----
  function updateMission(dt, input) {
    elapsed += dt;
    if (rings && nextRing < rings.length) {
      var r = rings[nextRing];
      // crossing the ring plane between last frame and now?
      var nx = Math.sin(r.heading), nz = Math.cos(r.heading);
      var dPrev = (prevPlanePos.x - r.x) * nx + (prevPlanePos.z - r.z) * nz;
      var dNow = (plane.x - r.x) * nx + (plane.z - r.z) * nz;
      if ((dPrev < 0 && dNow >= 0) || (dPrev > 0 && dNow <= 0)) {
        var t = Math.abs(dPrev) / (Math.abs(dPrev) + Math.abs(dNow) + 1e-9);
        var cx = prevPlanePos.x + (plane.x - prevPlanePos.x) * t;
        var cy = prevPlanePos.y + (plane.y - prevPlanePos.y) * t;
        var cz = prevPlanePos.z + (plane.z - prevPlanePos.z) * t;
        var distC = Math.hypot(cx - r.x, cy - r.y, cz - r.z);
        var pts = M.ringScore(distC, r.r);
        if (pts > 0) {
          r.done = true; nextRing++;
          score += pts;
          burst(r.x, r.y, r.z, [1, 0.72, 0.1], 26, 16);
          A.ring(pts >= 200);
          banner(pts >= 200 ? '◎ CENTRE HIT +' + pts : '◎ Ring +' + pts, 1500);
          if (nextRing >= rings.length) {
            finishSortie('Ring rally complete!', 'Every gold ring threaded over the archipelago.');
            return;
          }
        } else if (distC < r.r * 2.4) {
          banner('Missed the ring — circle back!', 1600);
        }
      }
    }
    if (pads) {
      if (I.consume('Space') && cratesLeft > 0 && !plane.onGround) {
        cratesLeft--;
        crates.push({
          x: plane.x, y: plane.y - 3, z: plane.z,
          vx: Math.sin(plane.heading) * plane.speed * 0.92,
          vy: plane.vy * 0.6, vz: Math.cos(plane.heading) * plane.speed * 0.92,
          rot: plane.heading, tilt: 0, landed: false
        });
        A.drop();
      }
      crates.forEach(function (c) {
        if (c.landed) return;
        c.vy -= 9.8 * dt * 0.55;                       // parachute drag
        c.vx *= (1 - dt * 0.55); c.vz *= (1 - dt * 0.55);
        c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
        c.tilt = Math.sin(time * 2.2 + c.rot) * 0.18;
        var gy = Math.max(world.heightAt(c.x, c.z), 0);
        if (c.y <= gy + 2.4) {
          c.y = gy + 2.4; c.landed = true; c.tilt = 0;
          var pad = pads[nextPad];
          if (pad) {
            var d = Math.hypot(c.x - pad.x, c.z - pad.z);
            var pts2 = M.cargoScore(d);
            if (pts2 > 0) {
              score += pts2; pad.done = true; nextPad++;
              burst(c.x, c.y + 4, c.z, [0.2, 1, 0.45], 22, 13);
              A.thud(true);
              banner('▣ ' + pad.label + ' supplied +' + pts2, 1900);
              if (nextPad >= pads.length) {
                finishSortie('All pads supplied!', 'Every island got its crates, parachutes and all.');
                return;
              }
            } else {
              A.thud(false);
              banner('Crate down ' + Math.round(d) + ' m from the pad — ' + cratesLeft + ' left', 1900);
              if (cratesLeft <= 0) finishSortie('Out of crates', 'The last crate splashed down wide of the pad.');
            }
          }
        }
      });
    }
    if (beacons && beacons.length) {
      var lh = beacons[0];
      var dL = Math.hypot(plane.x - lh.x, plane.y - (lh.lampY + 10), plane.z - lh.z);
      if (dL < 95) {
        beacons.shift();
        score += 250;
        burst(lh.x, lh.lampY + 8, lh.z, [1, 0.85, 0.3], 30, 18);
        A.ring(true);
        banner('⚓ ' + lh.island + ' lighthouse buzzed +250', 1900);
      }
    }
    if (sortie.id === 'free') {
      var agl = plane.y - Math.max(world.heightAt(plane.x, plane.z), 0);
      if (agl < 42 && plane.speed > 45 && !plane.onGround) { freeStats.low += dt; score += dt * 14; }
      if (Math.abs(plane.bank) > 0.72) { freeStats.bank += dt; score += dt * 10; }
      if (plane.y > 480) { freeStats.high += dt; score += dt * 8; }
      score = Math.round(score * 10) / 10;
    }
    // landing detection for landing / lighthouse-home sorties
    if ((sortie.id === 'landing' || (sortie.id === 'lighthouses' && beacons && !beacons.length)) && !landed) {
      var strip = sortie.id === 'landing' ? world.strip : world.runway;
      if (plane.onGround && plane.speed < 16) {
        var dx = plane.x - strip.x, dz = plane.z - strip.z;
        var along = dx * Math.sin(strip.heading) + dz * Math.cos(strip.heading);
        var across = dx * Math.cos(strip.heading) - dz * Math.sin(strip.heading);
        if (Math.abs(along) < strip.length / 2 && Math.abs(across) < strip.width) {
          landed = true;
          var pts3 = M.landingScore({
            touchdownSpeed: F.knots(plane) + 38, sinkRate: 2.4,
            centreOffset: Math.abs(across), alongFrac: along / strip.length + 0.5
          });
          score += pts3;
          finishSortie('Touchdown!', 'Rolled to a stop ' + Math.round(Math.abs(across)) +
            ' m off the centreline. Landing +' + pts3 + '.');
          return;
        }
      }
    }
    if (plane.hull <= 0) {
      A.crash();
      finishSortie('The Kestrel is bent', 'Hull gone — the archipelago wins this round. Fly again?');
      return;
    }
    if (plane.fuel <= 0 && plane.onGround && plane.speed < 4) {
      finishSortie('Out of fuel', 'You coasted to a stop with dry tanks.');
      return;
    }
    updateObjective();
    void input;
  }

  function burst(x, y, z, col, n, speed) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, e = (Math.random() - 0.5) * 1.6;
      renderer.spawnParticle({
        x: x, y: y, z: z,
        vx: Math.cos(a) * Math.cos(e) * speed * (0.4 + Math.random()),
        vy: Math.sin(e) * speed + 4,
        vz: Math.sin(a) * Math.cos(e) * speed * (0.4 + Math.random()),
        life: 0.9 + Math.random() * 0.7, maxLife: 1.4, col: col, size: 2.6, buoy: -3
      });
    }
  }

  // ---- cameras ----
  function snapCamera() { updateCamera(1); }
  function updateCamera(dt) {
    if (state === 'menu') {
      menuAngle += dt * 0.045;
      var cx = Math.cos(menuAngle) * 980, cz = Math.sin(menuAngle) * 980;
      camPos = [cx, 330 + Math.sin(time * 0.13) * 40, cz];
      camTarget = [0, 90, 60];
      camUp = [0, 1, 0];
      // hero plane cruising a lazy circuit for the menu backdrop
      var pa = menuAngle * 1.7 + 2.2;
      plane.x = Math.cos(pa) * 560; plane.z = Math.sin(pa) * 560;
      plane.y = 255 + Math.sin(time * 0.4) * 26;
      plane.heading = -pa; plane.bank = 0.42; plane.pitch = 0.03;
      plane.propAngle += dt * 34; plane.speed = 66; plane.throttle = 0.7;
      return;
    }
    var fx = Math.sin(plane.heading), fz = Math.cos(plane.heading);
    if (cameraMode === 'cockpit') {
      camPos = [plane.x + fx * 3.6, plane.y + 3.15, plane.z + fz * 3.6];
      var lookY = plane.y + 3.15 + Math.sin(plane.pitch) * 120 - 15;
      camTarget = [plane.x + fx * 160, lookY, plane.z + fz * 160];
      var roll = -plane.bank * 0.82;
      camUp = [Math.sin(roll) * Math.cos(plane.heading), Math.cos(roll), -Math.sin(roll) * Math.sin(plane.heading)];
    } else {
      var back = 52, up = 12.5;
      var want = [plane.x - fx * back, plane.y + up - Math.sin(plane.pitch) * 18, plane.z - fz * back];
      var k = Math.min(1, dt * 5.2);
      camPos = [camPos[0] + (want[0] - camPos[0]) * k,
                camPos[1] + (want[1] - camPos[1]) * k,
                camPos[2] + (want[2] - camPos[2]) * k];
      var gy = Math.max(world.heightAt(camPos[0], camPos[2]), 0) + 4;
      if (camPos[1] < gy) camPos[1] = gy;
      camTarget = [plane.x + fx * 42, plane.y + 3.5, plane.z + fz * 42];
      var roll2 = -plane.bank * 0.34;
      camUp = [Math.sin(roll2) * Math.cos(plane.heading), Math.cos(roll2), -Math.sin(roll2) * Math.sin(plane.heading)];
    }
  }

  function resize() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(innerWidth * dpr);
    canvas.height = Math.floor(innerHeight * dpr);
    cockpitCv.width = Math.floor(innerWidth * dpr);
    cockpitCv.height = Math.floor(innerHeight * dpr);
  }
  addEventListener('resize', resize);
  resize();

  // ---- menu cards ----
  M.SORTIES.forEach(function (def, i) {
    var card = document.createElement('button');
    card.className = 'sortie-card';
    card.setAttribute('data-id', def.id);
    card.innerHTML = '<span class="sortie-icon">' + def.icon + '</span>' +
      '<span class="sortie-name">' + (i + 1) + '. ' + def.name + '</span>' +
      '<span class="sortie-brief">' + def.brief + '</span>' +
      '<span class="sortie-best"></span>';
    card.addEventListener('click', function () { A.ensure(); startSortie(def); });
    els.grid.appendChild(card);
  });
  $('btn-again').addEventListener('click', function () { if (sortie) startSortie(sortie); });
  $('btn-menu').addEventListener('click', toMenu);
  renderMenuBest();

  // ---- deterministic screenshot scenes ----
  function setupShot(name) {
    var defs = { cover: 0, cockpit: 0, ring: 4, menu: -1 };
    if (name === 'menu') {
      state = 'menu'; menuAngle = 2.35; time = 14;
      plane.x = -185; plane.y = 272; plane.z = 235; plane.heading = -0.85; plane.bank = 0.42;
      plane.pitch = 0.04; plane.propAngle = 0.7;
      return;
    }
    var def = M.SORTIES[defs[name] || 0];
    startSortie(def);
    els.banner.classList.remove('show');
    if (name === 'cover') {
      // big red seaplane, gold rings ahead, Aurelia town + lighthouse beyond
      plane.x = -16; plane.y = 202; plane.z = -712; plane.heading = 0.05;
      plane.bank = -0.30; plane.pitch = 0.05; plane.speed = 68; plane.throttle = 0.72;
      score = 450; elapsed = 42;
      cameraMode = 'chase';
      camPos = [plane.x - 34, plane.y + 13, plane.z - 40];
    } else if (name === 'cockpit') {
      plane.x = -150; plane.y = 215; plane.z = -350; plane.heading = 0.22;
      plane.bank = -0.18; plane.pitch = 0.04; plane.speed = 71; plane.throttle = 0.74;
      plane.fuel = 82; score = 650; elapsed = 67; plane.propAngle = Math.PI / 6;
      cameraMode = 'cockpit';
    } else if (name === 'ring') {
      // volcano slalom: ring dead ahead, crater + snowcap behind it
      plane.x = 1010; plane.y = 330; plane.z = 665; plane.heading = 0.82;
      plane.bank = 0.34; plane.pitch = 0.06; plane.speed = 76; plane.throttle = 0.8;
      nextRing = 1; rings[0].done = true;
      score = 200; elapsed = 31;
      cameraMode = 'chase';
      camPos = [plane.x - Math.sin(0.82) * 44, plane.y + 14, plane.z - Math.cos(0.82) * 44];
    }
    prevPlanePos = { x: plane.x, y: plane.y, z: plane.z };
    updateObjective();
    updateCamera(1);
    if (name === 'cover') {
      camPos = [plane.x - 36, plane.y + 6.5, plane.z - 40];
      camTarget = [plane.x + 9, plane.y - 2, plane.z + 66];
    }
    if (name === 'ring') {
      camPos = [plane.x - Math.sin(0.82) * 43 + 14, plane.y + 12, plane.z - Math.cos(0.82) * 43];
      camTarget = [plane.x + Math.sin(0.82) * 55, plane.y + 4, plane.z + Math.cos(0.82) * 55];
    }
  }

  function frame(ts) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.05, lastTs ? (ts - lastTs) / 1000 : 0.016);
    lastTs = ts;
    if (shot) dt = 0;                       // frozen, deterministic screenshot frame
    time += dt || 0.016;

    // global keys
    if (I.consume('KeyM')) banner(A.toggleMute() ? 'Sound off' : 'Sound on', 1200);
    if (state === 'flying' || state === 'paused') {
      if (I.consume('KeyC')) {
        cameraMode = cameraMode === 'chase' ? 'cockpit' : 'chase';
        banner(cameraMode === 'cockpit' ? 'Cockpit view' : 'Chase view', 1100);
      }
      if (I.consume('KeyP')) {
        state = state === 'paused' ? 'flying' : 'paused';
        banner(state === 'paused' ? 'Paused — P to resume' : 'Resumed', 1400);
      }
      if (I.consume('KeyR') && sortie) startSortie(sortie);
      if (I.consume('Escape')) {
        if (sortie && sortie.id === 'free' && state === 'flying' && elapsed > 8) {
          finishSortie('Free flight logged', 'Low passes ' + Math.round(freeStats.low) +
            's · steep banks ' + Math.round(freeStats.bank) + 's · high cruise ' + Math.round(freeStats.high) + 's.');
        } else toMenu();
      }
    } else if (state === 'results') {
      if (I.consume('KeyR') && sortie) startSortie(sortie);
      if (I.consume('Escape')) toMenu();
    } else if (state === 'menu') {
      for (var i = 0; i < M.SORTIES.length; i++) {
        if (I.consume('Digit' + (i + 1))) { A.ensure(); startSortie(M.SORTIES[i]); break; }
      }
    }

    var input = I.read();
    if (state === 'flying' && dt > 0) {
      prevPlanePos = { x: plane.x, y: plane.y, z: plane.z };
      var groundY = world.heightAt(plane.x, plane.z);
      var wasGround = plane.onGround, hullBefore = plane.hull;
      F.stepPlane(plane, input, { groundY: groundY, waterY: 0 }, dt);
      if (!wasGround && plane.onGround) {
        if (groundY < 1) { A.splash(); splashBurst(); }
        else A.thud(plane.hull > hullBefore - 2);
        if (plane.hull < hullBefore - 8) banner('Hard arrival! Hull ' + Math.round(plane.hull) + '%', 1800);
      }
      splashCooldown -= dt;
      if (plane.onGround && groundY < 1 && plane.speed > 22 && splashCooldown <= 0) {
        splashCooldown = 0.09; splashBurst(5);
      }
      // contrails + exhaust
      if (!plane.onGround && plane.speed > 52) {
        [1, -1].forEach(function (s) {
          var wx = plane.x + Math.cos(plane.heading) * s * 17.5 - Math.sin(plane.heading) * 1;
          var wz = plane.z - Math.sin(plane.heading) * s * 17.5 - Math.cos(plane.heading) * 1;
          renderer.spawnParticle({
            x: wx, y: plane.y + 3.4, z: wz, vx: 0, vy: -0.6, vz: 0,
            life: 1.15, maxLife: 1.15, col: [0.96, 0.98, 1], size: 2.2, buoy: 0.4
          });
        });
      }
      // boats cruise
      world.boats.forEach(function (boat) {
        boat.x += Math.sin(boat.heading) * boat.speed * dt;
        boat.z += Math.cos(boat.heading) * boat.speed * dt;
        if (Math.hypot(boat.x, boat.z) > 2400) boat.heading += Math.PI;
      });
      updateMission(dt, input);
      A.update(plane, true);
      if (plane.stalled) {
        warnCooldown -= dt;
        if (warnCooldown <= 0) { warnCooldown = 0.85; A.warn(); }
      }
    } else {
      A.update(plane, false);
    }

    if (bannerTimer > 0) {
      bannerTimer -= dt || 0.016;
      if (bannerTimer <= 0) els.banner.classList.remove('show');
    }

    if (!shot) updateCamera(dt || 0.016);
    else if (state === 'menu') { /* keep posed menu camera */ camPos = [-520, 345, 665]; camTarget = [40, 55, -40]; }

    var o = objectivePos();
    renderer.draw({
      plane: plane, palette: palette(), camPos: camPos, camTarget: camTarget, camUp: camUp,
      time: shot ? 9.4 : time, dt: dt || 0.016,
      rings: rings, nextRing: nextRing, pads: pads, nextPad: nextPad, crates: crates,
      objective: state === 'flying' || shot ? o : null,
      rudder: input.bank * 0.4, aileron: input.bank, cockpit: cameraMode === 'cockpit' && state !== 'menu'
    });

    // HUD refresh
    if (state !== 'menu') {
      els.score.textContent = Math.round(score).toLocaleString();
      els.alt.textContent = F.feet(plane.y).toLocaleString() + ' ft';
      var aglFt = F.feet(plane.y - Math.max(world.heightAt(plane.x, plane.z), 0));
      els.agl.textContent = 'AGL ' + Math.max(0, aglFt).toLocaleString() + ' ft';
      els.spd.textContent = F.knots(plane) + ' kt';
      els.hdg.textContent = String(F.headingDeg(plane)).padStart(3, '0') + '° ' + F.compassPoint(F.headingDeg(plane));
      els.timer.textContent = Math.floor(elapsed / 60) + ':' + String(Math.floor(elapsed % 60)).padStart(2, '0');
      els.fuel.style.width = plane.fuel + '%';
      els.hull.style.width = plane.hull + '%';
      els.hull.style.background = plane.hull > 45 ? '#2bff62' : plane.hull > 20 ? '#ffb703' : '#ff4a3c';
      els.throttle.style.width = (plane.throttle * 100) + '%';
      H.drawCompass(els.compass, F.headingDeg(plane), o ? bearingTo(o) : null);
      H.drawMinimap(els.map, world, plane, o, rings, nextRing);
      els.warn.textContent = plane.stalled ? '⚠ STALL — nose down, add power'
        : plane.fuel < 15 ? '⚠ LOW FUEL' : '';
      els.warn.classList.toggle('show', !!els.warn.textContent);
      els.hud.classList.toggle('cockpit-mode', cameraMode === 'cockpit');
      if (cameraMode === 'cockpit') {
        cockpitCv.classList.remove('hidden');
        H.drawCockpit(cockpitCv, plane, aglFt);
      } else cockpitCv.classList.add('hidden');
    }
  }
  function splashBurst(n) {
    for (var i = 0; i < (n || 20); i++) {
      renderer.spawnParticle({
        x: plane.x + (Math.random() - 0.5) * 9, y: 1.2, z: plane.z + (Math.random() - 0.5) * 9,
        vx: (Math.random() - 0.5) * 9, vy: 5 + Math.random() * 8, vz: (Math.random() - 0.5) * 9,
        life: 0.75, maxLife: 0.75, col: [0.9, 0.97, 1], size: 2.8, buoy: -16
      });
    }
  }

  if (shot) setupShot(shot);
  requestAnimationFrame(frame);
  window.__kestrel = { state: function () { return state; }, plane: plane, world: world };
})();
