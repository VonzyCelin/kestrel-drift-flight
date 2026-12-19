// hud.js — everything the pilot reads: compass tape, speed/altitude tapes, a lit
// instrument cluster (chase view) and a full panel with yoke (cockpit view),
// objective banner, warnings, and the little chart of the archipelago.
import { ISLANDS, RUNWAYS, RINGS, BUOY, WORLD, clamp, deg, wrapDeg, angleDiff, terrainHeight } from './world.js';
import { headingDeg, knots, altitudeFt } from './flight.js';
import { objective, targetFor, fmtTime } from './missions.js';

const INK = '#ffe9c4', AMBER = '#ffc46e', EMBER = '#ff7a2e', TEAL = '#7fe3d4', RED = '#ff5a4a';
const FONT = '"Trebuchet MS", Verdana, sans-serif';

function panel(ctx, x, y, w, h, r = 12) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = 'rgba(12,22,36,0.62)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,196,110,0.45)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
}
function text(ctx, s, x, y, size, color = INK, align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.75)'; ctx.shadowBlur = 4;
  ctx.fillStyle = color; ctx.fillText(s, x, y);
  ctx.shadowBlur = 0;
}

// One round steam gauge with a lit face, ticks and a needle.
function gauge(ctx, cx, cy, r, value, min, max, label, unit, dangerFrom = null) {
  const a0 = Math.PI * 0.78, a1 = Math.PI * 2.22;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#17263a'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = '#c8a15e'; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, r - 4, 0, Math.PI * 2);
  const grad = ctx.createRadialGradient(cx, cy - r * 0.3, 2, cx, cy, r);
  grad.addColorStop(0, '#fff6dd'); grad.addColorStop(1, '#e8d5a8');
  ctx.fillStyle = grad; ctx.fill();
  for (let i = 0; i <= 10; i++) {
    const a = a0 + (i / 10) * (a1 - a0);
    const danger = dangerFrom !== null && min + (i / 10) * (max - min) >= dangerFrom;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 9), cy + Math.sin(a) * (r - 9));
    ctx.lineTo(cx + Math.cos(a) * (r - (i % 5 === 0 ? 17 : 13)), cy + Math.sin(a) * (r - (i % 5 === 0 ? 17 : 13)));
    ctx.strokeStyle = danger ? '#c33' : '#33455e'; ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.3; ctx.stroke();
  }
  const t = clamp((value - min) / (max - min), 0, 1);
  const a = a0 + t * (a1 - a0);
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(a) * r * 0.18, cy - Math.sin(a) * r * 0.18);
  ctx.lineTo(cx + Math.cos(a) * (r - 12), cy + Math.sin(a) * (r - 12));
  ctx.strokeStyle = '#b33a1e'; ctx.lineWidth = 3.4; ctx.lineCap = 'round'; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 4.5, 0, Math.PI * 2); ctx.fillStyle = '#22344c'; ctx.fill();
  text(ctx, label, cx, cy + r * 0.52, Math.max(9, r * 0.24), '#33455e', 'center', 800);
  text(ctx, unit, cx, cy - r * 0.42, Math.max(8, r * 0.2), '#7a6a4a', 'center', 700);
}

