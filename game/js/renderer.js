// renderer.js — a small WebGL1 renderer written for Kestrel Drift. No library, no assets:
// every mesh (islands, ocean, airfields, the Kestrel herself, rings, clouds) is built from
// coloured triangles here, lit by one low sun with distance fog into a sunset sky.
import { WORLD, RUNWAYS, RINGS, RING_RADIUS, BUOY, terrainHeight, terrainColor, scatterProps, clamp, lerp, rad, rng } from './world.js';

const VSH = `
attribute vec3 aPos; attribute vec3 aNor; attribute vec3 aCol; attribute float aGlow;
uniform mat4 uMVP; uniform vec3 uCam;
varying vec3 vCol; varying vec3 vNor; varying float vGlow; varying float vDist;
void main(){
  gl_Position = uMVP * vec4(aPos, 1.0);
  vCol = aCol; vNor = aNor; vGlow = aGlow;
  vDist = length(aPos - uCam);
}`;
const FSH = `
precision mediump float;
varying vec3 vCol; varying vec3 vNor; varying float vGlow; varying float vDist;
uniform vec3 uSun; uniform vec3 uFog; uniform float uAlpha; uniform float uFogScale;
void main(){
  vec3 n = normalize(vNor);
  if (!gl_FrontFacing) n = -n;
  float diff = max(dot(n, uSun), 0.0);
  vec3 amb = mix(vec3(0.46,0.48,0.55), vec3(0.78,0.74,0.68), n.y * 0.5 + 0.5);
  vec3 lit = vCol * (amb + diff * vec3(0.95, 0.74, 0.5));
  lit += vCol * vGlow * 0.85;
  float f = (1.0 - exp(-vDist * 0.000105)) * uFogScale;
  vec3 col = mix(lit, uFog, clamp(f, 0.0, 1.0));
  gl_FragColor = vec4(col, uAlpha);
}`;

