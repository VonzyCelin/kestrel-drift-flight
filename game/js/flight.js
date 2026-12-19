// flight.js — the Kestrel's flight model: throttle, lift, stall, banked turns, wind,
// fuel and hull. Arcade-honest: energy matters, slow + steep = stall, and the ground
// always wins an argument. The mission layer reads the events this returns.
import { WORLD, RUNWAYS, terrainHeight, onRunway, runwayLocal, clamp, lerp, rad, deg, wrapDeg, angleDiff } from './world.js';
import { basis } from './renderer.js';

export const PLANE = {
  stallSpeed: 24,        // m/s clean; flaps lower it
  maxSpeed: 96,
  gearHeight: 2.35,      // belly-to-wheel, metres
};

export function newPlane(spawn) {
  return {
    pos: [...spawn.pos], yaw: rad(spawn.heading || 0), pitch: spawn.pitch || 0, roll: 0,
    speed: spawn.speed || 0, throttle: spawn.throttle || 0,
    vy: 0, fuel: spawn.fuel ?? 100, hull: 100,
    gear: spawn.gear !== false, gearT: spawn.gear === false ? 0 : 1,
    flaps: 0, flapTarget: 0, propAngle: 0,
    aileron: 0, elevator: 0, rudder: 0,
    onGround: !!spawn.onGround, crashed: false, splashed: false,
    gForce: 1, stall: false, buffet: 0,
  };
}
export const headingDeg = (plane) => wrapDeg(deg(plane.yaw));
export const knots = (plane) => plane.speed * 1.944;
export const altitudeFt = (plane) => plane.pos[1] * 3.281;

function gustAt(pos, time) {
  // Layered sine gusts: stronger near the ridges, calm on the strip.
  const ridge = clamp(pos[1] / 300, 0.25, 1);
  return {
    x: Math.sin(time * 0.7 + pos[2] * 0.004) * WORLD.gustAmp * ridge,
    z: Math.cos(time * 0.53 + pos[0] * 0.003) * WORLD.gustAmp * 0.7 * ridge,
    y: Math.sin(time * 1.31 + pos[0] * 0.006 + pos[2] * 0.005) * 0.55 * ridge,
  };
}

// Advance the plane one step. input: {pitch, roll, rudder, throttleDelta, brake} in -1..1.
// Returns events: {touchedDown, landing:{...}, crashed, splashed, stallStart}
export function stepFlight(plane, input, dt, time) {
  const ev = {};
  if (plane.crashed) return ev;
  plane.aileron = lerp(plane.aileron, input.roll, 1 - Math.exp(-dt * 9));
  plane.elevator = lerp(plane.elevator, input.pitch, 1 - Math.exp(-dt * 9));
  plane.rudder = lerp(plane.rudder, input.rudder, 1 - Math.exp(-dt * 7));
  plane.throttle = clamp(plane.throttle + input.throttleDelta * dt * 0.55, 0, 1);
  if (plane.fuel <= 0) plane.throttle = Math.max(0, plane.throttle - dt * 0.8);
  plane.flaps = lerp(plane.flaps, plane.flapTarget, 1 - Math.exp(-dt * 3.5));
  plane.gearT = clamp(plane.gearT + (plane.gear ? dt : -dt) * 0.55, 0, 1);
  plane.propAngle += dt * (4 + plane.throttle * 46) * (plane.fuel > 0 ? 1 : 0.25);
  plane.fuel = Math.max(0, plane.fuel - dt * (0.12 + plane.throttle * plane.throttle * 0.85));

  const stallSpeed = PLANE.stallSpeed * (1 - plane.flaps * 0.24);
  const authority = clamp(plane.speed / 46, 0, 1.15);       // controls bite with airflow
  const wasStall = plane.stall;
  plane.stall = !plane.onGround && plane.speed < stallSpeed;
  if (plane.stall && !wasStall) ev.stallStart = true;
  plane.buffet = plane.stall ? clamp(1 - plane.speed / stallSpeed, 0, 1) : 0;

  // --- attitude ---
  const pitchRate = plane.elevator * 0.62 * authority;
  plane.pitch = clamp(plane.pitch + pitchRate * dt, rad(-52), rad(46));
  if (plane.stall) plane.pitch = lerp(plane.pitch, rad(-24), dt * 1.1); // nose drops
  const targetRoll = plane.onGround ? 0 : clamp(plane.aileron * rad(68), rad(-75), rad(75));
  plane.roll = lerp(plane.roll, targetRoll, 1 - Math.exp(-dt * 2.6));
  // Coordinated turn from bank, plus rudder skid.
  const turnRate = plane.onGround
    ? plane.rudder * clamp(plane.speed / 14, 0, 1) * 0.5
    : (Math.tan(clamp(plane.roll, rad(-70), rad(70))) * 9.81) / Math.max(plane.speed, 18)
      + plane.rudder * 0.14 * authority;
  plane.yaw += turnRate * dt;
  plane.gForce = plane.onGround ? 1 : clamp(1 / Math.max(Math.cos(plane.roll), 0.34), 1, 3.2);

  // --- energy: thrust vs drag vs gravity along the flight path ---
  const thrust = plane.throttle * 15.5 * (plane.fuel > 0 ? 1 : 0);
  const dragK = 0.00215 + plane.flaps * 0.0011 + plane.gearT * 0.00055
    + Math.abs(plane.roll) * 0.00045;
  const drag = dragK * plane.speed * plane.speed;
  const gravityAlong = -9.81 * Math.sin(plane.pitch);
  plane.speed = clamp(plane.speed + (thrust - drag + gravityAlong) * dt, 0, PLANE.maxSpeed);
  if (input.brake && plane.onGround) plane.speed = Math.max(0, plane.speed - dt * 13);

  // --- lift-off: fast enough and nose up, and the wheels leave the strip ---
  if (plane.onGround && plane.speed > stallSpeed * 1.04 && plane.pitch > rad(3)) {
    plane.onGround = false;
    ev.liftoff = true;
  }

  // --- velocity: forward along the nose, sinking when lift runs out ---
  const b = basis(plane.yaw, plane.pitch, plane.roll);
  const liftFactor = plane.onGround ? 0 : clamp(plane.speed / (stallSpeed * 1.45), 0, 1);
  const sink = plane.onGround ? 0 : (1 - liftFactor) * 11 + plane.buffet * 5;
  const gust = plane.onGround ? { x: 0, z: 0, y: 0 } : gustAt(plane.pos, time);
  const vx = b.fwd[0] * plane.speed + WORLD.wind.x * (plane.onGround ? 0 : 1) + gust.x;
  const vz = b.fwd[2] * plane.speed + WORLD.wind.z * (plane.onGround ? 0 : 1) + gust.z;
  let vy = b.fwd[1] * plane.speed - sink + gust.y;
  if (plane.onGround) vy = 0;
  plane.vy = vy;
  plane.pos[0] += vx * dt;
  plane.pos[2] += vz * dt;
  plane.pos[1] += vy * dt;
  // Soft world edge: a gentle headwind wall turns you back toward the islands.
  const edge = WORLD.size * 0.62;
  plane.pos[0] = clamp(plane.pos[0], -edge, edge);
  plane.pos[2] = clamp(plane.pos[2], -edge, edge);
  plane.pos[1] = Math.min(plane.pos[1], 1500);

  // --- ground contact ---
  const ground = terrainHeight(plane.pos[0], plane.pos[2]);
  const belly = ground + PLANE.gearHeight * Math.max(plane.gearT, 0.25);
  const runway = RUNWAYS.find((rw) => onRunway(rw, plane.pos[0], plane.pos[2], 6));
  const floorY = runway ? runway.elev + PLANE.gearHeight * Math.max(plane.gearT, 0.25) : belly;
  if (plane.pos[1] <= floorY) {
    const wasAirborne = !plane.onGround;
    plane.pos[1] = floorY;
    if (ground < 1.5 && !runway) {           // the sea
      plane.splashed = true; plane.crashed = true; ev.splashed = true;
      plane.speed = 0; return ev;
    }
    if (wasAirborne) {
      ev.touchedDown = true;
      ev.landing = judgeLanding(plane, runway, vy);
      plane.hull = clamp(plane.hull - ev.landing.damage, 0, 100);
      if (ev.landing.fatal || plane.hull <= 0) { plane.crashed = true; ev.crashed = true; }
    }
    plane.onGround = true;
    if (plane.speed < stallSpeed) plane.pitch = lerp(plane.pitch, 0, dt * 6);
    plane.roll = lerp(plane.roll, 0, dt * 6);
    // Rolling resistance: grass and sand grab harder than asphalt.
    const rough = runway ? 0.55 : 2.6;
    if (plane.throttle < 0.25) plane.speed = Math.max(0, plane.speed - rough * dt * (1 + plane.speed * 0.02));
    if (!runway && plane.speed > 26 && ground > 40) {  // ploughing into a hillside
      plane.hull = clamp(plane.hull - dt * 26, 0, 100);
      if (plane.hull <= 0) { plane.crashed = true; ev.crashed = true; }
    }
  } else if (plane.pos[1] > floorY + 0.6) {
    plane.onGround = false;
  }
  return ev;
}

