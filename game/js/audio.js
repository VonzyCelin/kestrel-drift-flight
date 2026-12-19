/* Kestrel Drift II — procedural WebAudio: engine, wind, chimes. No assets. */
(function (root) {
  'use strict';
  var AudioEngine = function () { this.ctx = null; this.muted = false; };
  AudioEngine.prototype.start = function () {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    var ctx = this.ctx = new AC();
    this.master = ctx.createGain(); this.master.gain.value = 0.5;
    this.master.connect(ctx.destination);
    // engine: two detuned saws through a lowpass, pitch follows throttle
    this.osc1 = ctx.createOscillator(); this.osc1.type = 'sawtooth';
    this.osc2 = ctx.createOscillator(); this.osc2.type = 'square';
    this.engineFilter = ctx.createBiquadFilter(); this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 420;
    this.engineGain = ctx.createGain(); this.engineGain.gain.value = 0.0;
    this.osc1.connect(this.engineFilter); this.osc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain); this.engineGain.connect(this.master);
    this.osc1.start(); this.osc2.start();
    // wind: filtered noise, level follows airspeed
    var len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0), last = 0;
    for (var i = 0; i < len; i++) { var white = Math.random() * 2 - 1; last = (last + 0.03 * white) / 1.03; data[i] = last * 3.2; }
    this.windSrc = ctx.createBufferSource(); this.windSrc.buffer = buf; this.windSrc.loop = true;
    this.windFilter = ctx.createBiquadFilter(); this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 640; this.windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
    this.windSrc.connect(this.windFilter); this.windFilter.connect(this.windGain);
    this.windGain.connect(this.master); this.windSrc.start();
  };
  AudioEngine.prototype.update = function (plane, flying) {
    if (!this.ctx) return;
    var t = this.ctx.currentTime;
    var rpm = 42 + plane.throttle * 95 + plane.speed * 0.22;
    this.osc1.frequency.setTargetAtTime(rpm, t, 0.08);
    this.osc2.frequency.setTargetAtTime(rpm * 0.5 + 2, t, 0.08);
    this.engineFilter.frequency.setTargetAtTime(300 + plane.throttle * 900, t, 0.1);
    this.engineGain.gain.setTargetAtTime(flying && !this.muted ? 0.05 + plane.throttle * 0.075 : 0, t, 0.12);
    this.windGain.gain.setTargetAtTime(flying && !this.muted ? Math.min(0.16, plane.speed / 700) : 0, t, 0.15);
    this.windFilter.frequency.setTargetAtTime(420 + plane.speed * 7, t, 0.15);
  };
  AudioEngine.prototype.chime = function (notes) {
    if (!this.ctx || this.muted) return;
    var ctx = this.ctx, self = this;
    (notes || [880, 1318]).forEach(function (freq, i) {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = freq;
      var t0 = ctx.currentTime + i * 0.11;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.22, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.55);
      o.connect(g); g.connect(self.master); o.start(t0); o.stop(t0 + 0.6);
    });
  };
  AudioEngine.prototype.thud = function () { this.chime([92, 64]); };
  AudioEngine.prototype.toggleMute = function () {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  };
  root.KDAudio = { AudioEngine: AudioEngine };
})(window);
