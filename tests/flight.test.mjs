// flight.test.mjs — headless checks of the flight model and missions (node tests/flight.test.mjs).
import assert from 'node:assert';
import { newPlane, stepFlight } from '../game/js/flight.js';
import { MISSIONS, newMission, stepMission, dropCrate } from '../game/js/missions.js';
import { terrainHeight, RUNWAYS, onRunway } from '../game/js/world.js';

const hooks = { chime() {}, splash() {}, thud() {} };
const idle = { pitch: 0, roll: 0, rudder: 0, throttleDelta: 0, brake: false };

// Takeoff: full throttle, rotate, climb away with the hull intact.
{
  const p = newPlane(MISSIONS.rings.spawn);
  const m = newMission('rings');
  for (let t = 0; t < 30; t += 1 / 60) {
    const inp = { ...idle, throttleDelta: 1,
      pitch: p.speed > 28 && p.pos[1] < 220 ? 0.45 : p.pos[1] >= 220 ? -0.1 : 0 };
    stepMission(m, p, stepFlight(p, inp, 1 / 60, t), 1 / 60, hooks);
  }
  assert.equal(p.onGround, false, 'should be airborne');
  assert.ok(p.pos[1] > 180, `should have climbed, alt ${p.pos[1]}`);
  assert.equal(Math.round(p.hull), 100, 'takeoff should not damage the hull');
  console.log('ok takeoff + climb');
}
// Stall: slow and nose-high drops the nose and sinks.
{
  const p = newPlane({ pos: [0, 500, 0], heading: 0, speed: 20, throttle: 0, gear: false });
  for (let t = 0; t < 6; t += 1 / 60)
    stepFlight(p, { ...idle, pitch: 1, throttleDelta: -1 }, 1 / 60, t);
  assert.equal(p.stall, true, 'should be stalled');
  assert.ok(p.pos[1] < 500, 'stalled plane should sink');
  console.log('ok stall');
}
// Short-strip landing: a gentle approach touches down on Tern Shoal and completes.
{
  const p = newPlane({ pos: [820, 52, 1250], heading: 90, speed: 36, throttle: 0.32 });
  p.flaps = 1; p.flapTarget = 1;
  const m = newMission('landing'); m.tookOff = true;
  for (let t = 0; t < 45 && !m.done; t += 1 / 60) {
    const targetAlt = 14 + 2.35 + Math.max(0, 1130 - p.pos[0]) * 0.05;
    const inp = { ...idle,
      pitch: Math.max(-1, Math.min(1, (targetAlt - p.pos[1]) * 0.05 - p.vy * 0.09)),
      throttleDelta: p.onGround ? -1 : p.speed < 33 ? 0.4 : -0.2,
      brake: p.onGround };
    stepMission(m, p, stepFlight(p, inp, 1 / 60, t), 1 / 60, hooks);
  }
  assert.equal(m.done, true, 'landing mission should complete');
  assert.equal(m.failed, false, `landing should succeed: ${m.finishText}`);
  assert.ok(onRunway(RUNWAYS[1], p.pos[0], p.pos[2], 30), 'should stop on the strip');
  console.log('ok short-strip landing, score', m.score);
}
// Cargo: a dropped crate falls, lands, and scores by distance to the buoy.
{
  const p = newPlane({ pos: [1500, 220, -900], heading: 180, speed: 45, throttle: 0.6, gear: false });
  const m = newMission('cargo'); m.tookOff = true;
  assert.equal(dropCrate(m, p), true);
  for (let t = 0; t < 25; t += 1 / 60)
    stepMission(m, p, stepFlight(p, idle, 1 / 60, t), 1 / 60, hooks);
  assert.equal(m.drops.length, 1, 'crate should have landed');
  assert.ok(m.score > 0, 'crate should score');
  console.log('ok cargo drop,', Math.round(m.drops[0]), 'm from buoy');
}
// Terrain sanity: strips are flat, the sea is wet, Widow Peak is tall.
{
  assert.ok(Math.abs(terrainHeight(0, 260) - 26) < 1, 'home strip elevation');
  assert.ok(terrainHeight(2400, 2400) < 2, 'open sea');
  assert.ok(terrainHeight(-1250, 1350) > 180, 'Widow Peak rises');
  console.log('ok terrain');
}
console.log('all flight tests passed');
