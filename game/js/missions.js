/* Kestrel Drift II — 6 sorties: definitions, scoring, grades (pure). */
(function (root) {
  'use strict';
  var SORTIES = [
    { id: 'rings',   icon: '◎', name: 'Ring Run',        time: 'golden', wind: 3,
      brief: 'Thread 8 glowing rings over Aurelia and Brine Cay. Centre hits score double.',
      start: { x: -250, y: 330, z: -1750, heading: 0.12 } },
    { id: 'cargo',   icon: '▣', name: 'Cargo Drop',      time: 'day', wind: 5,
      brief: 'Drop 3 supply crates (Space) onto the marked zones. Closer to the bullseye, more points.',
      start: { x: 900, y: 420, z: -1500, heading: -0.4 } },
    { id: 'landing', icon: '✈', name: 'Short-Strip Landing', time: 'golden', wind: 4,
      brief: 'Fly the circuit and put her down gently on Dunehaven strip. Slow, flat, centred.',
      start: { x: 1950, y: 380, z: -3900, heading: 0.5 } },
    { id: 'storm',   icon: '⚡', name: 'Storm Rescue',    time: 'storm', wind: 16,
      brief: 'A fishing boat is taking water in the squall. Fly low over its flare, then race home.',
      start: { x: 1500, y: 360, z: 600, heading: 0.9 } },
    { id: 'night',   icon: '☾', name: 'Night Mail',      time: 'night', wind: 2,
      brief: 'Carry the mail by moonlight: touch 3 lighthouse beacons, land at Ember Isle.',
      start: { x: -900, y: 420, z: -600, heading: -2.2 } },
    { id: 'free',    icon: '✦', name: 'Free Flight',     time: 'golden', wind: 3,
      brief: 'Five islands, no orders. Score for low passes, steep banks and altitude.',
      start: { x: 0, y: 380, z: -2100, heading: 0 } }
  ];

  function ringCourse() {
    var pts = [], i;
    var route = [[-180,330,-1050],[120,380,-350],[420,430,420],[950,470,1050],
                 [1650,440,1500],[2300,400,1850],[2750,430,2350],[2100,520,2900]];
    for (i = 0; i < route.length; i++) pts.push({ x: route[i][0], y: route[i][1], z: route[i][2], r: 95 });
    return pts;
  }
  function cargoZones() {
    return [ { x: 350, z: 250, r: 150, name: 'Aurelia market' },
             { x: 2550, z: 1750, r: 150, name: 'Brine Cay dock' },
             { x: -2400, z: -1750, r: 150, name: 'Ember Isle green' } ];
  }
  function mailBeacons() {
    return [ { x: 803, y: 300, z: 294, name: 'Aurelia light' },
             { x: -2225, y: 300, z: -1758, name: 'Ember light' },
             { x: -2750, y: 330, z: -1950, name: 'Ember Isle' } ];
  }

  /* Scoring helpers — all pure, all unit-tested. */
  function ringScore(distFromCentre, ringR, speed) {
    if (distFromCentre > ringR) return 0;
    var centre = 1 - distFromCentre / ringR;
    return Math.round(100 + centre * 200 + Math.max(0, speed - 60));
  }
  function cargoScore(dist, zoneR) {
    if (dist > zoneR * 2.2) return 0;
    return Math.max(10, Math.round(300 * (1 - dist / (zoneR * 2.2))));
  }
  function landingScore(touchdownVy, speed, centreOffset) {
    if (touchdownVy < -14 || speed > 78) return 0;
    var soft = Math.max(0, 1 - Math.abs(touchdownVy) / 14);
    var slow = Math.max(0, 1 - Math.max(0, speed - 34) / 44);
    var centred = Math.max(0, 1 - centreOffset / 160);
    return Math.round(150 + soft * 250 + slow * 150 + centred * 150);
  }
  function grade(score, par) {
    var ratio = par > 0 ? score / par : 0;
    if (ratio >= 0.92) return 'S';
    if (ratio >= 0.75) return 'A';
    if (ratio >= 0.55) return 'B';
    if (ratio >= 0.35) return 'C';
    return 'D';
  }
  var PARS = { rings: 2100, cargo: 800, landing: 650, storm: 700, night: 800, free: 600 };

  var api = { SORTIES: SORTIES, ringCourse: ringCourse, cargoZones: cargoZones,
    mailBeacons: mailBeacons, ringScore: ringScore, cargoScore: cargoScore,
    landingScore: landingScore, grade: grade, PARS: PARS };
  root.KDMissions = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