// ---- tiny mat4 helpers (column-major, like WebGL wants) ----
function perspective(fovY, aspect, near, far) {
  const f = 1 / Math.tan(fovY / 2), nf = 1 / (near - far);
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
}
function viewMatrix(cam) {
  const b = basis(cam.yaw, cam.pitch, cam.roll);
  const r = b.right, u = b.up, f = b.fwd, p = cam.pos;
  return [
    r[0], u[0], -f[0], 0,
    r[1], u[1], -f[1], 0,
    r[2], u[2], -f[2], 0,
    -dot(r, p), -dot(u, p), dot(f, p), 1,
  ];
}
function multiply(a, b) {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
    for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// Flight basis: yaw 0 = north (-z), pitch up positive, roll right-bank positive.
export function basis(yaw, pitch, roll) {
  const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
  const fwd = [sy * cp, sp, -cy * cp];
  const r0 = [cy, 0, sy];
  const u0 = cross(r0, fwd);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const right = [r0[0] * cr - u0[0] * sr, r0[1] * cr - u0[1] * sr, r0[2] * cr - u0[2] * sr];
  const up = [r0[0] * sr + u0[0] * cr, r0[1] * sr + u0[1] * cr, r0[2] * sr + u0[2] * cr];
  return { fwd, right, up };
}

// ---- mesh builder: triangles with flat normals, vertex colour and a glow channel ----
export class Mesh {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.glow = []; }
  tri(a, b, c, color, glow = 0) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = cross(u, v); const l = Math.hypot(...n) || 1; n = n.map((x) => x / l);
    for (const p of [a, b, c]) { this.pos.push(...p); this.nor.push(...n); this.col.push(...color); this.glow.push(glow); }
  }
  quad(a, b, c, d, color, glow = 0) { this.tri(a, b, c, color, glow); this.tri(a, c, d, color, glow); }
  // Triangle with a colour per vertex, for smooth gradients (the sky).
  triC(a, b, c, ca, cb, cc, glow = 0) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = cross(u, v); const l = Math.hypot(...n) || 1; n = n.map((x) => x / l);
    const pts = [[a, ca], [b, cb], [c, cc]];
    for (const [p, col] of pts) {
      this.pos.push(...p); this.nor.push(...n); this.col.push(...col); this.glow.push(glow);
    }
  }
  quadC(a, b, c, d, ca, cb, cc, cd, glow = 0) {
    this.triC(a, b, c, ca, cb, cc, glow);
    this.triC(a, c, d, ca, cc, cd, glow);
  }
  // Axis-aligned (optionally yawed) box centred at c with size s.
  box(c, s, color, yaw = 0, glow = 0) {
    const [hx, hy, hz] = [s[0] / 2, s[1] / 2, s[2] / 2];
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    const P = (x, y, z) => [c[0] + x * cs + z * sn, c[1] + y, c[2] - x * sn + z * cs];
    const v = [P(-hx,-hy,-hz),P(hx,-hy,-hz),P(hx,hy,-hz),P(-hx,hy,-hz),
               P(-hx,-hy,hz),P(hx,-hy,hz),P(hx,hy,hz),P(-hx,hy,hz)];
    const F = [[0,1,2,3],[5,4,7,6],[4,0,3,7],[1,5,6,2],[3,2,6,7],[4,5,1,0]];
    for (const f of F) this.quad(v[f[0]], v[f[1]], v[f[2]], v[f[3]], color, glow);
  }
  cone(c, r, h, color, seg = 7, glow = 0) {
    const top = [c[0], c[1] + h, c[2]];
    for (let i = 0; i < seg; i++) {
      const a1 = (i / seg) * Math.PI * 2, a2 = ((i + 1) / seg) * Math.PI * 2;
      this.tri([c[0] + Math.cos(a1) * r, c[1], c[2] + Math.sin(a1) * r],
               [c[0] + Math.cos(a2) * r, c[1], c[2] + Math.sin(a2) * r], top, color, glow);
    }
  }
  cylinder(c, r, h, color, seg = 9, glow = 0) {
    for (let i = 0; i < seg; i++) {
      const a1 = (i / seg) * Math.PI * 2, a2 = ((i + 1) / seg) * Math.PI * 2;
      const p = (a, y) => [c[0] + Math.cos(a) * r, y, c[2] + Math.sin(a) * r];
      this.quad(p(a1, c[1]), p(a2, c[1]), p(a2, c[1] + h), p(a1, c[1] + h), color, glow);
      this.tri([c[0], c[1] + h, c[2]], p(a1, c[1] + h), p(a2, c[1] + h), color, glow);
    }
  }
  sphere(c, r, color, seg = 9, squash = 0.62, glow = 0) {
    const rings = 5;
    for (let j = 0; j < rings; j++) {
      const t1 = (j / rings) * Math.PI, t2 = ((j + 1) / rings) * Math.PI;
      for (let i = 0; i < seg; i++) {
        const a1 = (i / seg) * Math.PI * 2, a2 = ((i + 1) / seg) * Math.PI * 2;
        const P = (t, a) => [c[0] + Math.sin(t) * Math.cos(a) * r,
                             c[1] + Math.cos(t) * r * squash,
                             c[2] + Math.sin(t) * Math.sin(a) * r];
        this.quad(P(t1, a1), P(t1, a2), P(t2, a2), P(t2, a1), color, glow);
      }
    }
  }
}

// Colours, in one place so the coast keeps one style: teal sea, green isles, ember accents.
const C = {
  sea: [0.1, 0.48, 0.58], seaDeep: [0.05, 0.32, 0.52], foam: [0.75, 0.85, 0.84],
  asphalt: [0.16, 0.17, 0.19], paint: [0.92, 0.9, 0.82], ember: [1.0, 0.48, 0.14],
  trunk: [0.32, 0.2, 0.12], pine: [0.1, 0.32, 0.18], pine2: [0.16, 0.42, 0.2],
  roof: [0.62, 0.26, 0.16], wall: [0.88, 0.8, 0.66], wall2: [0.7, 0.76, 0.8],
  rock: [0.42, 0.4, 0.38], cloud: [0.98, 0.94, 0.9], cloudShade: [0.82, 0.8, 0.86],
};