function compassTape(ctx, w, plane, targetBearing) {
  const cx = w / 2, y = 34, half = Math.min(300, w * 0.3);
  panel(ctx, cx - half - 12, 10, half * 2 + 24, 48, 12);
  const hdg = headingDeg(plane);
  const pxPerDeg = half / 55;
  ctx.save();
  ctx.beginPath(); ctx.rect(cx - half, 12, half * 2, 44); ctx.clip();
  for (let d = -70; d <= 70; d += 5) {
    const degMark = wrapDeg(Math.round((hdg + d) / 5) * 5);
    const x = cx + angleDiff(degMark, hdg) * pxPerDeg;
    if (Math.abs(x - cx) > half) continue;
    const major = degMark % 30 === 0;
    ctx.beginPath(); ctx.moveTo(x, y + 12); ctx.lineTo(x, y + (major ? 0 : 6));
    ctx.strokeStyle = major ? INK : 'rgba(255,233,196,0.5)'; ctx.lineWidth = major ? 2 : 1; ctx.stroke();
    if (major) {
      const label = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[degMark] || String(degMark / 10).padStart(2, '0');
      text(ctx, label, x, y - 12, 15, degMark === 0 ? EMBER : INK, 'center', 800);
    }
  }
  if (targetBearing !== null) {
    const rel = clamp(angleDiff(targetBearing, hdg), -58, 58);
    const x = cx + rel * pxPerDeg;
    ctx.beginPath();
    ctx.moveTo(x, y + 20); ctx.lineTo(x - 7, y + 9); ctx.lineTo(x + 7, y + 9); ctx.closePath();
    ctx.fillStyle = EMBER; ctx.fill();
  }
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(cx, 14); ctx.lineTo(cx - 8, 26); ctx.lineTo(cx + 8, 26); ctx.closePath();
  ctx.fillStyle = AMBER; ctx.fill();
}

function tape(ctx, x, y, h, value, step, fmt, label, color) {
  panel(ctx, x, y, 86, h, 12);
  const cy = y + h / 2;
  ctx.save(); ctx.beginPath(); ctx.rect(x + 3, y + 24, 80, h - 27); ctx.clip();
  const base = Math.round(value / step) * step;
  for (let i = -5; i <= 5; i++) {
    const v = base + i * step;
    const yy = cy - (v - value) * (h / (step * 7));
    if (yy < y + 8 || yy > y + h - 8) continue;
    ctx.beginPath(); ctx.moveTo(x + 58, yy); ctx.lineTo(x + 74, yy);
    ctx.strokeStyle = 'rgba(255,233,196,0.55)'; ctx.lineWidth = 1.4; ctx.stroke();
    text(ctx, fmt(v), x + 54, yy, 13, 'rgba(255,233,196,0.85)', 'right', 700);
  }
  ctx.restore();
  ctx.beginPath(); ctx.roundRect(x + 6, cy - 17, 74, 34, 8);
  ctx.fillStyle = 'rgba(255,122,46,0.92)'; ctx.fill();
  text(ctx, fmt(Math.round(value)), x + 43, cy, 21, '#fff8ea', 'center', 800);
  text(ctx, label, x + 43, y + 16, 10.5, color, 'center', 800);
}

