// Kestrel Drift III — keyboard + mouse flight input.
(function (root) {
  'use strict';
  var keys = {};
  var mouse = { active: false, x: 0, y: 0 };
  var pressed = {};   // edge-triggered, consumed by main

  function init(canvas) {
    root.addEventListener('keydown', function (e) {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].indexOf(e.code) >= 0) e.preventDefault();
      if (!e.repeat) pressed[e.code] = true;
      keys[e.code] = true;
    });
    root.addEventListener('keyup', function (e) { keys[e.code] = false; });
    root.addEventListener('blur', function () { keys = {}; mouse.active = false; });
    canvas.addEventListener('pointermove', function (e) {
      var r = canvas.getBoundingClientRect();
      mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      mouse.y = ((e.clientY - r.top) / r.height) * 2 - 1;
      mouse.active = true;
    });
    canvas.addEventListener('pointerdown', function () { pressed['Pointer'] = true; });
    canvas.addEventListener('pointerleave', function () { mouse.active = false; });
  }
  function dead(v, dz) { return Math.abs(v) < dz ? 0 : v; }
  function read() {
    var bank = 0, pitch = 0, throttleDelta = 0;
    if (keys.ArrowLeft || keys.KeyA) bank -= 1;
    if (keys.ArrowRight || keys.KeyD) bank += 1;
    if (keys.ArrowUp || keys.KeyW) pitch -= 1;      // push = nose down (stick)
    if (keys.ArrowDown || keys.KeyS) pitch += 1;    // pull = nose up
    if (keys.ShiftLeft || keys.ShiftRight || keys.Equal) throttleDelta += 1;
    if (keys.ControlLeft || keys.ControlRight || keys.Minus) throttleDelta -= 1;
    if (bank === 0 && mouse.active) bank = dead(mouse.x * 1.5, 0.09);
    if (pitch === 0 && mouse.active) pitch = dead(-mouse.y * 1.35, 0.09);
    return {
      bank: Math.max(-1, Math.min(1, bank)),
      pitch: Math.max(-1, Math.min(1, pitch)),
      throttleDelta: throttleDelta,
      brake: !!(keys.KeyB),
      action: !!keys.Space
    };
  }
  function consume(code) {
    if (pressed[code]) { pressed[code] = false; return true; }
    return false;
  }
  root.KDInput = { init: init, read: read, consume: consume, keys: function () { return keys; } };
})(typeof window !== 'undefined' ? window : globalThis);