function buildTerrain(m) {
  const N = 168, S = WORLD.size, step = S / N;
  const H = [];
  for (let j = 0; j <= N; j++) { H[j] = []; for (let i = 0; i <= N; i++)
    H[j][i] = terrainHeight(-S / 2 + i * step, -S / 2 + j * step); }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = -S / 2 + i * step, z = -S / 2 + j * step;
    const h00 = H[j][i], h10 = H[j][i + 1], h11 = H[j + 1][i + 1], h01 = H[j + 1][i];
    if (Math.max(h00, h10, h11, h01) < -4) continue; // under the sea: ocean covers it
    const slope = Math.max(Math.abs(h10 - h00), Math.abs(h01 - h00)) / step;
    const col = terrainColor(x + step / 2, z + step / 2, (h00 + h11) / 2, slope);
    m.quad([x, h00, z], [x + step, h10, z], [x + step, h11, z + step], [x, h01, z + step], col);
  }
}
function buildOcean(m) {
  const N = 120, S = WORLD.size * 1.9, step = S / N;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = -S / 2 + i * step, z = -S / 2 + j * step;
    const cx = x + step / 2, cz = z + step / 2;
    const d = Math.hypot(cx, cz) / (S / 2);
    const near = terrainHeight(cx, cz);
    let col = [lerp(C.sea[0], C.seaDeep[0], d), lerp(C.sea[1], C.seaDeep[1], d), lerp(C.sea[2], C.seaDeep[2], d)];
    if (near > -7 && near < 2) col = C.foam;                       // surf line
    else if ((i + j) % 2 === 0) col = col.map((v) => v * 1.035);   // faint swell chequer
    const y = 0;
    m.quad([x, y, z], [x + step, y, z], [x + step, y, z + step], [x, y, z + step], col);
  }
}
function buildRunway(m, rw) {
  const h = rad(rw.heading), fx = Math.sin(h), fz = -Math.cos(h), rx = Math.cos(h), rz = Math.sin(h);
  const P = (along, across, y = 0.35) => [rw.x + fx * along + rx * across, rw.elev + y, rw.z + fz * along + rz * across];
  const L = rw.length / 2, W = rw.width / 2;
  m.quad(P(-L, -W), P(L, -W), P(L, W), P(-L, W), C.asphalt);
  m.quad(P(-L - 26, -W - 7, 0.1), P(L + 26, -W - 7, 0.1), P(L + 26, W + 7, 0.1), P(-L - 26, W + 7, 0.1),
         [0.55, 0.52, 0.44]); // gravel shoulder (drawn first would be better; offset y keeps order honest)
  // Threshold piano keys, centreline dashes, edge lines.
  for (const end of [-1, 1]) for (let i = -3; i <= 3; i++)
    m.quad(P(end * (L - 22), i * W * 0.24 - 1.6, 0.55), P(end * (L - 4), i * W * 0.24 - 1.6, 0.55),
           P(end * (L - 4), i * W * 0.24 + 1.6, 0.55), P(end * (L - 22), i * W * 0.24 + 1.6, 0.55), C.paint);
  for (let a = -L + 40; a < L - 30; a += 46)
    m.quad(P(a, -1.1, 0.55), P(a + 24, -1.1, 0.55), P(a + 24, 1.1, 0.55), P(a, 1.1, 0.55), C.paint);
  for (const side of [-1, 1]) {
    m.quad(P(-L, side * (W - 1.4), 0.55), P(L, side * (W - 1.4), 0.55),
           P(L, side * W, 0.55), P(-L, side * W, 0.55), C.paint);
    for (let a = -L; a <= L; a += 56) // edge lights, lit amber
      m.box(P(a, side * (W + 2.4), 0.9), [0.7, 1.1, 0.7], [1, 0.72, 0.3], 0, 1.4);
  }
  // Runway numbers as bold bars near each threshold (reads as painted numerals from the air).
  for (const end of [-1, 1]) {
    m.quad(P(end * (L - 52), -4.5, 0.55), P(end * (L - 34), -4.5, 0.55),
           P(end * (L - 34), -1.5, 0.55), P(end * (L - 52), -1.5, 0.55), C.paint);
    m.quad(P(end * (L - 52), 1.5, 0.55), P(end * (L - 34), 1.5, 0.55),
           P(end * (L - 34), 4.5, 0.55), P(end * (L - 52), 4.5, 0.55), C.paint);
  }
}
function buildProps(m) {
  const { trees, houses, rocks } = scatterProps();
  for (const t of trees) {
    const s = t.s, col = t.hue < 0.5 ? C.pine : C.pine2;
    m.cylinder([t.x, t.h - 1, t.z], 0.5 * s, 4 * s, C.trunk, 5);
    m.cone([t.x, t.h + 2.6 * s, t.z], 4.6 * s, 11 * s, col, 7);
    m.cone([t.x, t.h + 8.5 * s, t.z], 3.1 * s, 8.5 * s, col, 7);
  }
  for (const hs of houses) {
    const w = 9 + hs.hue * 7, d = 8 + hs.hue * 5, hh = 5 + hs.hue * 3;
    m.box([hs.x, hs.h + hh / 2 - 0.5, hs.z], [w, hh, d], hs.hue < 0.5 ? C.wall : C.wall2, hs.rot);
    m.cone([hs.x, hs.h + hh - 0.5, hs.z], Math.max(w, d) * 0.72, 4.2, C.roof, 4);
    m.box([hs.x, hs.h + hh * 0.55, hs.z], [w * 0.3, 1.6, d + 0.4], [1, 0.8, 0.45], hs.rot, 0.9); // lit windows band
  }
  for (const r of rocks) m.cone([r.x, r.h - 1, r.z], 4 * r.s, 7 * r.s, C.rock, 6);
  // Gull Rock lighthouse: white tower, ember bands, a lamp that glows.
  const lx = 1500, lz = -1250, lh = terrainHeight(lx, lz);
  for (let i = 0; i < 5; i++)
    m.cylinder([lx, lh + i * 9, lz], 7 - i * 0.7, 9, i % 2 ? C.ember : C.paint, 10);
  m.cylinder([lx, lh + 45, lz], 4.6, 6, [1, 0.85, 0.4], 10, 2.2);
  m.cone([lx, lh + 51, lz], 6, 7, [0.2, 0.22, 0.28], 10);
  // Home hangars + tower beside the strip.
  for (let i = 0; i < 3; i++) {
    const x = -95, z = 90 + i * 95, y = terrainHeight(x, z);
    m.box([x, y + 8, z], [46, 16, 40], [0.45, 0.52, 0.58]);
    m.cone([x, y + 16, z], 30, 10, [0.3, 0.36, 0.42], 4);
    m.box([x + 23.4, y + 6.5, z], [0.8, 13, 30], [0.16, 0.2, 0.26]);
  }
  const tx = 78, tz = 210, ty = terrainHeight(tx, tz);
  m.box([tx, ty + 17, tz], [12, 34, 12], C.wall);
  m.box([tx, ty + 37, tz], [17, 7, 17], [0.35, 0.55, 0.62], 0, 0.35);
  m.cone([tx, ty + 40.5, tz], 13, 6, C.roof, 4);
  // Harbour boats near the buoy + the buoy itself.
  const rand = rng(777);
  for (let i = 0; i < 7; i++) {
    const x = BUOY.x + (rand() - 0.5) * 420, z = BUOY.z + (rand() - 0.5) * 300, a = rand() * Math.PI;
    m.box([x, 2.2, z], [7, 3.4, 22], i % 2 ? C.wall : C.ember, a);
    m.cylinder([x, 3.5, z], 0.4, 17, C.trunk, 5);
    m.tri([x, 19, z], [x + Math.cos(a) * 8, 5, z - Math.sin(a) * 8], [x, 5, z], C.paint);
  }
  m.cylinder([BUOY.x, -1, BUOY.z], 5, 7, C.ember, 9, 0.5);
  m.sphere([BUOY.x, 8, BUOY.z], 2.4, [1, 0.8, 0.3], 8, 1, 2.0);
}