function minimap(ctx, x, y, size, plane, mission) {
  panel(ctx, x, y, size, size, 14);
  const S = WORLD.size * 0.78;
  const px = (wx) => x + size / 2 + (wx / S) * size;
  const pz = (wz) => y + size / 2 + (wz / S) * size;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 3, y + 3, size - 6, size - 6, 12); ctx.clip();
  ctx.fillStyle = 'rgba(10,52,72,0.85)'; ctx.fillRect(x, y, size, size);
  for (const isl of ISLANDS) {
    ctx.beginPath();
    ctx.arc(px(isl.x), pz(isl.z), (isl.r / S) * size, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(74,140,80,0.9)'; ctx.fill();
    ctx.strokeStyle = 'rgba(232,213,168,0.8)'; ctx.lineWidth = 1.6; ctx.stroke();
  }
  for (const rw of RUNWAYS) {
    ctx.save(); ctx.translate(px(rw.x), pz(rw.z)); ctx.rotate(rw.heading * Math.PI / 180);
    ctx.fillStyle = '#e8d5a8';
    ctx.fillRect(-1.6, -(rw.length / S) * size / 2, 3.2, (rw.length / S) * size);
    ctx.restore();
  }
  if (mission.id === 'rings' || mission.id === 'free') {
    RINGS.forEach((r, i) => {
      ctx.beginPath(); ctx.arc(px(r.x), pz(r.z), i === mission.ringIndex ? 6 : 4, 0, Math.PI * 2);
      ctx.fillStyle = mission.ringStates[i] === 'done' ? '#57d977'
        : i === mission.ringIndex ? EMBER : 'rgba(255,233,196,0.65)';
      ctx.fill();
    });
  }
  if (mission.id === 'cargo') {
    ctx.beginPath(); ctx.arc(px(BUOY.x), pz(BUOY.z), 6, 0, Math.PI * 2);
    ctx.fillStyle = EMBER; ctx.fill();
    text(ctx, 'BUOY', px(BUOY.x), pz(BUOY.z) - 13, 9, AMBER, 'center', 800);
  }
  const target = targetFor(mission, plane);
  if (target) {
    ctx.beginPath(); ctx.arc(px(target.x), pz(target.z), 9 + Math.sin(performance.now() / 220) * 2, 0, Math.PI * 2);
    ctx.strokeStyle = AMBER; ctx.lineWidth = 2; ctx.stroke();
  }
  // The Kestrel herself, as a little arrow.
  ctx.save(); ctx.translate(px(plane.pos[0]), pz(plane.pos[2])); ctx.rotate(plane.yaw);
  ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3.5); ctx.lineTo(-6, 7); ctx.closePath();
  ctx.fillStyle = '#fff4dc'; ctx.fill(); ctx.strokeStyle = EMBER; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.restore();
  ctx.restore();
  text(ctx, 'N', x + size - 14, y + 14, 12, AMBER, 'center', 800);
}

function bars(ctx, x, y, plane) {
  panel(ctx, x, y, 196, 118, 12);
  const row = (i, label, frac, color, val) => {
    const yy = y + 22 + i * 25;
    text(ctx, label, x + 12, yy, 11, 'rgba(255,233,196,0.8)', 'left', 800);
    ctx.beginPath(); ctx.roundRect(x + 62, yy - 6, 82, 12, 6);
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fill();
    ctx.beginPath(); ctx.roundRect(x + 62, yy - 6, 82 * clamp(frac, 0, 1), 12, 6);
    ctx.fillStyle = color; ctx.fill();
    text(ctx, val, x + 186, yy, 12, INK, 'right', 800);
  };
  row(0, 'THR', plane.throttle, AMBER, `${Math.round(plane.throttle * 100)}%`);
  row(1, 'FUEL', plane.fuel / 100, plane.fuel < 18 ? RED : TEAL, `${Math.round(plane.fuel)}%`);
  row(2, 'HULL', plane.hull / 100, plane.hull < 40 ? RED : '#8fe388', `${Math.round(plane.hull)}%`);
  const gear = plane.gearT > 0.9 ? 'GEAR ▼' : plane.gearT < 0.1 ? 'GEAR ▲' : 'GEAR …';
  const flaps = plane.flapTarget > 0.6 ? 'FLAPS FULL' : plane.flapTarget > 0.1 ? 'FLAPS ½' : 'FLAPS UP';
  text(ctx, gear, x + 12, y + 102, 12, plane.gearT > 0.9 ? '#8fe388' : AMBER, 'left', 800);
  text(ctx, flaps, x + 186, y + 102, 12, plane.flapTarget > 0.1 ? AMBER : 'rgba(255,233,196,0.65)', 'right', 800);
}

