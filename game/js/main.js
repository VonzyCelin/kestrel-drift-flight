// main.js — Kestrel Drift's boot and heartbeat: screens, cameras, the fixed-step
// flight loop, particles, and wiring between input, missions, HUD and sound.
import { createRenderer, basis } from './renderer.js';
import { drawHUD } from './hud.js';
import { Input } from './input.js';
import { FlightAudio } from './audio.js';
import { newPlane, stepFlight } from './flight.js';
import { MISSIONS, newMission, stepMission, dropCrate, grade, fmtTime, targetFor } from './missions.js';
import { shotPose } from './shots.js';
import { clamp, lerp, rad, terrainHeight } from './world.js';

const glCanvas = document.getElementById('gl');
const hudCanvas = document.getElementById('hud');
const hudCtx = hudCanvas.getContext('2d');
const renderer = createRenderer(glCanvas);
const audio = new FlightAudio();

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');

const game = {
  screen: 'title',           // title | flying | paused | debrief
  missionId: 'rings',
  plane: null, mission: null,
  cameraMode: 'chase',       // chase | cockpit | tower
  camera: { pos: [0, 200, 700], yaw: 0, pitch: 0, roll: 0, fov: 62 },
  time: 0, particles: [], shake: 0, stallHornT: 0,
};

function startMission(id) {
  game.missionId = id;
  game.plane = newPlane(MISSIONS[id].spawn);
  game.mission = newMission(id);
  game.particles = [];
  game.cameraMode = 'chase';
  game.screen = 'flying';
  document.getElementById('title').classList.add('hidden');
  document.getElementById('debrief').classList.add('hidden');
  document.getElementById('paused').classList.add('hidden');
  audio.start(); audio.click();
}
function toMenu() {
  game.screen = 'title';
  document.getElementById('title').classList.remove('hidden');
  document.getElementById('debrief').classList.add('hidden');
  document.getElementById('paused').classList.add('hidden');
}
function showDebrief() {
  const m = game.mission, p = game.plane;
  document.getElementById('debrief-kicker').textContent =
    m.failed ? 'SORTIE LOST' : 'SORTIE COMPLETE';
  document.getElementById('debrief-title').textContent =
    m.failed ? 'The coast keeps her' : 'Well flown, pilot';
  document.getElementById('debrief-grade').textContent = grade(m, p);
  document.getElementById('debrief-body').textContent =
    `${m.finishText || ''}\nScore ${m.score} · time ${fmtTime(m.time)} · hull ${Math.round(p.hull)}% · fuel ${Math.round(p.fuel)}%`;
  document.getElementById('debrief').classList.remove('hidden');
  audio.fanfare(!m.failed);
}

document.querySelectorAll('[data-mission]').forEach((btn) =>
  btn.addEventListener('click', () => startMission(btn.dataset.mission)));
document.getElementById('again').addEventListener('click', () => startMission(game.missionId));
document.getElementById('tomenu').addEventListener('click', toMenu);
document.getElementById('resume').addEventListener('click', () => togglePause(false));
document.getElementById('quitmenu').addEventListener('click', toMenu);
function togglePause(force) {
  if (game.screen !== 'flying' && game.screen !== 'paused') return;
  const pause = force !== undefined ? force : game.screen === 'flying';
  game.screen = pause ? 'paused' : 'flying';
  document.getElementById('paused').classList.toggle('hidden', !pause);
}

const input = new Input(glCanvas, {
  gesture: () => audio.start(),
  wheel: (dir) => {
    if (game.plane && game.screen === 'flying')
      game.plane.throttle = clamp(game.plane.throttle + dir * 0.07, 0, 1);
  },
  key: (code) => {
    audio.start();
    if (game.screen === 'title') {
      const pick = { Digit1: 'rings', Digit2: 'cargo', Digit3: 'landing', Digit4: 'free' }[code];
      if (pick) startMission(pick);
      return;
    }
    if (code === 'KeyP' || code === 'Escape') { togglePause(); return; }
    if (game.screen !== 'flying' || !game.plane) return;
    const p = game.plane;
    if (code === 'KeyC') {
      game.cameraMode = game.cameraMode === 'chase' ? 'cockpit'
        : game.cameraMode === 'cockpit' ? 'tower' : 'chase';
      audio.click();
    }
    if (code === 'KeyG' && !p.onGround) { p.gear = !p.gear; audio.click(); }
    if (code === 'KeyF') {
      p.flapTarget = p.flapTarget > 0.6 ? 0 : p.flapTarget > 0.1 ? 1 : 0.5;
      audio.click();
    }
    if (code === 'Space' && game.missionId === 'cargo' && !p.onGround) {
      if (dropCrate(game.mission, p)) audio.click();
    }
    if (code === 'KeyM') audio.toggleMute();
    if (code === 'KeyR') startMission(game.missionId);
  },
});