// The Kestrel: a chunky little high-wing prop plane, built in local space
// (x right, y up, z toward the tail, nose at -z), posed by the flight basis.
function buildAircraft(m, plane, time) {
  const b = basis(plane.yaw, plane.pitch, plane.roll);
  const P = (x, y, z) => [
    plane.pos[0] + b.right[0] * x + b.up[0] * y - b.fwd[0] * z,
    plane.pos[1] + b.right[1] * x + b.up[1] * y - b.fwd[1] * z,
    plane.pos[2] + b.right[2] * x + b.up[2] * y - b.fwd[2] * z,
  ];
  const quad = (a, c, d, e, col, glow = 0) => m.quad(P(...a), P(...c), P(...d), P(...e), col, glow);
  const cream = [0.93, 0.86, 0.7], ember = [0.9, 0.38, 0.12], teal = [0.1, 0.42, 0.48];
  const dark = [0.14, 0.16, 0.2], glass = [0.45, 0.75, 0.85];
  // Fuselage: three tapered sections, nose to tail.
  const section = (z, w, y0, y1) => [[-w, y0, z], [w, y0, z], [w, y1, z], [-w, y1, z]];
  const secs = [section(-4.6, 0.62, -0.55, 0.55), section(-2.2, 0.95, -0.85, 0.95),
                section(1.2, 0.9, -0.8, 0.9), section(4.4, 0.34, -0.2, 0.55)];
  for (let i = 0; i < secs.length - 1; i++)
    for (let f = 0; f < 4; f++) {
      const g = (f + 1) % 4;
      quad(secs[i][f], secs[i][g], secs[i + 1][g], secs[i + 1][f], i === 0 ? ember : cream);
    }
  quad(secs[0][3], secs[0][2], secs[0][1], secs[0][0], ember); // nose cap
  // Ember cheatline along the flanks.
  for (const s of [-1, 1])
    quad([s * 0.97, -0.05, -2.2], [s * 0.92, -0.05, 1.2], [s * 0.92, 0.32, 1.2], [s * 0.97, 0.32, -2.2], ember);
  // Canopy glasshouse.
  quad([-0.72, 0.9, -1.7], [0.72, 0.9, -1.7], [0.55, 1.62, -0.5], [-0.55, 1.62, -0.5], glass, 0.25);
  quad([-0.55, 1.62, -0.5], [0.55, 1.62, -0.5], [0.6, 0.92, 0.9], [-0.6, 0.92, 0.9], glass, 0.25);
  for (const s of [-1, 1])
    quad([s * 0.72, 0.9, -1.7], [s * 0.55, 1.62, -0.5], [s * 0.6, 0.92, 0.9], [s * 0.85, 0.88, 0.9], glass, 0.25);
  // High wing with ember tips + ailerons that answer the stick.
  const ail = clamp(plane.aileron || 0, -1, 1) * 0.34;
  for (const s of [-1, 1]) {
    quad([s * 0.4, 1.28, -1.55], [s * 6.4, 1.62, -1.25], [s * 6.4, 1.62, 0.35], [s * 0.4, 1.28, 0.55], cream);
    quad([s * 5.5, 1.6, -1.28], [s * 6.4, 1.62, -1.25], [s * 6.4, 1.62, 0.35], [s * 5.5, 1.58, 0.38], ember);
    const dy = ail * s;
    quad([s * 3.4, 1.45, 0.42], [s * 6.3, 1.62, 0.35], [s * 6.3, 1.62 + dy, 1.05], [s * 3.4, 1.45 + dy, 1.1], teal);
    // Wing struts down to the fuselage.
    quad([s * 0.8, -0.55, -0.9], [s * 0.95, -0.55, -0.55], [s * 3.1, 1.42, -0.75], [s * 3.1, 1.42, -1.05], dark);
  }
  // Flaps (inboard trailing edge) droop with F.
  const flapDy = -(plane.flaps || 0) * 0.5;
  for (const s of [-1, 1])
    quad([s * 0.5, 1.3, 0.52], [s * 3.3, 1.45, 0.42], [s * 3.3, 1.45 + flapDy, 1.12], [s * 0.5, 1.3 + flapDy, 1.2], teal);
  // Tail: fin, rudder, stabiliser, elevator.
  quad([-0.09, 0.5, 3.1], [0.09, 0.5, 3.1], [0.09, 2.15, 4.35], [-0.09, 2.15, 4.35], ember);
  quad([-0.09, 2.15, 4.35], [0.09, 2.15, 4.35], [0.09, 0.55, 4.75], [-0.09, 0.55, 4.75], teal);
  const elev = clamp(plane.elevator || 0, -1, 1) * 0.3;
  for (const s of [-1, 1]) {
    quad([s * 0.15, 0.62, 3.55], [s * 2.5, 0.78, 3.8], [s * 2.5, 0.78, 4.5], [s * 0.15, 0.62, 4.45], cream);
    quad([s * 0.15, 0.62, 4.45], [s * 2.5, 0.78, 4.5], [s * 2.5, 0.78 + elev, 5.05], [s * 0.15, 0.62 + elev, 5.0], teal);
  }
  // Propeller: spinner + two blades, spinning with the throttle; a faint disc at speed.
  const pa = plane.propAngle || 0;
  const blade = (a) => {
    const dx = Math.cos(a), dy = Math.sin(a);
    quad([dx * 0.25 - dy * 0.16, dy * 0.25 + dx * 0.16, -4.95],
         [dx * 0.25 + dy * 0.16, dy * 0.25 - dx * 0.16, -4.95],
         [dx * 2.05 + dy * 0.11, dy * 2.05 - dx * 0.11, -4.95],
         [dx * 2.05 - dy * 0.11, dy * 2.05 + dx * 0.11, -4.95], dark);
    quad([dx * 1.72 - dy * 0.12, dy * 1.72 + dx * 0.12, -4.97],
         [dx * 1.72 + dy * 0.12, dy * 1.72 - dx * 0.12, -4.97],
         [dx * 2.05 + dy * 0.11, dy * 2.05 - dx * 0.11, -4.97],
         [dx * 2.05 - dy * 0.11, dy * 2.05 + dx * 0.11, -4.97], [1, 0.8, 0.3], 0.4);
  };
  blade(pa); blade(pa + Math.PI);
  m.sphere(P(0, 0, -4.85), 0.34, ember, 8, 1, 0.15);
  // Fixed gear with wheel spats; tucks away when G raises it.
  const gearT = plane.gearT ?? 1;
  if (gearT > 0.05) for (const s of [-1, 1]) {
    const drop = gearT;
    quad([s * 0.7, -0.7, -0.7], [s * 0.85, -0.7, -0.35], [s * 1.35, -0.7 - 1.25 * drop, -0.35], [s * 1.2, -0.7 - 1.25 * drop, -0.7], dark);
    m.sphere(P(s * 1.32, -2.05 * drop - 0.35, -0.52), 0.52, dark, 8, 1);
    m.sphere(P(s * 1.32, -2.05 * drop - 0.35, -0.52), 0.3, cream, 8, 1);
  }
  if (gearT > 0.05) m.sphere(P(0, -1.15 * gearT - 0.2, 4.35), 0.3, dark, 7, 1);
  // Navigation lights: port red, starboard green, tail white — all lit.
  m.sphere(P(-6.45, 1.62, -0.45), 0.2, [1, 0.15, 0.1], 6, 1, 2.4);
  m.sphere(P(6.45, 1.62, -0.45), 0.2, [0.15, 1, 0.35], 6, 1, 2.4);
  m.sphere(P(0, 0.7, 4.8), 0.16, [1, 1, 0.95], 6, 1, 2.0);
  // Landing lamp beam glow on the nose when low.
  if (plane.pos[1] < 260) m.sphere(P(0, -0.25, -4.7), 0.22, [1, 0.92, 0.7], 6, 1, 2.6);
  void time;
}

