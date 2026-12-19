// missions.js — the four sorties of the Sable Coast mail run. Each mission is a small
// state machine the main loop feeds with flight events; each knows its objective text,
// its target marker, and how it grades you at the end.
import { RINGS, RING_RADIUS, BUOY, RUNWAYS, clamp, rad } from './world.js';
import { headingDeg } from './flight.js';

export const MISSIONS = {
  rings: {
    title: 'Ember Ring Run',
    spawn: { pos: [0, 26 + 2.35, 470], heading: 0, speed: 0, throttle: 0, onGround: true },
    brief: 'Take off north, then thread all 8 ember rings. The lit ring is next.',
  },
  cargo: {
    title: 'Cargo for Gull Rock',
    spawn: { pos: [0, 26 + 2.35, 470], heading: 0, speed: 0, throttle: 0, onGround: true },
    brief: 'Three crates aboard. Drop each one (Space) onto the harbour buoy at Gull Rock.',
  },
  landing: {
    title: 'Short-Strip Landing',
    spawn: { pos: [250, 330, 1250], heading: 90, speed: 52, throttle: 0.42, gear: false, fuel: 22 },
    brief: 'Eastbound for Tern Shoal. Gear down (G), flaps (F), land soft on the short strip and stop.',
  },
  free: {
    title: 'Free Flight',
    spawn: { pos: [-500, 380, 650], heading: 35, speed: 55, throttle: 0.55, gear: false },
    brief: 'The archipelago is yours. Rings glow if you fancy them; land anywhere you dare.',
  },
};

export function newMission(id) {
  return {
    id, time: 0, score: 0, done: false, failed: false, message: '', messageT: 0,
    ringIndex: 0, ringStates: RINGS.map(() => 'todo'),
    cratesLeft: id === 'cargo' ? 3 : 0, crates: [], drops: [],
    bestLanding: null, tookOff: false, landed: false,
  };
}

export function objective(m, plane) {
  if (m.done) return 'Sortie complete — well flown.';
  switch (m.id) {
    case 'rings': {
      if (!plane.onGround || m.tookOff) {
        if (m.ringIndex < RINGS.length)
          return `Ring ${m.ringIndex + 1} of ${RINGS.length} — follow the amber pillar`;
        return 'All rings threaded! Land back at Kestrel Home to finish.';
      }
      return 'Full throttle (Shift), rotate at 55 kt, climb north to the first ring.';
    }
    case 'cargo':
      if (m.cratesLeft > 0 || m.crates.some((c) => !c.landed))
        return `Crates left: ${m.cratesLeft} — drop over the Gull Rock buoy (Space)`;
      return 'All cargo away. Bring her home to Kestrel Home and land.';
    case 'landing':
      return plane.onGround && m.landed
        ? 'Roll out and stop on the strip. Space is the brake.'
        : 'Tern Shoal strip ahead-east. Slow, gear, flaps, aim for the numbers.';
    default:
      return 'Free flight — C for cockpit, rings and strips are yours to play with.';
  }
}

export function targetFor(m, plane) {
  if (m.id === 'rings' && m.ringIndex < RINGS.length) {
    const r = RINGS[m.ringIndex];
    return { x: r.x, y: r.y, z: r.z };
  }
  if (m.id === 'cargo' && (m.cratesLeft > 0 || m.crates.some((c) => !c.landed)))
    return { x: BUOY.x, y: 130, z: BUOY.z };
  if (m.id === 'landing') {
    const rw = RUNWAYS[1];
    return { x: rw.x - 150, y: 90, z: rw.z, pillar: false };
  }
  if ((m.id === 'rings' || m.id === 'cargo') && !m.done && m.tookOff)
    return { x: RUNWAYS[0].x, y: 120, z: RUNWAYS[0].z, pillar: false };
  void plane;
  return null;
}