// Exhaust puffs, wingtip vapour in hard turns, spray and dust on arrival.
function spawnParticles(dt) {
  const p = game.plane;
  if (!p) return;
  const b = basis(p.yaw, p.pitch, p.roll);
  if (p.throttle > 0.55 && Math.random() < dt * 22) {
    game.particles.push({
      pos: [p.pos[0] - b.fwd[0] * 5, p.pos[1] - b.fwd[1] * 5 - 0.4, p.pos[2] - b.fwd[2] * 5],
      vel: [-b.fwd[0] * 9, 0.6, -b.fwd[2] * 9], size: 0.55, life: 0.9,
      color: p.hull < 45 ? [0.25, 0.24, 0.24] : [0.9, 0.88, 0.85], glow: 0.25,
    });
  }
  if (Math.abs(p.roll) > rad(42) && p.speed > 44) {
    for (const s of [-1, 1]) {
      if (Math.random() > dt * 30) continue;
      game.particles.push({
        pos: [p.pos[0] + b.right[0] * 6.4 * s, p.pos[1] + b.right[1] * 6.4 * s,
              p.pos[2] + b.right[2] * 6.4 * s],
        vel: [0, -0.4, 0], size: 0.4, life: 0.7, color: [0.97, 0.97, 0.98], glow: 0.5,
      });
    }
  }
  for (const pt of game.particles) {
    pt.life -= dt;
    pt.pos[0] += pt.vel[0] * dt; pt.pos[1] += pt.vel[1] * dt; pt.pos[2] += pt.vel[2] * dt;
    pt.size += dt * 1.6;
  }
  game.particles = game.particles.filter((pt) => pt.life > 0);
}
function burst(pos, color, n = 26, spread = 9) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    game.particles.push({
      pos: [...pos],
      vel: [Math.cos(a) * spread * Math.random(), 3 + Math.random() * 7, Math.sin(a) * spread * Math.random()],
      size: 0.8 + Math.random(), life: 1 + Math.random() * 0.8, color, glow: 0.3,
    });
  }
}

const hooks = {
  chime: (c) => audio.chime(c),
  splash: (on) => audio.splash(on),
  thud: (landing) => {
    audio.thud(landing);
    game.shake = clamp(0.25 + (landing ? landing.damage : 0) / 60, 0, 1.2);
    const p = game.plane;
    burst([p.pos[0], Math.max(2, p.pos[1] - 2), p.pos[2]],
          terrainHeight(p.pos[0], p.pos[2]) < 2 ? [0.85, 0.93, 0.95] : [0.78, 0.7, 0.52], 30);
  },
};

// Cameras: chase trails behind and above; cockpit sits at the pilot's eyes;
// tower watches from the home airfield like the old hands do.
function updateCamera(dt) {
  const p = game.plane, cam = game.camera;
  if (game.screen === 'title' || !p) {
    const t = game.time * 0.045;
    cam.pos = [Math.sin(t) * 1150, 430 + Math.sin(game.time * 0.11) * 60, Math.cos(t) * 1150];
    cam.yaw = Math.atan2(-cam.pos[0], cam.pos[2]);
    cam.pitch = rad(-13); cam.roll = 0; cam.fov = 58;
    return;
  }
  if (game.cameraMode === 'cockpit') {
    const b = basis(p.yaw, p.pitch, p.roll);
    cam.pos = [p.pos[0] + b.fwd[0] * 1.7 + b.up[0] * 1.85,
               p.pos[1] + b.fwd[1] * 1.7 + b.up[1] * 1.85,
               p.pos[2] + b.fwd[2] * 1.7 + b.up[2] * 1.85];
    cam.yaw = p.yaw; cam.pitch = p.pitch; cam.roll = p.roll; cam.fov = 66;
  } else if (game.cameraMode === 'tower') {
    cam.pos = [78, terrainHeight(78, 210) + 46, 210];
    const dx = p.pos[0] - cam.pos[0], dz = p.pos[2] - cam.pos[2];
    cam.yaw = Math.atan2(dx, -dz);
    cam.pitch = Math.atan2(p.pos[1] - cam.pos[1], Math.hypot(dx, dz));
    cam.roll = 0; cam.fov = 50;
  } else {
    const back = 21 + p.speed * 0.075, up = 7.2;
    const b = basis(p.yaw, p.pitch * 0.55, p.roll * 0.45);
    const want = [p.pos[0] - b.fwd[0] * back + b.up[0] * up,
                  p.pos[1] - b.fwd[1] * back + b.up[1] * up,
                  p.pos[2] - b.fwd[2] * back + b.up[2] * up];
    const k = 1 - Math.exp(-dt * 4.2);
    cam.pos = cam.pos.map((v, i) => lerp(v, want[i], k));
    const floor = terrainHeight(cam.pos[0], cam.pos[2]) + 4;
    if (cam.pos[1] < floor) cam.pos[1] = floor;
    cam.yaw = lerpAngle(cam.yaw, p.yaw, 1 - Math.exp(-dt * 3.4));
    cam.pitch = lerp(cam.pitch, p.pitch * 0.72 - rad(7), 1 - Math.exp(-dt * 3.4));
    cam.roll = lerp(cam.roll, p.roll * 0.38, 1 - Math.exp(-dt * 3));
    cam.fov = 62 + clamp(p.speed - 55, 0, 40) * 0.16;
  }
  if (game.shake > 0.01) {
    cam.pos = cam.pos.map((v) => v + (Math.random() - 0.5) * game.shake * 1.6);
    game.shake *= Math.exp(-dt * 5);
  }
  if (p.buffet > 0) {
    cam.pos = cam.pos.map((v) => v + (Math.random() - 0.5) * p.buffet * 0.55);
  }
}
function lerpAngle(a, b, t) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

