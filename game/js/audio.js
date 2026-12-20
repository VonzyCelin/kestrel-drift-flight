// Kestrel Drift III — procedural WebAudio: engine putter, wind, chimes, splashes.
// Starts on first user gesture; M mutes. No audio files.
(function (root) {
  'use strict';
  var ctx = null, master = null, engineOsc = null, engineOsc2 = null, engineGain = null,
      windGain = null, muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.85;
    master.connect(ctx.destination);
    // engine: two detuned saws through a lowpass, putter via LFO on gain
    var filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 620; filter.Q.value = 2.2;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth'; engineOsc.frequency.value = 72;
    engineOsc2 = ctx.createOscillator(); engineOsc2.type = 'square'; engineOsc2.frequency.value = 36;
    var g2 = ctx.createGain(); g2.gain.value = 0.55;
    engineOsc.connect(filter); engineOsc2.connect(g2); g2.connect(filter);
    filter.connect(engineGain); engineGain.connect(master);
    engineOsc.start(); engineOsc2.start();
    // wind: filtered noise
    var len = ctx.sampleRate * 2;
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    var src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 0.55;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    src.connect(bp); bp.connect(windGain); windGain.connect(master);
    src.start();
    return true;
  }
  function update(plane, flying) {
    if (!ctx) return;
    var t = ctx.currentTime;
    var rpm = flying ? 0.25 + plane.throttle * 0.75 : 0;
    engineOsc.frequency.setTargetAtTime(58 + rpm * 128, t, 0.09);
    engineOsc2.frequency.setTargetAtTime(29 + rpm * 64, t, 0.09);
    engineGain.gain.setTargetAtTime(flying ? 0.045 + plane.throttle * 0.075 : 0, t, 0.12);
    windGain.gain.setTargetAtTime(flying ? Math.min(0.16, plane.speed / 620) : 0, t, 0.18);
  }
  function tone(freq, dur, type, vol, when, slideTo) {
    if (!ctx) return;
    var t = ctx.currentTime + (when || 0);
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol || 0.16, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function noiseBurst(dur, freq, vol) {
    if (!ctx) return;
    var len = Math.floor(ctx.sampleRate * dur);
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ctx.createBufferSource(); src.buffer = buf;
    var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
    var g = ctx.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(master);
    src.start();
  }
  var api = {
    ensure: ensure, update: update,
    toggleMute: function () {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.85;
      return muted;
    },
    ring: function (centre) { tone(centre ? 1318 : 1046, 0.34, 'sine', 0.18); tone(centre ? 1975 : 1568, 0.42, 'sine', 0.13, 0.07); },
    drop: function () { tone(660, 0.5, 'sine', 0.1, 0, 220); },
    thud: function (good) { noiseBurst(0.22, 420, 0.3); if (good) { tone(880, 0.3, 'triangle', 0.16, 0.05); tone(1174, 0.4, 'triangle', 0.14, 0.14); } },
    splash: function () { noiseBurst(0.7, 1400, 0.22); },
    crash: function () { noiseBurst(0.9, 300, 0.5); tone(90, 0.8, 'sawtooth', 0.2, 0, 40); },
    fanfare: function () { [523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.5, 'triangle', 0.17, i * 0.13); }); },
    click: function () { tone(740, 0.07, 'triangle', 0.08); },
    warn: function () { tone(1180, 0.14, 'square', 0.045); }
  };
  root.KDAudio = api;
})(typeof window !== 'undefined' ? window : globalThis);
