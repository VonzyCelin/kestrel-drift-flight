// input.js — keyboard + mouse flight controls. Keys are tracked as a set; the main loop
// polls a smoothed control state each frame. Mouse steering: hold and drag, or just move
// with the button held — the stick follows your hand and springs back on release.
export class Input {
  constructor(canvas, hooks) {
    this.keys = new Set();
    this.hooks = hooks;
    this.mouse = { down: false, x: 0, y: 0, dx: 0, dy: 0 };
    window.addEventListener('keydown', (e) => {
      if (e.repeat) { this.keys.add(e.code); return; }
      this.keys.add(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      hooks.key(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('pointerdown', (e) => {
      this.mouse.down = true; this.mouse.x = e.clientX; this.mouse.y = e.clientY;
      this.mouse.dx = 0; this.mouse.dy = 0;
      hooks.gesture();
    });
    window.addEventListener('pointermove', (e) => {
      if (!this.mouse.down) return;
      this.mouse.dx = (e.clientX - this.mouse.x) / 190;
      this.mouse.dy = (e.clientY - this.mouse.y) / 170;
    });
    window.addEventListener('pointerup', () => {
      this.mouse.down = false; this.mouse.dx = 0; this.mouse.dy = 0;
    });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      hooks.wheel(e.deltaY < 0 ? 1 : -1);
    }, { passive: false });
  }
  has(...codes) { return codes.some((c) => this.keys.has(c)); }
  // Control state for one frame: pitch/roll/rudder in -1..1, throttleDelta in -1..1.
  read() {
    let pitch = 0, roll = 0, rudder = 0, throttleDelta = 0;
    if (this.has('KeyW', 'ArrowUp')) pitch -= 1;      // push: nose down
    if (this.has('KeyS', 'ArrowDown')) pitch += 1;    // pull: nose up
    if (this.has('KeyA', 'ArrowLeft')) roll -= 1;
    if (this.has('KeyD', 'ArrowRight')) roll += 1;
    if (this.has('KeyQ')) rudder -= 1;
    if (this.has('KeyE')) rudder += 1;
    if (this.has('ShiftLeft', 'ShiftRight')) throttleDelta += 1;
    if (this.has('ControlLeft', 'ControlRight')) throttleDelta -= 1;
    if (this.mouse.down) {
      roll += clampUnit(this.mouse.dx);
      pitch += clampUnit(-this.mouse.dy);             // drag up = pull up
    }
    return {
      pitch: clampUnit(pitch), roll: clampUnit(roll), rudder: clampUnit(rudder),
      throttleDelta, brake: this.has('Space'),
    };
  }
}
const clampUnit = (v) => Math.max(-1, Math.min(1, v));
