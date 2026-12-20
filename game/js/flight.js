// Kestrel Drift III — pure flight model (no DOM, unit-testable in Node).
// Arcade-but-honest: bank turns you, pitch trades speed for height, slow + nose-up
// stalls, throttle fights drag and gravity, ground/water contact costs hull.
// Heading 0 = north (+Z), clockwise positive (east = +X). Units: metres, seconds.
(function (root) {
  'use strict';
  var STALL_SPEED = 26;      // m/s below which lift collapses
  var MAX_SPEED = 118;
  var GRAVITY = 9.8;

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function createPlane(x, y, z, heading) {
    return {
      x: x || 0, y: y == null ? 220 : y, z: z || 0,
      heading: heading || 0, pitch: 0, bank: 0,
      speed: 62, vy: 0, throttle: 0.62,
      fuel: 100, hull: 100, stalled: false, onGround: false,
      propAngle: 0, distance: 0, airTime: 0
    };
  }

  // input: {bank:-1..1, pitch:-1..1 (1 = nose up), throttleDelta:-1..1, brake:bool}
  // env:   {groundY: terrain height under plane, waterY: sea level (0)}
  function stepPlane(p, input, env, dt) {
    input = input || {}; env = env || {};
    dt = clamp(dt || 0, 0, 0.05);
    var groundY = env.groundY == null ? 0 : env.groundY;
    var waterY = env.waterY == null ? 0 : env.waterY;
    var floorY = Math.max(groundY, waterY);

    // throttle
    if (input.throttleDelta) p.throttle = clamp(p.throttle + input.throttleDelta * dt * 0.55, 0, 1);
    if (p.fuel <= 0) p.throttle = 0;

    // control surfaces ease toward commanded attitude
    var bankTarget = clamp(input.bank || 0, -1, 1) * 1.05;         // ~60 deg max bank
    var pitchTarget = clamp(input.pitch || 0, -1, 1) * 0.52;       // ~30 deg
    var authority = clamp(p.speed / 45, 0.25, 1);                   // mushy when slow
    p.bank += (bankTarget - p.bank) * Math.min(1, dt * 3.2 * authority + dt * 0.6);
    p.pitch += (pitchTarget - p.pitch) * Math.min(1, dt * 2.6 * authority + dt * 0.5);

    // stall: too slow with nose up (or just far too slow) -> nose drops, sink builds
    p.stalled = p.speed < STALL_SPEED && !p.onGround;
    if (p.stalled) p.pitch += (-0.42 - p.pitch) * Math.min(1, dt * 1.8);

    // turn rate from bank (coordinated-turn flavour), faster at speed
    if (!p.onGround) {
      var turn = Math.tan(clamp(p.bank, -1.1, 1.1)) * GRAVITY / Math.max(18, p.speed);
      p.heading = wrapAngle(p.heading + turn * dt * 2.1);
    }

    // longitudinal: engine thrust vs drag vs gravity component along flight path
    var thrust = p.throttle * 34;
    var drag = 0.0038 * p.speed * p.speed + (input.brake ? 14 : 0);
    var gravityAlong = Math.sin(p.pitch) * GRAVITY * 1.55;
    p.speed = clamp(p.speed + (thrust - drag - gravityAlong) * dt, 0, MAX_SPEED);

    // vertical speed: pitch * speed, minus stall sink, smoothed
    var targetVy = Math.sin(p.pitch) * p.speed * 0.92;
    if (p.stalled) targetVy -= (STALL_SPEED - p.speed) * 0.85 + 4;
    if (p.speed < 12 && !p.onGround) targetVy = Math.min(targetVy, -6);
    p.vy += (targetVy - p.vy) * Math.min(1, dt * 2.4);

    // integrate position along heading
    var horiz = Math.cos(p.pitch) * p.speed;
    var dx = Math.sin(p.heading) * horiz * dt;
    var dz = Math.cos(p.heading) * horiz * dt;
    p.x += dx; p.z += dz; p.y += p.vy * dt;
    p.distance += Math.sqrt(dx * dx + dz * dz);
    if (!p.onGround) p.airTime += dt;
    p.propAngle += dt * (4 + p.throttle * 46 + p.speed * 0.12);

    // fuel burn
    if (p.throttle > 0.02) p.fuel = Math.max(0, p.fuel - dt * (0.16 + p.throttle * 0.5));

    // ground / water contact
    var clearance = 1.6; // floatplane sits ~1.6 m above surface on its floats
    if (p.y <= floorY + clearance) {
      var impact = -p.vy;
      var hard = impact > 9 || Math.abs(p.bank) > 0.55 || p.pitch < -0.34;
      if (!p.onGround && (hard || impact > 3)) {
        p.hull = Math.max(0, p.hull - (hard ? 14 + impact * 1.6 : impact * 1.1));
      }
      p.y = floorY + clearance;
      p.vy = 0;
      p.onGround = true;
      p.bank += (0 - p.bank) * Math.min(1, dt * 4);
      p.pitch += (0.02 - p.pitch) * Math.min(1, dt * 4);
      // rolling / planing friction; lift off again once fast with nose up
      var friction = groundY > waterY + 0.5 ? 9 : 5.5;
      if (p.throttle < 0.55) p.speed = Math.max(0, p.speed - friction * dt);
      if (p.speed > 34 && (input.pitch || 0) > 0.25) { p.onGround = false; p.vy = 3.5; }
    } else if (p.y > floorY + clearance + 0.4) {
      p.onGround = false;
    }
    return p;
  }

  function headingDeg(p) {
    var d = Math.round(((p.heading * 180 / Math.PI) % 360 + 360) % 360);
    return d === 360 ? 0 : d;
  }
  function compassPoint(deg) {
    var pts = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    return pts[Math.round(((deg % 360) + 360) % 360 / 45) % 8];
  }
  function knots(p) { return Math.round(p.speed * 1.944); }
  function feet(m) { return Math.round(m * 3.281); }

  var api = {
    createPlane: createPlane, stepPlane: stepPlane, clamp: clamp,
    wrapAngle: wrapAngle, headingDeg: headingDeg, compassPoint: compassPoint,
    knots: knots, feet: feet, STALL_SPEED: STALL_SPEED, MAX_SPEED: MAX_SPEED
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KDFlight = api;
})(typeof window !== 'undefined' ? window : globalThis);