function buildRing(m, ring, state, time) {
  const h = rad(ring.heading);
  const fwd = [Math.sin(h), 0, -Math.cos(h)], right = [Math.cos(h), 0, Math.sin(h)];
  const seg = 36, tube = 1.5;
  const pulse = state === 'active' ? 0.75 + Math.sin(time * 4.2) * 0.45 : 0;
  const col = state === 'active' ? [1, 0.52, 0.14] : state === 'done' ? [0.3, 0.85, 0.45] : [0.85, 0.8, 0.7];
  const glow = state === 'active' ? 0.72 + pulse * 0.4 : state === 'done' ? 0.35 : 0.1;
  for (let i = 0; i < seg; i++) {
    const a1 = (i / seg) * Math.PI * 2, a2 = ((i + 1) / seg) * Math.PI * 2;
    const P = (a, rr, f) => [
      ring.x + right[0] * Math.cos(a) * rr + fwd[0] * f,
      ring.y + Math.sin(a) * rr,
      ring.z + right[2] * Math.cos(a) * rr + fwd[2] * f,
    ];
    m.quad(P(a1, RING_RADIUS - tube, 0), P(a2, RING_RADIUS - tube, 0),
           P(a2, RING_RADIUS + tube, 0), P(a1, RING_RADIUS + tube, 0), col, glow);
    m.quad(P(a1, RING_RADIUS + tube, -tube), P(a2, RING_RADIUS + tube, -tube),
           P(a2, RING_RADIUS + tube, tube), P(a1, RING_RADIUS + tube, tube), col, glow);
  }
  // Four chevron lights at the cardinal points of the active ring.
  if (state === 'active') for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + time * 0.7;
    m.sphere([ring.x + right[0] * Math.cos(a) * RING_RADIUS,
              ring.y + Math.sin(a) * RING_RADIUS,
              ring.z + right[2] * Math.cos(a) * RING_RADIUS],
             2.1, [1, 0.85, 0.4], 7, 1, 2.4);
  }
}