function cockpitPanel(ctx, w, h, plane, time) {
  const panelH = Math.min(250, h * 0.34), y0 = h - panelH;
  // Canopy frame: pillars and a top bow, so the view reads as sitting inside her.
  ctx.fillStyle = '#1b2a3e';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(w * 0.045, 0); ctx.lineTo(w * 0.085, y0); ctx.lineTo(0, y0); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(w, 0); ctx.lineTo(w * 0.955, 0); ctx.lineTo(w * 0.915, y0); ctx.lineTo(w, y0); ctx.closePath(); ctx.fill();
  ctx.fillRect(0, 0, w, Math.max(14, h * 0.035));
  ctx.strokeStyle = 'rgba(255,196,110,0.5)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(w * 0.085, y0); ctx.lineTo(w * 0.045, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(w * 0.915, y0); ctx.lineTo(w * 0.955, 0); ctx.stroke();
  // Glareshield + panel.
  const grad = ctx.createLinearGradient(0, y0, 0, h);
  grad.addColorStop(0, '#2c405a'); grad.addColorStop(0.12, '#1d2f47'); grad.addColorStop(1, '#131f30');
  ctx.fillStyle = grad; ctx.fillRect(0, y0, w, panelH);
  ctx.fillStyle = '#0e1826'; ctx.fillRect(0, y0, w, 16);
  ctx.strokeStyle = 'rgba(255,196,110,0.55)'; ctx.beginPath(); ctx.moveTo(0, y0 + 16); ctx.lineTo(w, y0 + 16); ctx.stroke();
  const cy = y0 + panelH * 0.55, r = Math.min(62, panelH * 0.31);
  const cx = w / 2;
  gauge(ctx, cx - r * 4.5, cy, r, knots(plane), 0, 180, 'AIRSPEED', 'KNOTS', 160);
  gauge(ctx, cx - r * 2.25, cy, r, (altitudeFt(plane) % 1000) / 10, 0, 100, 'ALTIMETER', '×10 FT');
  // Artificial horizon, centre stage.
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy); ctx.rotate(-plane.roll);
  const pitchPx = clamp(deg(plane.pitch), -40, 40) * 1.7;
  ctx.fillStyle = '#4a86c4'; ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#8a5a34'; ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#fff4dc'; ctx.fillRect(-r * 1.6, pitchPx - 1.5, r * 3.2, 3);
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.lineWidth = 3; ctx.strokeStyle = '#c8a15e'; ctx.stroke();
  ctx.strokeStyle = AMBER; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy); ctx.lineTo(cx - r * 0.2, cy); ctx.lineTo(cx - r * 0.2, cy + r * 0.14);
  ctx.moveTo(cx + r * 0.62, cy); ctx.lineTo(cx + r * 0.2, cy); ctx.lineTo(cx + r * 0.2, cy + r * 0.14);
  ctx.stroke();
  text(ctx, 'HORIZON', cx, cy + r * 0.72, Math.max(9, r * 0.22), INK, 'center', 800);
  gauge(ctx, cx + r * 2.25, cy, r, headingDeg(plane), 0, 360, 'HEADING', 'DEGREES');
  gauge(ctx, cx + r * 4.5, cy, r, plane.vy * 196.85, -2000, 2000, 'VERT SPEED', 'FT/MIN');
  // Yoke, moving with the stick.
  const yokeX = cx + (plane.aileron || 0) * 26, yokeY = h - panelH * 0.16 - (plane.elevator || 0) * 14;
  ctx.save(); ctx.translate(yokeX, yokeY); ctx.rotate((plane.aileron || 0) * 0.5);
  ctx.strokeStyle = '#0c1420'; ctx.lineWidth = 15; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-72, -6); ctx.quadraticCurveTo(0, 26, 72, -6); ctx.stroke();
  ctx.strokeStyle = '#31465f'; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(-72, -6); ctx.quadraticCurveTo(0, 26, 72, -6); ctx.stroke();
  ctx.fillStyle = '#22344c'; ctx.beginPath(); ctx.roundRect(-17, -4, 34, 30, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(255,196,110,0.7)'; ctx.lineWidth = 1.6; ctx.stroke();
  text(ctx, 'KD', 0, 11, 13, AMBER, 'center', 800);
  ctx.restore();
  // Warning lamps row, lit when they matter.
  const lamps = [
    ['STALL', plane.stall, RED], ['GEAR', plane.gearT > 0.9, '#57d977'],
    ['FLAPS', plane.flapTarget > 0.1, AMBER], ['FUEL', plane.fuel < 18, RED],
    ['HULL', plane.hull < 45, RED],
  ];
  lamps.forEach(([label, on], i) => {
    const x = cx - 190 + i * 95, y = y0 + 34;
    ctx.beginPath(); ctx.roundRect(x - 40, y - 13, 80, 26, 7);
    ctx.fillStyle = on ? (label === 'GEAR' ? 'rgba(60,160,80,0.9)' : 'rgba(200,60,40,0.92)') : 'rgba(255,255,255,0.07)';
    ctx.fill();
    if (on && (label === 'STALL' || label === 'FUEL') && Math.sin(time * 9) > 0) {
      ctx.fillStyle = 'rgba(255,220,120,0.85)'; ctx.fill();
    }
    text(ctx, label, x, y + 1, 12, on ? '#fff8ea' : 'rgba(255,233,196,0.4)', 'center', 800);
  });
}

