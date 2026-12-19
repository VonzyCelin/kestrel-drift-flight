// Kestrel Drift II — unit tests for the pure flight/mission/world logic.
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
check('headingDeg/compass', F.headingDeg({ heading: Math.PI / 2 }) === 90 && F.compassPoint(90) === 'E'
  && F.compassPoint(0) === 'N' && F.compassPoint(225) === 'SW');
check('wrapAngle', near(F.wrapAngle(Math.PI * 3), Math.PI) || near(F.wrapAngle(Math.PI * 3), -Math.PI));

// world
{
  const world = W.buildWorld();
  check('5 islands', world.islands.length === 5);
  check('island names', world.islands.map(i => i.name).join(',') ===
    'Aurelia,Brine Cay,Cinder Peak,Dunehaven,Ember Isle');
  check('towns/trees/windmills populated', world.islands.every(i => i.housesList.length > 0 && i.treesList.length > 0)
    && world.islands.reduce((n, i) => n + i.windmillList.length, 0) === 7);
  check('2 lighthouses, 3 runways',
    world.islands.filter(i => i.lighthousePos).length === 2 &&
    world.islands.filter(i => i.runwayPos).length === 3);
  check('clouds/boats/bird flocks', world.clouds.length === 70 && world.boats.length === 16 && world.birds.length === 9);
  check('terrain peak at centre, sea at rim',
    W.terrainHeight(world.islands[0], 0, 0) === world.islands[0].h &&
    W.groundHeight(world.islands, 6000, 6000) === 0);
  const again = W.buildWorld();
  check('world generation deterministic',
    JSON.stringify(again.islands[0].housesList[0]) === JSON.stringify(world.islands[0].housesList[0]));
}

// missions + scoring
check('6 sorties', M.SORTIES.length === 6);
check('sortie ids', M.SORTIES.map(s => s.id).join(',') === 'rings,cargo,landing,storm,night,free');
check('8 rings / 3 cargo zones / 3 mail beacons',
  M.ringCourse().length === 8 && M.cargoZones().length === 3 && M.mailBeacons().length === 3);
check('ring centre beats edge, miss scores 0',
  M.ringScore(0, 95, 70) > M.ringScore(80, 95, 70) && M.ringScore(200, 95, 70) === 0);
check('cargo bullseye beats far, wild miss 0',
  M.cargoScore(0, 150) === 300 && M.cargoScore(150, 150) < 300 && M.cargoScore(900, 150) === 0);
check('gentle landing scores, slam/hot scores 0',
  M.landingScore(-2, 40, 10) > 500 && M.landingScore(-20, 40, 0) === 0 && M.landingScore(-2, 95, 0) === 0);
check('grades', M.grade(1000, 1000) === 'S' && M.grade(800, 1000) === 'A' &&
  M.grade(600, 1000) === 'B' && M.grade(400, 1000) === 'C' && M.grade(10, 1000) === 'D');
check('every sortie has a par', M.SORTIES.every(s => M.PARS[s.id] > 0));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
