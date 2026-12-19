/* Kestrel Drift II — game state, sortie logic, loop, screenshot poses. */
(function () {
  'use strict';
  var F = window.KDFlight, W = window.KDWorld, M = window.KDMissions;
  var canvas = document.getElementById('game');
  var renderer = new window.KDRenderer.Renderer(canvas);
  var hud = new window.KDHud.Hud();
  var audio = new window.KDAudio.AudioEngine();
  var input = new window.KDInput.Input();
  var world = W.buildWorld();

  var st = { world: world, plane: F.createPlane(0, 380, -2100, 0), palette: 'golden',
    t: 0, view: 'chase', score: 0, rings: null, ringIdx: 0, zones: null, zoneIdx: 0,
    beacons: null, beaconIdx: 0, crates: [], particles: [], rescueBoat: null,
    objectiveText: '', objectivePos: null };
  var mode = 'menu';           // menu | flying | results | shot
  var sortie = null, sortieTime = 0, stage = 0, wasAirborne = true, freeTick = 0;
  var best = {};
  try { best = JSON.parse(localStorage.getItem('kestrel-drift-ii-best') || '{}'); } catch (e) { best = {}; }

  function resize() { renderer.resize(); }
  window.addEventListener('resize', resize); resize();

  /* ---------------- menu ---------------- */
  var grid = document.getElementById('sortie-grid');
  M.SORTIES.forEach(function (s, i) {
    var card = document.createElement('button');
    card.className = 'sortie-card';
    card.innerHTML = '<div class="icon">' + s.icon + '</div><h3>' + (i + 1) + '. ' + s.name + '</h3>' +
      '<p>' + s.brief + '</p><div class="meta">' + s.time.toUpperCase() + ' · WIND ' + s.wind + ' KT' +
      (best[s.id] ? ' · BEST ' + best[s.id].toLocaleString('en-US') : '') + '</div>';
    card.addEventListener('click', function () { startSortie(s); });
    grid.appendChild(card);
  });
  function refreshBestLine() {
    var done = Object.keys(best).length;
    document.getElementById('menu-best').textContent = done
      ? '★ ' + done + ' of 6 sorties flown — chase the S grades.' : 'Pick a sortie, or press 1–6.';
  }
  refreshBestLine();

  function startSortie(s) {
    sortie = s; mode = 'flying'; sortieTime = 0; stage = 0; freeTick = 0;
    st.palette = s.time; st.score = 0; st.crates = []; st.particles = [];
    st.rings = s.id === 'rings' ? M.ringCourse() : null; st.ringIdx = 0;
    st.zones = s.id === 'cargo' ? M.cargoZones() : null; st.zoneIdx = 0;
    st.beacons = s.id === 'night' ? M.mailBeacons() : null; st.beaconIdx = 0;
    st.rescueBoat = s.id === 'storm'
      ? { x: 3350, z: 850, heading: 2.4, speed: 3, hue: 0, sail: false, flare: true } : null;
    st.plane = F.createPlane(s.start.x, s.start.y, s.start.z, s.start.heading);
    wasAirborne = true;
    document.getElementById('menu').classList.add('hidden');
    document.getElementById('results').classList.add('hidden');
    document.getElementById('hud').classList.remove('hidden');
    document.getElementById('hud-sortie').textContent = s.icon + ' ' + s.name;
    audio.start();
    hud.showBanner(s.name, st.t);
    updateObjective();
  }

  function toMenu() {
    mode = 'menu'; sortie = null;
    document.getElementById('menu').classList.remove('hidden');
    document.getElementById('results').classList.add('hidden');
    document.getElementById('hud').classList.add('hidden');
    st.palette = 'golden'; st.rings = M.ringCourse(); st.ringIdx = 2;
    st.zones = null; st.beacons = null; st.rescueBoat = null; st.crates = [];
    st.plane = F.createPlane(-250, 350, -1750, 0.14);
    st.plane.bank = -0.28; st.view = 'chase';
    refreshBestLine();
  }

  function finishSortie(title, detail) {
    var timeBonus = Math.max(0, Math.round(300 - sortieTime * 1.2));
    st.score += timeBonus + Math.round(st.plane.hull * 0.8);
    var grade = M.grade(st.score, M.PARS[sortie.id]);
    if (!best[sortie.id] || st.score > best[sortie.id]) {
      best[sortie.id] = st.score;
      try { localStorage.setItem('kestrel-drift-ii-best', JSON.stringify(best)); } catch (e) {}
    }
    mode = 'results';
    document.getElementById('results-grade').textContent = grade;
    document.getElementById('results-title').textContent = title;
    document.getElementById('results-detail').innerHTML = detail +
      '<br><b>Score ' + st.score.toLocaleString('en-US') + '</b> (incl. +' + timeBonus +
      ' time bonus) · ' + Math.round(sortieTime) + 's · hull ' + Math.round(st.plane.hull) + '%';
    document.getElementById('results').classList.remove('hidden');
    audio.chime([659, 880, 1175, 1568]);
  }
  document.getElementById('btn-again').addEventListener('click', function () { if (sortie) startSortie(sortie); });
  document.getElementById('btn-menu').addEventListener('click', toMenu);

  function updateObjective() {
    var p = st.plane;
    if (!sortie) { st.objectiveText = ''; st.objectivePos = null; return; }
    function dist(pos) { return Math.round(F.distance3(p, pos) * 3.28 / 100) / 10 + 'k ft'; }
    switch (sortie.id) {
      case 'rings':
        if (st.ringIdx < st.rings.length) {
          st.objectivePos = st.rings[st.ringIdx];
          st.objectiveText = 'Ring ' + (st.ringIdx + 1) + ' of 8 · ' + dist(st.objectivePos);
        } break;
      case 'cargo':
        if (st.zoneIdx < st.zones.length) {
          var zn = st.zones[st.zoneIdx];
          st.objectivePos = { x: zn.x, y: 120, z: zn.z };
          st.objectiveText = 'Drop crate ' + (st.zoneIdx + 1) + ' of 3 on ' + zn.name + ' (Space) · ' + dist(st.objectivePos);
        } break;
      case 'landing': {
        var rw = world.islands[3].runwayPos;
        st.objectivePos = { x: rw.x, y: rw.y + 30, z: rw.z };
        st.objectiveText = 'Land on the Dunehaven strip · ' + dist(st.objectivePos);
        break; }
      case 'storm':
        st.objectivePos = stage === 0 ? { x: st.rescueBoat.x, y: 60, z: st.rescueBoat.z }
          : { x: 0, y: 300, z: 0 };
        st.objectiveText = (stage === 0 ? 'Fly low over the rescue flare' : 'Race home to Aurelia') +
          ' · ' + dist(st.objectivePos);
        break;
      case 'night':
        if (st.beaconIdx < st.beacons.length) {
          st.objectivePos = st.beacons[st.beaconIdx];
          st.objectiveText = 'Mail beacon ' + (st.beaconIdx + 1) + ' of 3: ' +
            st.objectivePos.name + ' · ' + dist(st.objectivePos);
        } break;
      case 'free':
        st.objectivePos = null;
        st.objectiveText = 'Free flight — low passes, steep banks, altitude score. Esc when done.';
        break;
    }
  }

  function addScore(n, label) {
    st.score += n;
    hud.showBanner(label + '  +' + n, st.t);
    audio.chime();
  }

  /* ---------------- per-sortie logic ---------------- */
  function sortieLogic(dt) {
    var p = st.plane;
    sortieTime += dt;
    if (sortie.id === 'rings' && st.ringIdx < st.rings.length) {
      var r = st.rings[st.ringIdx];
      var d = F.distance3(p, r);
      if (d < r.r) {
        addScore(M.ringScore(d, r.r, p.speed), 'Ring ' + (st.ringIdx + 1) + ' clean!');
        st.ringIdx++;
        if (st.ringIdx >= st.rings.length)
          return finishSortie('Ring Run complete', 'All 8 rings threaded over Aurelia and Brine Cay.');
      }
    }
    if (sortie.id === 'cargo') {
      if (input.consume('Space') && st.zoneIdx < st.zones.length) {
        st.crates.push({ x: p.x, y: p.y - 6, z: p.z, vx: Math.sin(p.heading) * p.speed * 0.82,
          vy: p.vy, vz: Math.cos(p.heading) * p.speed * 0.82, landed: false, zone: st.zoneIdx });
        hud.showBanner('Crate away!', st.t);
      }
      st.crates.forEach(function (cr) {
        if (cr.landed) return;
        cr.vy -= 26 * dt; cr.vx *= (1 - dt * 0.55); cr.vz *= (1 - dt * 0.55);
        cr.x += cr.vx * dt; cr.y += cr.vy * dt; cr.z += cr.vz * dt;
        var gy = W.groundHeight(world.islands, cr.x, cr.z);
        if (cr.y <= gy + 4) {
          cr.y = gy + 4; cr.landed = true;
          var zn = st.zones[cr.zone];
          var d2 = Math.hypot(cr.x - zn.x, cr.z - zn.z);
          var pts = M.cargoScore(d2, zn.r);
          if (pts > 0) addScore(pts, d2 < zn.r * 0.4 ? 'Bullseye drop!' : 'Crate delivered');
          else hud.showBanner('Crate missed the zone', st.t);
          st.zoneIdx++;
          if (st.zoneIdx >= st.zones.length)
            finishSortie('Cargo delivered', 'Three crates dropped across the archipelago.');
        }
      });
    }
    if (sortie.id === 'storm') {
      if (stage === 0) {
        var d3 = Math.hypot(p.x - st.rescueBoat.x, p.z - st.rescueBoat.z);
        if (d3 < 300 && p.y < 240) {
          stage = 1; addScore(400, 'Survivors spotted — flare marked!');
          st.rescueBoat.flare = false;
        }
      } else if (Math.hypot(p.x, p.z) < 520) {
        addScore(300, 'Home over Aurelia');
        return finishSortie('Storm Rescue complete', 'You found the boat in the squall and brought the word home.');
      }
    }
    if (sortie.id === 'night' && st.beaconIdx < st.beacons.length) {
      var bc = st.beacons[st.beaconIdx];
      if (F.distance3(p, bc) < 300) {
        addScore(220, 'Mail away at ' + bc.name + '!');
        st.beaconIdx++;
        if (st.beaconIdx >= st.beacons.length)
          return finishSortie('Night Mail delivered', 'Three beacons touched by moonlight, mail safe at Ember Isle.');
      }
    }
    if (sortie.id === 'free') {
      freeTick += dt;
      if (freeTick > 1) {
        freeTick = 0;
        var ground = W.groundHeight(world.islands, p.x, p.z);
        var agl = p.y - ground;
        var pts2 = 0;
        if (agl < 130 && p.speed > 55) pts2 += 14;
        if (Math.abs(p.bank) > 0.65) pts2 += 10;
        if (p.y > 750) pts2 += 8;
        if (pts2) st.score += pts2;
      }
    }
    // touchdown handling
    if (wasAirborne && p.onGround) {
      var vy = p.vy; // post-contact vy is clamped; use sink estimate from pitch/speed
      var sink = Math.sin(p.pitch) * p.speed;
      if (sortie.id === 'landing') {
        var rw = world.islands[3].runwayPos;
        var off = Math.hypot(p.x - rw.x, p.z - rw.z);
        var pts3 = off < 420 ? M.landingScore(sink, p.speed, off * 0.4) : 0;
        if (pts3 > 0) { st.score += pts3; return finishSortie('Short-strip landing!',
          'Down on the Dunehaven strip at ' + Math.round(p.speed * 1.94) + ' kt.'); }
        hud.showBanner(off >= 420 ? 'That is not the strip!' : 'Too hot — go around!', st.t);
        audio.thud();
      } else if (p.hull <= 0) {
        return finishSortie('Hull lost', 'The Kestrel is more raft than aeroplane now.');
      } else if (sink < -13) { hud.showBanner('Hard arrival!', st.t); audio.thud(); }
    }
    wasAirborne = !p.onGround;
    if (p.hull <= 0) return finishSortie('Hull lost', 'Too many hard arrivals.');
    updateObjective();
  }

  /* ---------------- screenshot poses (?shot=cover|cockpit|ring|night) ---------------- */
  function applyShot(name) {
    mode = 'shot';
    document.getElementById('menu').classList.add('hidden');
    document.getElementById('hud').classList.remove('hidden');
    st.t = 14.25; st.crates = []; st.particles = [];
    function pose(sortieId, x, y, z, heading, bank, pitch, view, score, banner) {
      sortie = M.SORTIES.filter(function (s) { return s.id === sortieId; })[0];
      st.palette = sortie.time; st.view = view; st.score = score;
      st.plane = F.createPlane(x, y, z, heading);
      st.plane.bank = bank; st.plane.pitch = pitch; st.plane.speed = 74; st.plane.throttle = 0.78;
      st.plane.fuel = 82; st.plane.hull = 96;
      document.getElementById('hud-sortie').textContent = sortie.icon + ' ' + sortie.name;
      hud.showBanner(banner, st.t); hud.bannerUntil = 1e9;
      // seed a contrail arc behind the plane
      for (var i = 0; i < 46; i++) {
        var back = i * 17, sway = Math.sin(i * 0.32) * 26;
        [-1, 1].forEach(function (side) {
          st.particles.push({
            x: x - Math.sin(heading) * back + Math.cos(heading) * (side * 30 + sway * 0.3),
            y: y - 4 - i * 0.55, z: z - Math.cos(heading) * back - Math.sin(heading) * (side * 30 + sway * 0.3),
            size: 5 + i * 0.5, life: 0.95 - i / 60 });
        });
      }
    }
    if (name === 'cover') {
      st.rings = M.ringCourse(); st.ringIdx = 1; st.zones = null; st.beacons = null; st.rescueBoat = null;
      pose('rings', -70, 358, -800, 0.18, -0.34, 0.06, 'chase', 1240, 'Ring 2 of 8 — Aurelia ahead');
    } else if (name === 'cockpit') {
      st.rings = M.ringCourse(); st.ringIdx = 2; st.zones = null; st.beacons = null; st.rescueBoat = null;
      pose('rings', -430, 342, -990, 0.38, 0.30, 0.02, 'cockpit', 1980, 'Cockpit — chase the gold ring');
    } else if (name === 'ring') {
      st.rings = M.ringCourse(); st.ringIdx = 4; st.zones = null; st.beacons = null; st.rescueBoat = null;
      pose('rings', 1400, 448, 1360, 0.92, 0.42, 0.04, 'chase', 2610, 'Ring 5 — Brine Cay run');
      st.palette = 'day';
    } else if (name === 'night') {
      st.rings = null; st.zones = null; st.beacons = M.mailBeacons(); st.beaconIdx = 0; st.rescueBoat = null;
      pose('night', -780, 385, -1420, 0.62, -0.26, 0.03, 'chase', 880, 'Night Mail — Aurelia light');
    } else { toMenu(); return; }
    updateObjective();
  }

  /* ---------------- main loop ---------------- */
  var last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (mode === 'shot') {
      st.t += dt * 0.25;
      st.plane.prop += dt * 30;
      renderer.draw(st); hud.update(st);
      return;
    }
    st.t += dt;
    // ambient world motion
    world.boats.forEach(function (b) {
      b.x += Math.sin(b.heading) * b.speed * dt;
      b.z += Math.cos(b.heading) * b.speed * dt;
      if (Math.abs(b.x) > 4600 || Math.abs(b.z) > 4600) b.heading += Math.PI;
    });

    if (mode === 'menu') {
      // slow cinematic orbit behind the menu
      var a = st.t * 0.045;
      st.plane.x = Math.sin(a) * 1750; st.plane.z = Math.cos(a) * 1750 - 300;
      st.plane.y = 400 + Math.sin(st.t * 0.3) * 36;
      st.plane.heading = a + Math.PI / 2 + 0.35;
      st.plane.bank = -0.3; st.plane.pitch = 0.03; st.plane.prop += dt * 34;
      for (var i = 1; i <= 6; i++) if (input.consume('Digit' + i)) startSortie(M.SORTIES[i - 1]);
    }

    if (mode === 'flying' || mode === 'results') {
      if (input.consume('KeyC')) st.view = st.view === 'chase' ? 'cockpit' : 'chase';
      if (input.consume('KeyM')) hud.showBanner(audio.toggleMute() ? 'Sound off' : 'Sound on', st.t);
      if (input.consume('Escape')) { toMenu(); }
      else if (mode === 'results' && input.consume('KeyR')) startSortie(sortie);
      else if (mode === 'flying') {
        var inp = input.read();
        var wind = sortie ? sortie.wind : 3;
        var gust = sortie && sortie.id === 'storm' ? Math.sin(st.t * 1.7) * 9 + Math.sin(st.t * 4.3) * 5 : Math.sin(st.t * 0.9) * 2;
        F.stepPlane(st.plane, inp, {
          windX: wind * 0.45, windZ: wind * 0.2, gust: gust,
          groundY: W.groundHeight(world.islands, st.plane.x, st.plane.z)
        }, dt);
        // contrail
        if (st.plane.speed > 52 && !st.plane.onGround) {
          [-1, 1].forEach(function (side) {
            st.particles.push({
              x: st.plane.x + Math.cos(st.plane.heading) * side * 30,
              y: st.plane.y - 4, z: st.plane.z - Math.sin(st.plane.heading) * side * 30,
              size: 5, life: 1 });
          });
        }
        sortieLogic(dt);
      }
    }
    st.particles = st.particles.filter(function (pt) {
      pt.life -= dt * 0.5; pt.size += dt * 9; pt.y -= dt * 3; return pt.life > 0;
    });
    audio.update(st.plane, mode === 'flying');
    renderer.draw(st);
    if (mode === 'flying' || mode === 'results') hud.update(st);
  }

  var shot = new URLSearchParams(location.search).get('shot');
  if (shot) applyShot(shot); else toMenu();
  requestAnimationFrame(frame);
})();
