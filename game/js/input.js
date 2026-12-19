/* Kestrel Drift II — keyboard + mouse flight controls. */
(function (root) {
  'use strict';
  var Input = function () {
    this.keys = {}; this.mouseX = 0; this.mouseY = 0; this.mouseActive = false;
    this.pressed = {};
    var self = this;
    window.addEventListener('keydown', function (e) {
      if (!self.keys[e.code]) self.pressed[e.code] = true;
      self.keys[e.code] = true;
      if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].indexOf(e.code) >= 0) e.preventDefault();
    });
    window.addEventListener('keyup', function (e) { self.keys[e.code] = false; });
    window.addEventListener('mousemove', function (e) {
      self.mouseX = (e.clientX / window.innerWidth - 0.5) * 2;
      self.mouseY = (e.clientY / window.innerHeight - 0.5) * 2;
      self.mouseActive = true;
    });
    window.addEventListener('mousedown', function () { self.pressed.MouseDown = true; });
  };
  Input.prototype.read = function () {
    var k = this.keys;
    var bank = (k.ArrowRight || k.KeyD ? 1 : 0) - (k.ArrowLeft || k.KeyA ? 1 : 0);
    var pitch = (k.ArrowUp || k.KeyW ? 1 : 0) - (k.ArrowDown || k.KeyS ? 1 : 0);
    if (bank === 0 && this.mouseActive && Math.abs(this.mouseX) > 0.14)
      bank = Math.max(-1, Math.min(1, this.mouseX * 1.5));
    if (pitch === 0 && this.mouseActive && Math.abs(this.mouseY) > 0.18)
      pitch = Math.max(-1, Math.min(1, -this.mouseY * 1.3));
    var throttleDelta = (k.ShiftLeft || k.ShiftRight || k.Equal ? 0.55 : 0)
      - (k.ControlLeft || k.ControlRight || k.Minus ? 0.55 : 0);
    return { bank: bank, pitch: pitch, throttleDelta: throttleDelta,
      brake: !!k.KeyB };
  };
  Input.prototype.consume = function (code) {
    var v = !!this.pressed[code]; this.pressed[code] = false; return v;
  };
  root.KDInput = { Input: Input };
})(window);