// Feed one frame of flight into the mission. ev comes from stepFlight.
export function stepMission(m, plane, ev, dt, hooks) {
  if (m.done) return;
  m.time += dt;
  if (m.messageT > 0) m.messageT -= dt;
  if (!plane.onGround && plane.pos[1] > 60) m.tookOff = true;

  // Ring threading: crossing the ring's plane inside its radius counts, either direction.
  if (m.id === 'rings' || m.id === 'free') {
    const i = m.ringIndex;
    if (i < RINGS.length) {
      const r = RINGS[i];
      const d = Math.hypot(plane.pos[0] - r.x, plane.pos[1] - r.y, plane.pos[2] - r.z);
      if (d < RING_RADIUS * 0.92) {
        m.ringStates[i] = 'done';
        m.ringIndex++;
        if (m.ringIndex < RINGS.length) m.ringStates[m.ringIndex] = 'active';
        const centred = clamp(1 - d / RING_RADIUS, 0, 1);
        m.score += Math.round(600 + centred * 700);
        say(m, `Ring ${i + 1} threaded${centred > 0.72 ? ' — dead centre!' : ''} +${Math.round(600 + centred * 700)}`);
        hooks.chime(centred);
      }
    }
  }
  if (m.ringStates.every((s) => s === 'todo') && (m.id === 'rings' || m.id === 'free'))
    m.ringStates[0] = 'active';

  // Cargo crates fall under a little parachute and splash or thud where they land.
  for (const cr of m.crates) {
    if (cr.landed) continue;
    cr.vy -= 9.81 * dt * 0.62;
    cr.vx *= 1 - dt * 0.35; cr.vz *= 1 - dt * 0.35;
    cr.pos[0] += cr.vx * dt; cr.pos[1] += cr.vy * dt; cr.pos[2] += cr.vz * dt;
    cr.spin += dt * 0.8;
    if (cr.pos[1] <= 2.2) {
      cr.pos[1] = 2.2; cr.landed = true;
      const dist = Math.hypot(cr.pos[0] - BUOY.x, cr.pos[2] - BUOY.z);
      const pts = dist < BUOY.radius ? Math.round(900 - dist * 9) : Math.max(0, Math.round(300 - dist * 0.7));
      m.score += pts;
      m.drops.push(dist);
      say(m, dist < BUOY.radius
        ? `Crate on the buoy — ${Math.round(dist)} m from centre! +${pts}`
        : `Crate down ${Math.round(dist)} m from the buoy. +${pts}`);
      hooks.splash(dist < BUOY.radius);
    }
  }

  if (ev.landing) {
    m.landed = true;
    if (!m.bestLanding || ev.landing.quality > m.bestLanding.quality) m.bestLanding = ev.landing;
    if (ev.landing.damage > 0) say(m, `Touchdown: ${ev.landing.verdict} (hull ${Math.round(plane.hull)}%)`);
    else say(m, `Touchdown: ${ev.landing.verdict}. The kettle stays unspilt.`);
    hooks.thud(ev.landing);
  }
  if (ev.splashed) finish(m, false, 'She is a boat now, briefly. The gulls send their regards.');
  if (ev.crashed && !ev.splashed) finish(m, false, 'The Kestrel is firewood. The mail, somehow, survives.');

  // Completion checks.
  const stopped = plane.onGround && plane.speed < 2.5 && m.tookOff;
  if (m.id === 'rings' && m.ringIndex >= RINGS.length && stopped && m.landed) {
    m.score += Math.max(0, Math.round(2400 - m.time * 6)) + Math.round(plane.hull * 6);
    finish(m, true, `Eight rings in ${fmtTime(m.time)}, home in one piece.`);
  }
  if (m.id === 'cargo' && m.cratesLeft === 0 && m.crates.every((c) => c.landed) && stopped && m.landed) {
    m.score += Math.round(plane.hull * 6) + Math.max(0, Math.round(1200 - m.time * 3));
    finish(m, true, `Cargo delivered: ${m.drops.map((d) => Math.round(d) + ' m').join(', ')} from the buoy.`);
  }
  if (m.id === 'landing' && stopped && m.landed) {
    const onStrip = m.bestLanding && m.bestLanding.runway === RUNWAYS[1].name;
    m.score += Math.round((m.bestLanding ? m.bestLanding.quality : 0) * 14)
      + Math.round(plane.hull * 8) + (onStrip ? 700 : 0);
    finish(m, onStrip && plane.hull > 35,
      onStrip ? `Down on Tern Shoal: ${m.bestLanding.verdict}, sink ${m.bestLanding.sink.toFixed(1)} m/s.`
              : 'You stopped, but not on the strip. The sheep are unimpressed.');
  }
  if (plane.fuel <= 0 && plane.onGround && plane.speed < 2 && m.id !== 'free' && !m.done && m.tookOff)
    finish(m, false, 'Out of fuel and out of sky. A long walk home.');
}

export function dropCrate(m, plane) {
  if (m.cratesLeft <= 0 || plane.onGround) return false;
  m.cratesLeft--;
  const h = rad(headingDeg(plane));
  m.crates.push({
    pos: [plane.pos[0], plane.pos[1] - 2.5, plane.pos[2]],
    vx: Math.sin(h) * plane.speed, vy: plane.vy, vz: -Math.cos(h) * plane.speed,
    spin: 0, landed: false,
  });
  say(m, 'Crate away!');
  return true;
}

function say(m, text) { m.message = text; m.messageT = 3.6; }
function finish(m, ok, text) {
  if (m.done) return;
  m.done = true; m.failed = !ok; m.finishText = text;
}
export function grade(m, plane) {
  if (m.failed) return '—';
  const s = m.score + plane.hull * 4;
  if (m.id === 'free') return '✈';
  if (s > 8200) return 'S';
  if (s > 6200) return 'A';
  if (s > 4200) return 'B';
  if (s > 2200) return 'C';
  return 'D';
}
export const fmtTime = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
