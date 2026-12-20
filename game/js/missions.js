// Kestrel Drift III — six sunlit sorties over the archipelago.
// Pure definitions + scoring helpers (Node-testable); main.js runs the state.
(function (root) {
  'use strict';

  // palette: sun direction/colour, sky + fog colours — every sortie is bright.
  var PALETTES = {
    morning: { sun: [-0.55, 0.62, 0.45], sunCol: [1.0, 0.93, 0.80], skyTop: [0.16, 0.45, 0.85],
               skyMid: [0.45, 0.72, 0.96], skyBot: [0.92, 0.96, 1.0], fog: [0.78, 0.88, 0.98], fogFar: 5200 },
    noon:    { sun: [0.25, 0.92, 0.30], sunCol: [1.0, 0.98, 0.92], skyTop: [0.10, 0.42, 0.88],
               skyMid: [0.38, 0.70, 0.97], skyBot: [0.88, 0.95, 1.0], fog: [0.76, 0.87, 0.98], fogFar: 5600 },
    golden:  { sun: [-0.78, 0.30, 0.38], sunCol: [1.0, 0.72, 0.42], skyTop: [0.22, 0.42, 0.78],
               skyMid: [0.98, 0.62, 0.38], skyBot: [1.0, 0.85, 0.60], fog: [0.96, 0.76, 0.58], fogFar: 4800 },
    peach:   { sun: [0.72, 0.38, -0.30], sunCol: [1.0, 0.80, 0.58], skyTop: [0.30, 0.50, 0.86],
               skyMid: [0.99, 0.72, 0.55], skyBot: [1.0, 0.90, 0.72], fog: [0.97, 0.82, 0.66], fogFar: 5000 }
  };

  function ring(x, y, z, heading) { return { x: x, y: y, z: z, heading: heading, r: 34 }; }

  var SORTIES = [
    {
      id: 'rings', icon: '◎', name: 'Ring Rally', palette: 'morning', par: 150,
      brief: 'Thread 10 gold rings from Aurelia town to Brine Cay. Centre hits pay double.',
      start: { x: 60, y: 190, z: -760, heading: 0.05 },
      rings: [
        ring(70, 175, -430, 0), ring(40, 205, -120, 0), ring(-60, 235, 210, -0.2),
        ring(-300, 215, 430, -0.6), ring(-560, 185, 560, -0.85), ring(-830, 200, 640, -1.0),
        ring(-1080, 175, 720, -1.1), ring(-1250, 150, 860, -1.5), ring(-1330, 185, 1120, -2.6),
        ring(-1150, 230, 1330, -2.2)
      ]
    },
    {
      id: 'cargo', icon: '▣', name: 'Cargo Drop', palette: 'noon', par: 210,
      brief: 'Drop 4 supply crates (Space) onto the marked pads. Bullseyes pay best.',
      start: { x: -500, y: 260, z: -500, heading: 0.7 },
      pads: [
        { x: 180, z: 120, label: 'Aurelia market' }, { x: -1180, z: 700, label: 'Brine Cay dock' },
        { x: 1120, z: -900, label: 'Dunehaven strip' }, { x: -1080, z: -880, label: 'Ember Isle square' }
      ]
    },
    {
      id: 'landing', icon: '✈', name: 'Short-Strip Landing', palette: 'golden', par: 120,
      brief: 'Put her down slow, flat and centred on the Dunehaven strip. Grease it for an S.',
      start: { x: 420, y: 240, z: -1560, heading: 0.55 }
    },
    {
      id: 'lighthouses', icon: '⚓', name: 'Lighthouse Tour', palette: 'peach', par: 240,
      brief: 'Buzz all 4 lighthouses low and close, then land back at Aurelia.',
      start: { x: 60, y: 200, z: -700, heading: 0.1 }
    },
    {
      id: 'volcano', icon: '△', name: 'Volcano Slalom', palette: 'golden', par: 170,
      brief: 'Slalom 8 rings around Cinder Peak and over the glowing crater.',
      start: { x: 620, y: 300, z: 260, heading: 0.75 },
      rings: [
        ring(900, 300, 560, 0.8), ring(1120, 340, 760, 0.9), ring(1280, 420, 900, 1.2),
        ring(1350, 470, 950, 1.57), ring(1430, 420, 1010, 2.0), ring(1560, 340, 1180, 2.4),
        ring(1420, 280, 1420, 3.0), ring(1120, 260, 1480, -2.6)
      ]
    },
    {
      id: 'free', icon: '✦', name: 'Free Flight', palette: 'morning', par: 0,
      brief: 'Five islands, no orders. Score for low passes, steep banks and altitude.',
      start: { x: 60, y: 220, z: -820, heading: 0.05 }
    }
  ];

  function gradeFor(score, par, finished) {
    if (!finished) return '—';
    if (par <= 0) return score >= 2500 ? 'S' : score >= 1500 ? 'A' : score >= 800 ? 'B' : 'C';
    var ratio = score / par;
    return ratio >= 4.2 ? 'S' : ratio >= 3.2 ? 'A' : ratio >= 2.2 ? 'B' : ratio >= 1.2 ? 'C' : 'D';
  }
  // ring pass: dist from ring centre in the ring plane -> points (0 = miss)
  function ringScore(distFromCentre, ringRadius) {
    if (distFromCentre > ringRadius) return 0;
    if (distFromCentre < ringRadius * 0.38) return 200;   // centre hit, double
    return 100 + Math.round(60 * (1 - distFromCentre / ringRadius));
  }
  function cargoScore(distFromPad) {
    if (distFromPad <= 26) return 300;
    if (distFromPad <= 60) return 200;
    if (distFromPad <= 120) return 100;
    return 0;
  }
  function landingScore(o) {
    // o: {touchdownSpeed kt, sinkRate m/s, centreOffset m, alongFrac 0..1}
    var s = 500;
    s -= Math.max(0, o.touchdownSpeed - 62) * 4;
    s -= Math.max(0, o.sinkRate - 2.2) * 55;
    s -= o.centreOffset * 6;
    if (o.alongFrac < 0.12 || o.alongFrac > 0.88) s -= 120;
    return Math.max(40, Math.round(s));
  }
  function timeBonus(seconds, par) {
    if (par <= 0) return 0;
    return Math.max(0, Math.round((par - seconds) * 2));
  }

  var api = {
    SORTIES: SORTIES, PALETTES: PALETTES, gradeFor: gradeFor,
    ringScore: ringScore, cargoScore: cargoScore, landingScore: landingScore, timeBonus: timeBonus
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KDMissions = api;
})(typeof window !== 'undefined' ? window : globalThis);
