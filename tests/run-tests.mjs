// Kestrel Drift III — unit tests for the pure flight/world/mission logic.
// Run: node tests/run-tests.mjs
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const F = require('../game/js/flight.js');
const W = require('../game/js/world.js');
const M = require('../game/js/missions.js');

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log('  ok  ' + name); }
  else { failed++; console.log('FAIL  ' + name); }
}
function near(a, b, eps = 1e-6) { return Math.abs(a - b) <= eps; }

// flight model
{
  const p = F.createPlane(0, 300, 0, 0);
  for (let i = 0; i < 600; i++) F.stepPlane(p, {}, { groundY: 0 }, 1 / 60);
  check('cruise flight travels north', p.z > 400 && Math.abs(p.x) < 60);
  check('cruise speed stays sane', p.speed > 40 && p.speed < 110);
  check('fuel burns', p.fuel < 100 && p.fuel > 80);
}
{
  const p = F.createPlane(0, 300, 0, 0);
  const h0 = p.heading;
  for (let i = 0; i < 300; i++) F.stepPlane(p, { bank: 1 }, { groundY: 0 }, 1 / 60);
  check('right bank turns right', F.wrapAngle(p.heading - h0) > 0.4);
  check('bank settles near target', p.bank > 0.8 && p.bank <= 1.05);
}
{
  const p = F.createPlane(0, 300, 0, 0);
  p.speed = 20; p.throttle = 0;
  for (let i = 0; i < 120; i++) F.stepPlane(p, { pitch: 1 }, { groundY: 0 }, 1 / 60);
  check('slow + nose-up stalls and drops', p.stalled === true && p.y < 300);
}
{
  const p = F.createPlane(0, 300, 0, 0);
  for (let i = 0; i < 600; i++) F.stepPlane(p, { pitch: 1, throttleDelta: 1 }, { groundY: 0 }, 1 / 60);
  check('full throttle climbs', p.y > 380);
  check('throttle clamps at 1', p.throttle === 1);
}
{
  const p = F.createPlane(0, 14, 0, 0);
  p.vy = -34; p.pitch = -0.5; p.speed = 70;
  for (let i = 0; i < 240; i++) F.stepPlane(p, { pitch: -1 }, { groundY: 0 }, 1 / 60);
  check('hard ground contact costs hull, plane rests on ground', p.hull < 100 && p.onGround && p.y <= 2.01);
}
{
  // gentle water landing on floats: little damage, then takeoff roll lifts off
  const p = F.createPlane(0, 5, 0, 0);
  p.speed = 40; p.throttle = 0.25; p.vy = -2.6; p.pitch = -0.06;
  for (let i = 0; i < 300; i++) F.stepPlane(p, { pitch: -0.12 }, { groundY: -20, waterY: 0 }, 1 / 60);
  check('gentle splashdown keeps hull', p.hull > 92 && p.onGround);
  for (let i = 0; i < 600; i++) F.stepPlane(p, { pitch: 1, throttleDelta: 1 }, { groundY: -20, waterY: 0 }, 1 / 60);
  check('takeoff roll lifts off the water', !p.onGround && p.y > 12);
}
check('headingDeg/compass', F.headingDeg({ heading: Math.PI / 2 }) === 90 && F.compassPoint(90) === 'E'
  && F.compassPoint(0) === 'N' && F.compassPoint(225) === 'SW');
check('wrapAngle', near(F.wrapAngle(Math.PI * 3), Math.PI) || near(F.wrapAngle(Math.PI * 3), -Math.PI));
check('knots/feet conversions', F.knots({ speed: 51.44 }) === 100 && F.feet(304.8) === 1000);

// world
{
  const world = W.buildWorld();
  check('5 islands', world.islands.length === 5);
  check('island names', world.islands.map(i => i.name).join(',') ===
    'Aurelia,Brine Cay,Cinder Peak,Dunehaven,Ember Isle');
  const houses = world.islands.reduce((n, i) => n + i.houses.length, 0);
  const trees = world.islands.reduce((n, i) => n + i.trees.length, 0);
  const palms = world.islands.reduce((n, i) => n + i.palms.length, 0);
  check('towns populated (200+ houses)', houses >= 200);
  check('forests + palms populated', trees >= 600 && palms >= 100);
  check('7 windmills', world.islands.reduce((n, i) => n + i.windmills.length, 0) === 7);
  check('4 lighthouses, 10 boats, clouds', world.lighthouses.length === 4 && world.boats.length === 10 && world.clouds.length >= 40);
  check('volcano is the high point', world.heightAt(1350, 950) > 230);
  check('crater dips below rim', world.heightAt(1350, 950) < world.heightAt(1350 + 95, 950) + 30);
  check('open sea is below water', world.heightAt(-3000, 3000) < 0);
  check('runway flattened to strip height', Math.abs(world.heightAt(world.runway.x, world.runway.z) - world.runway.y) < 1.5);
  check('Dunehaven strip flattened', Math.abs(world.heightAt(world.strip.x, world.strip.z) - world.strip.y) < 1.5);
  const again = W.buildWorld();
  check('world layout is deterministic',
    again.islands[0].houses[3].x === world.islands[0].houses[3].x &&
    again.heightAt(123, -456) === world.heightAt(123, -456));
}

// missions
{
  check('6 sorties', M.SORTIES.length === 6);
  check('sortie ids', M.SORTIES.map(s => s.id).join(',') === 'rings,cargo,landing,lighthouses,volcano,free');
  check('every sortie starts airborne with a brief',
    M.SORTIES.every(s => s.start.y > 120 && s.brief.length > 30 && M.PALETTES[s.palette]));
  check('ring rally has 10 rings, volcano 8',
    M.SORTIES[0].rings.length === 10 && M.SORTIES[4].rings.length === 8);
  check('cargo has 4 pads', M.SORTIES[1].pads.length === 4);
  check('all palettes are bright (sun high, sky light)',
    Object.values(M.PALETTES).every(p => p.sun[1] > 0.25 && p.skyBot[0] > 0.8));
  check('ringScore centre double / edge / miss',
    M.ringScore(4, 34) === 200 && M.ringScore(30, 34) > 100 && M.ringScore(40, 34) === 0);
  check('cargoScore bullseye tiers',
    M.cargoScore(10) === 300 && M.cargoScore(50) === 200 && M.cargoScore(100) === 100 && M.cargoScore(400) === 0);
  check('landingScore rewards gentle centred touchdown',
    M.landingScore({ touchdownSpeed: 58, sinkRate: 1.4, centreOffset: 1, alongFrac: 0.3 }) >
    M.landingScore({ touchdownSpeed: 95, sinkRate: 6, centreOffset: 14, alongFrac: 0.95 }));
  check('grades', M.gradeFor(10000, 150, true) === 'S' && M.gradeFor(10, 150, true) === 'D'
    && M.gradeFor(3000, 0, true) === 'S' && M.gradeFor(500, 150, false) === '—');
  check('timeBonus only under par', M.timeBonus(100, 150) === 100 && M.timeBonus(200, 150) === 0);
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