export function createRenderer(canvas) {
  const gl = canvas.getContext('webgl', { antialias: true });
  if (!gl) throw new Error('WebGL unavailable');
  const compile = (type, src) => {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, VSH));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FSH));
  gl.linkProgram(prog); gl.useProgram(prog);
  const loc = {
    pos: gl.getAttribLocation(prog, 'aPos'), nor: gl.getAttribLocation(prog, 'aNor'),
    col: gl.getAttribLocation(prog, 'aCol'), glow: gl.getAttribLocation(prog, 'aGlow'),
    mvp: gl.getUniformLocation(prog, 'uMVP'), cam: gl.getUniformLocation(prog, 'uCam'),
    sun: gl.getUniformLocation(prog, 'uSun'), fog: gl.getUniformLocation(prog, 'uFog'),
    alpha: gl.getUniformLocation(prog, 'uAlpha'), fogScale: gl.getUniformLocation(prog, 'uFogScale'),
  };
  gl.enable(gl.DEPTH_TEST);

  function upload(mesh) {
    const mk = (arr, size) => {
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW);
      return { buf, size };
    };
    return { n: mesh.pos.length / 3, pos: mk(mesh.pos, 3), nor: mk(mesh.nor, 3),
             col: mk(mesh.col, 3), glow: mk(mesh.glow, 1) };
  }
  function drawMesh(gpu, alpha = 1) {
    gl.uniform1f(loc.alpha, alpha);
    for (const [key, at] of [['pos', loc.pos], ['nor', loc.nor], ['col', loc.col], ['glow', loc.glow]]) {
      gl.bindBuffer(gl.ARRAY_BUFFER, gpu[key].buf);
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, gpu[key].size, gl.FLOAT, false, 0, 0);
    }
    gl.drawArrays(gl.TRIANGLES, 0, gpu.n);
  }

  // Static world, built once.
  const staticMesh = new Mesh();
  buildOcean(staticMesh); buildTerrain(staticMesh);
  for (const rw of RUNWAYS) buildRunway(staticMesh, rw);
  buildProps(staticMesh);
  const staticGpu = upload(staticMesh);
  const { clouds } = scatterProps();

  // Sky dome: gradient bands from ember horizon to deep zenith, centred on the camera.
  function buildSky(camPos) {
    const m = new Mesh(), R = 9000, seg = 48;
    const bands = [
      [-0.08, [0.88, 0.54, 0.38]], [-0.02, [0.94, 0.64, 0.44]], [0.02, [0.92, 0.72, 0.56]],
      [0.06, [0.82, 0.74, 0.7]], [0.12, [0.66, 0.72, 0.82]], [0.22, [0.5, 0.64, 0.85]],
      [0.38, [0.36, 0.54, 0.82]], [0.6, [0.26, 0.44, 0.74]], [1.0, [0.18, 0.36, 0.66]],
    ];
    for (let j = 0; j < bands.length - 1; j++) {
      const [t1, c1] = bands[j], [t2, c2] = bands[j + 1];
      for (let i = 0; i < seg; i++) {
        const a1 = (i / seg) * Math.PI * 2, a2 = ((i + 1) / seg) * Math.PI * 2;
        const P = (t, a) => [camPos[0] + Math.cos(a) * R * Math.sqrt(1 - t * t),
                             camPos[1] + t * R,
                             camPos[2] + Math.sin(a) * R * Math.sqrt(1 - t * t)];
        m.quadC(P(t1, a2), P(t1, a1), P(t2, a1), P(t2, a2), c1, c1, c2, c2, 0.22);
      }
    }
    // The sun itself, low in the west.
    const s = WORLD.sunDir;
    m.sphere([camPos[0] + s[0] * 8200, camPos[1] + s[1] * 8200, camPos[2] + s[2] * 8200],
             420, [1, 0.78, 0.45], 12, 1, 2.6);
    return m;
  }

  function draw(scene) {
    const { camera, plane, time, ringStates, crates, target, particles } = scene;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0.55, 0.62, 0.74, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const mvp = multiply(perspective(rad(camera.fov || 62), w / h, 0.4, 14000), viewMatrix(camera));
    gl.uniformMatrix4fv(loc.mvp, false, mvp);
    gl.uniform3fv(loc.cam, camera.pos);
    gl.uniform3fv(loc.sun, WORLD.sunDir);
    gl.uniform3fv(loc.fog, [0.8, 0.74, 0.68]);
    gl.uniform1f(loc.fogScale, 0);

    gl.depthMask(false);
    drawMesh(upload(buildSky(camera.pos)));
    gl.uniform1f(loc.fogScale, 1);
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);

    drawMesh(staticGpu);

    // Dynamic: clouds drifting on the wind, rings, crates, target beam, the Kestrel.
    const dyn = new Mesh();
    for (const cl of clouds) {
      const drift = ((time * 6 + cl.x + WORLD.size) % (WORLD.size * 1.2)) - WORLD.size * 0.6;
      const rand = rng(cl.seed);
      for (let i = 0; i < cl.puffs; i++) {
        const ox = (rand() - 0.5) * cl.s * 1.5, oz = (rand() - 0.5) * cl.s * 0.8;
        const oy = (rand() - 0.5) * cl.s * 0.22;
        dyn.sphere([drift + ox, cl.y + oy, cl.z + oz], cl.s * (0.34 + rand() * 0.3),
                   i % 2 ? C.cloud : C.cloudShade, 8, 0.6, 0.42);
      }
    }
    if (ringStates) RINGS.forEach((ring, i) => buildRing(dyn, ring, ringStates[i], time));
    if (crates) for (const cr of crates) {
      dyn.box(cr.pos, [2.2, 2.2, 2.2], [0.55, 0.4, 0.24], cr.spin || 0);
      dyn.box(cr.pos, [2.35, 0.5, 2.35], C.ember, cr.spin || 0, 0.3);
      if (!cr.landed) dyn.cone([cr.pos[0], cr.pos[1] + 3.2, cr.pos[2]], 3.4, 2.6, C.paint, 8);
    }
    if (target) { // a soft pillar of light over the current objective
      if (target.pillar !== false) dyn.cylinder([target.x, 0, target.z], 1.7, target.y || 300, [1, 0.5, 0.14], 10, 0.55);
      dyn.sphere([target.x, (target.y || 300) + 6 + Math.sin(time * 3) * 3, target.z], 4, [1, 0.85, 0.4], 8, 1, 2.2);
    }
    if (particles) for (const p of particles)
      dyn.sphere(p.pos, p.size, p.color, 6, 1, p.glow || 0);
    if (plane && !scene.hidePlane) buildAircraft(dyn, plane, time);
    const dynGpu = upload(dyn);
    drawMesh(dynGpu);
    // Translucent pass: prop disc + target beam sheen.
    if (plane && plane.throttle > 0.15 && !scene.hidePlane) {
      const disc = new Mesh();
      const b = basis(plane.yaw, plane.pitch, plane.roll);
      const centre = [0, 1, 2].map((i) => plane.pos[i] + b.fwd[i] * 4.95);
      for (let i = 0; i < 24; i++) {
        const a1 = (i / 24) * Math.PI * 2, a2 = ((i + 1) / 24) * Math.PI * 2;
        const P = (a) => [0, 1, 2].map((k) => centre[k] + (b.right[k] * Math.cos(a) + b.up[k] * Math.sin(a)) * 2.1);
        disc.tri(centre, P(a1), P(a2), [0.85, 0.85, 0.88], 0.4);
      }
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      drawMesh(upload(disc), 0.16);
      gl.depthMask(true); gl.disable(gl.BLEND);
    }
  }
  return { draw };
}