export function drawHUD(ctx, w, h, state) {
  const { plane, mission, cameraMode, time, title } = state;
  ctx.clearRect(0, 0, w, h);
  if (cameraMode === 'cockpit') cockpitPanel(ctx, w, h, plane, time);
  const target = targetFor(mission, plane);
  let targetBearing = null, targetDist = null;
  if (target) {
    targetBearing = wrapDeg(deg(Math.atan2(target.x - plane.pos[0], -(target.z - plane.pos[2]))));
    targetDist = Math.hypot(target.x - plane.pos[0], target.z - plane.pos[2]);
  }
  compassTape(ctx, w, plane, targetBearing);

  // Mission card, top-left.
  panel(ctx, 16, 16, 252, 86, 12);
  text(ctx, title.toUpperCase(), 30, 36, 14, AMBER, 'left', 800);
  text(ctx, `TIME ${fmtTime(mission.time)}   SCORE ${mission.score}`, 30, 60, 14, INK, 'left', 700);
  const agl = Math.max(0, plane.pos[1] - Math.max(0, terrainHeight(plane.pos[0], plane.pos[2])));
  text(ctx, `AGL ${Math.round(agl * 3.281)} FT · ${plane.gForce.toFixed(1)} G`, 30, 82, 12.5, 'rgba(255,233,196,0.8)', 'left', 700);

  // Objective banner under the compass.
  const obj = objective(mission, plane);
  ctx.font = `700 15px ${FONT}`;
  const ow = ctx.measureText(obj).width + 44;
  panel(ctx, w / 2 - ow / 2, 72, ow, 36, 18);
  text(ctx, obj, w / 2, 91, 15, INK, 'center', 700);
  if (targetDist !== null && !mission.done)
    text(ctx, `${(targetDist / 1000).toFixed(1)} km`, w / 2, 126, 13, AMBER, 'center', 800);

  if (cameraMode === 'cockpit') {
    // Digital readouts flanking the panel, big enough to read at a glance.
    text(ctx, `${Math.round(knots(plane))} KT`, 34, h - Math.min(250, h * 0.34) - 30, 26, INK, 'left', 800);
    text(ctx, `${Math.round(altitudeFt(plane))} FT`, w - 34, h - Math.min(250, h * 0.34) - 30, 26, INK, 'right', 800);
  } else {
    tape(ctx, 16, h / 2 - 110, 220, knots(plane), 10, (v) => String(v), 'KNOTS', TEAL);
    tape(ctx, w - 102, h / 2 - 110, 220, altitudeFt(plane), 200, (v) => String(v), 'FEET', AMBER);
    bars(ctx, 16, h - 134, plane);
    minimap(ctx, w - 196, h - 196, 180, plane, mission);
    // Lit mini instrument cluster, bottom-centre: the Kestrel's own gauges in chase view.
    const cy = h - 62, r = 44, cx = w / 2;
    panel(ctx, cx - 176, h - 122, 352, 112, 16);
    gauge(ctx, cx - 108, cy, r, knots(plane), 0, 180, 'SPEED', 'KT', 160);
    gauge(ctx, cx, cy, r, (altitudeFt(plane) % 1000) / 10, 0, 100, 'ALT', '×10 FT');
    gauge(ctx, cx + 108, cy, r, headingDeg(plane), 0, 360, 'HDG', 'DEG');
    // Vertical speed readout beside the cluster.
    const vsi = Math.round(plane.vy * 196.85);
    text(ctx, `${vsi >= 0 ? '▲' : '▼'} ${Math.abs(vsi)} fpm`, cx, h - 138, 13,
         plane.vy < -6 ? RED : TEAL, 'center', 800);
  }

  // Centre flight-path marker + pitch ladder (chase and cockpit alike).
  const cx = w / 2, cy = h * (cameraMode === 'cockpit' ? 0.4 : 0.46);
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate(-plane.roll);
  ctx.strokeStyle = 'rgba(255,233,196,0.75)'; ctx.lineWidth = 2;
  for (const p of [-20, -10, 10, 20]) {
    const yy = (deg(plane.pitch) - p) * 3.2;
    if (Math.abs(yy) > 90) continue;
    ctx.beginPath();
    ctx.moveTo(-64, yy); ctx.lineTo(-26, yy); ctx.moveTo(26, yy); ctx.lineTo(64, yy);
    ctx.stroke();
    text(ctx, String(Math.abs(p)), -76, yy, 10, 'rgba(255,233,196,0.7)', 'center', 700);
  }
  ctx.restore();
  ctx.strokeStyle = AMBER; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(cx, cy, 13, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 34, cy); ctx.lineTo(cx - 15, cy);
  ctx.moveTo(cx + 15, cy); ctx.lineTo(cx + 34, cy);
  ctx.moveTo(cx, cy - 26); ctx.lineTo(cx, cy - 15);
  ctx.stroke();

  // Target diamond, clamped to the screen edge when the objective is off-view.
  if (target && targetDist !== null && !mission.done) {
    const rel = angleDiff(targetBearing, headingDeg(plane));
    const dx = clamp(rel * 9, -w * 0.42, w * 0.42);
    const dy = clamp(-(target.y - plane.pos[1]) * 0.35, -h * 0.3, h * 0.3);
    const x = cx + dx, y = cy + dy;
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = EMBER; ctx.lineWidth = 3;
    ctx.strokeRect(-11, -11, 22, 22);
    ctx.restore();
    text(ctx, `${(targetDist / 1000).toFixed(1)} km`, x, y + 30, 12.5, EMBER, 'center', 800);
  }

  // Warnings and toasts.
  let warn = null;
  if (plane.stall) warn = '⚠ STALL — nose down, add power';
  else if (plane.fuel < 12 && !plane.onGround) warn = '⚠ FUEL LOW';
  else if (!plane.gear && plane.pos[1] < 130 && plane.vy < -2 && !plane.onGround) warn = '⚠ GEAR UP — press G';
  else if (plane.hull < 35) warn = '⚠ HULL CRITICAL';
  if (warn && Math.sin(time * 7) > -0.35) {
    ctx.font = `800 21px ${FONT}`;
    const ww = ctx.measureText(warn).width + 48;
    ctx.beginPath(); ctx.roundRect(cx - ww / 2, h * 0.24, ww, 42, 12);
    ctx.fillStyle = 'rgba(160,34,22,0.88)'; ctx.fill();
    ctx.strokeStyle = '#ffb199'; ctx.stroke();
    text(ctx, warn, cx, h * 0.24 + 22, 21, '#fff4e8', 'center', 800);
  }
  if (mission.messageT > 0 && mission.message) {
    ctx.font = `800 19px ${FONT}`;
    const mw = ctx.measureText(mission.message).width + 52;
    panel(ctx, cx - mw / 2, h * 0.68, mw, 44, 22);
    text(ctx, mission.message, cx, h * 0.68 + 23, 19, '#ffe2ae', 'center', 800);
  }
}
