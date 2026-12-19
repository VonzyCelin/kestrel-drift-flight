/* Kestrel Drift II — pure flight model (browser + Node testable). */
(function (root) {
  'use strict';
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var wrapAngle = function (a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
  var STALL_SPEED = 26, MAX_SPEED = 118, CRUISE = 62;

  function createPlane(x, y, z, heading) {
    return { x: x || 0, y: y == null ? 260 : y, z: z || 0, heading: heading || 0,
      pitch: 0, bank: 0, speed: CRUISE, throttle: 0.62, vy: 0,
      fuel: 100, hull: 100, stalled: false, onGround: false, prop: 0 };
  }

  /* input: {pitch:-1..1 (up positive), bank:-1..1, throttleDelta, brake}
     env:   {windX, windZ, gust, groundY}  dt seconds. Mutates + returns plane. */
  function stepPlane(p, input, env, dt) {
    input = input || {}; env = env || {};
    dt = clamp(dt, 0, 0.05);
    p.throttle = clamp(p.throttle + (input.throttleDelta || 0) * dt, 0, 1);
    if (input.brake) p.throttle = Math.max(0, p.throttle - dt * 0.8);

    var authority = clamp(p.speed / CRUISE, 0.25, 1.25);
    var targetBank = clamp(input.bank || 0, -1, 1) * 1.05;
    p.bank = lerp(p.bank, targetBank, 1 - Math.exp(-dt * 3.2));
    var targetPitch = clamp(input.pitch || 0, -1, 1) * 0.52;
    p.pitch = lerp(p.pitch, targetPitch, 1 - Math.exp(-dt * 2.6));

    p.stalled = p.speed < STALL_SPEED && !p.onGround;
    if (p.stalled) p.pitch = lerp(p.pitch, -0.45, 1 - Math.exp(-dt * 2.0));

    // Turn rate grows with bank, shrinks with speed (coordinated turn).
    p.heading = wrapAngle(p.heading + Math.tan(p.bank) * 9.81 / Math.max(28, p.speed) * dt * 2.4);

    // Energy: thrust - drag - gravity along flight path.
    var thrust = p.throttle * 26;
    var drag = 0.0021 * p.speed * p.speed + Math.abs(p.bank) * 2.2;
    var gravity = Math.sin(p.pitch) * 21;
    p.speed = clamp(p.speed + (thrust - drag - gravity) * dt, 8, MAX_SPEED);

    var climb = Math.sin(p.pitch) * p.speed * (p.stalled ? 0.25 : 1);
    if (p.stalled) climb -= (STALL_SPEED - p.speed) * 0.55;
    p.vy = lerp(p.vy, climb, 1 - Math.exp(-dt * 2.2));

    var fwdX = Math.sin(p.heading), fwdZ = Math.cos(p.heading);
    var horiz = Math.cos(p.pitch) * p.speed;
    p.x += (fwdX * horiz + (env.windX || 0) + (env.gust || 0)) * dt;
    p.z += (fwdZ * horiz + (env.windZ || 0)) * dt;
    p.y += p.vy * dt;
    p.prop += dt * (6 + p.throttle * 46);
    p.fuel = clamp(p.fuel - dt * (0.16 + p.throttle * 0.55), 0, 100);
    if (p.fuel <= 0) p.throttle = 0;

    var groundY = env.groundY == null ? 0 : env.groundY;
    p.onGround = false;
    if (p.y <= groundY + 2) {
      var impact = -p.vy;
      if (impact > 16) p.hull = clamp(p.hull - (impact - 16) * 2.4, 0, 100);
      p.y = groundY + 2; p.vy = Math.max(0, p.vy); p.onGround = true;
      if (p.pitch < 0) p.pitch = lerp(p.pitch, 0, 0.4);
      p.speed = Math.max(0, p.speed - dt * (input.brake ? 26 : 7));
    }
    p.y = Math.min(p.y, 1400);
    return p;
  }

  function headingDeg(p) { var d = p.heading * 180 / Math.PI; return ((d % 360) + 360) % 360; }
  function compassPoint(deg) {
    var pts = ['N','NE','E','SE','S','SW','W','NW'];
    return pts[Math.round(((deg % 360) + 360) % 360 / 45) % 8];
  }
  function distance3(a, b) { var dx = a.x - b.x, dy = (a.y || 0) - (b.y || 0), dz = a.z - b.z; return Math.sqrt(dx*dx + dy*dy + dz*dz); }
  function bearingTo(from, to) { return Math.atan2(to.x - from.x, to.z - from.z); }

  var api = { clamp: clamp, lerp: lerp, wrapAngle: wrapAngle, createPlane: createPlane,
    stepPlane: stepPlane, headingDeg: headingDeg, compassPoint: compassPoint,
    distance3: distance3, bearingTo: bearingTo,
    STALL_SPEED: STALL_SPEED, MAX_SPEED: MAX_SPEED, CRUISE: CRUISE };
  root.KDFlight = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