// How good was that arrival? Sink rate, speed, alignment, gear and surface decide.
export function judgeLanding(plane, runway, vy) {
  const sink = -vy;
  const align = runway ? Math.abs(angleDiff(headingDeg(plane), runway.heading)) : 180;
  const alignErr = Math.min(align, Math.abs(align - 180));
  let damage = 0, verdict = 'smooth';
  if (sink > 7.5) { damage += 100; verdict = 'fatal sink'; }
  else if (sink > 5) { damage += 42; verdict = 'hard arrival'; }
  else if (sink > 3.2) { damage += 16; verdict = 'firm thump'; }
  else if (sink > 1.6) { damage += 4; verdict = 'positive touchdown'; }
  if (!runway) { damage += 30; verdict = 'off-strip landing'; }
  if (plane.gearT < 0.6) { damage += 38; verdict = 'belly landing'; }
  if (runway && alignErr > 24) { damage += 26; verdict = 'sideways arrival'; }
  if (plane.speed > 62) { damage += 18; verdict = 'far too fast'; }
  if (Math.abs(deg(plane.roll)) > 16) { damage += 22; verdict = 'wing-first arrival'; }
  const quality = clamp(100 - damage - sink * 6 - alignErr * 0.5, 0, 100);
  return { sink, damage, verdict, quality, runway: runway ? runway.name : null,
           fatal: damage >= 100, alignErr };
}

// Where the plane will be if it keeps this heading — for the cargo drop sight.
export function predictDrop(plane, crateVy0 = 0) {
  let x = plane.pos[0], y = plane.pos[1] - 2, z = plane.pos[2];
  const b = basis(plane.yaw, plane.pitch, plane.roll);
  let vx = b.fwd[0] * plane.speed, vy = b.fwd[1] * plane.speed + crateVy0, vz = b.fwd[2] * plane.speed;
  for (let t = 0; t < 30; t += 0.1) {
    vy -= 9.81 * 0.1 * 0.62;                    // parachute drag
    vx *= 0.985; vz *= 0.985;
    x += vx * 0.1; y += vy * 0.1; z += vz * 0.1;
    if (y <= Math.max(0, terrainHeight(x, z))) break;
  }
  return { x, z };
}