function resizeHud() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  hudCanvas.width = Math.round(window.innerWidth * dpr);
  hudCanvas.height = Math.round(window.innerHeight * dpr);
  hudCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resizeHud);
resizeHud();

// Screenshot poses: freeze a real moment, render it, done.
if (shotName) {
  const pose = shotPose(shotName);
  game.plane = pose.plane; game.mission = pose.mission;
  game.cameraMode = pose.cameraMode; game.screen = 'flying'; game.time = 32.5;
  document.getElementById('title').classList.add('hidden');
  // Settle the chase camera instantly onto its mark.
  game.camera.pos = [...pose.plane.pos];
  game.camera.yaw = pose.plane.yaw;
  for (let i = 0; i < 90; i++) updateCamera(1 / 30);
  renderer.draw(scene());
  drawHUD(hudCtx, window.innerWidth, window.innerHeight, hudState(pose.title));
} else {
  // Title backdrop: the Kestrel parked on the home strip under the menu.
  game.plane = newPlane({ pos: [0, 28.35, 300], heading: 12, speed: 0, throttle: 0, onGround: true });
  game.mission = newMission('free');
  requestAnimationFrame(frame);
}

function scene() {
  const m = game.mission;
  return {
    camera: game.camera, plane: game.plane, time: game.time,
    ringStates: m && (m.id === 'rings' || m.id === 'free') ? m.ringStates : null,
    crates: m ? m.crates : [],
    target: m && game.plane && game.screen !== 'title' ? targetFor(m, game.plane) : null,
    particles: game.particles,
    hidePlane: false,
  };
}
function hudState(titleOverride) {
  return {
    plane: game.plane, mission: game.mission, cameraMode: game.cameraMode,
    time: game.time, title: titleOverride || MISSIONS[game.missionId].title,
  };
}

let last = performance.now(), accumulator = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  game.time += dt;
  if (game.screen === 'flying' && game.plane) {
    accumulator += dt;
    const step = 1 / 120;
    let ev = {};
    while (accumulator >= step) {
      accumulator -= step;
      ev = stepFlight(game.plane, input.read(), step, game.time);
      stepMission(game.mission, game.plane, ev, step, hooks);
      if (ev.stallStart) audio.stallHorn();
      if (game.mission.done) break;
    }
    if (game.plane.stall) {
      game.stallHornT -= dt;
      if (game.stallHornT <= 0) { audio.stallHorn(); game.stallHornT = 0.9; }
    }
    spawnParticles(dt);
    audio.update(game.plane, true);
    if (game.mission.done && game.screen === 'flying') {
      game.screen = 'debrief';
      setTimeout(showDebrief, 900);
    }
  } else {
    audio.update(game.plane || { throttle: 0, speed: 0 }, false);
    if (game.plane && game.screen === 'title') game.plane.propAngle += dt * 0.6;
  }
  updateCamera(dt);
  renderer.draw(scene());
  if (game.screen !== 'title' && game.plane) {
    drawHUD(hudCtx, window.innerWidth, window.innerHeight, hudState());
  } else {
    hudCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  }
}
