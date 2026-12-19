// audio.js — procedural sound, no files: a puttering prop engine, wind over the canopy,
// ring chimes, cargo splashes and the thud of arrival. Starts on first user gesture.
export class FlightAudio {
  constructor() {
    this.ctx = null; this.muted = false;
  }
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain(); this.master.gain.value = 0.5;
    this.master.connect(ctx.destination);
    // Engine: two detuned saws through a lowpass, pitch follows the throttle.
    this.engineOsc = ctx.createOscillator(); this.engineOsc.type = 'sawtooth';
    this.engineOsc2 = ctx.createOscillator(); this.engineOsc2.type = 'square';
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass'; this.engineFilter.frequency.value = 420;
    this.engineGain = ctx.createGain(); this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter); this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain); this.engineGain.connect(this.master);
    this.engineOsc.start(); this.engineOsc2.start();
    // Prop putter: an LFO chopping the engine gain.
    this.putter = ctx.createOscillator(); this.putter.type = 'sine';
    this.putterGain = ctx.createGain(); this.putterGain.gain.value = 0;
    this.putter.connect(this.putterGain); this.putterGain.connect(this.engineGain.gain);
    this.putter.start();
    // Wind: filtered noise, louder with airspeed.
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.windSrc = ctx.createBufferSource(); this.windSrc.buffer = buf; this.windSrc.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass'; this.windFilter.frequency.value = 700; this.windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
    this.windSrc.connect(this.windFilter); this.windFilter.connect(this.windGain);
    this.windGain.connect(this.master); this.windSrc.start();
    // A soft evening pad under everything: two slow chords, very quiet.
    this.padGain = ctx.createGain(); this.padGain.gain.value = 0.035;
    this.padGain.connect(this.master);
    this.padNotes = [196, 246.9, 293.7].map((f) => {
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
      o.connect(this.padGain); o.start(); return o;
    });
  }
  update(plane, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = flying ? 0.25 + plane.throttle * 0.75 : 0;
    const base = 42 + rpm * 88;
    this.engineOsc.frequency.setTargetAtTime(base, t, 0.08);
    this.engineOsc2.frequency.setTargetAtTime(base * 1.5 + 2, t, 0.08);
    this.engineFilter.frequency.setTargetAtTime(320 + rpm * 900, t, 0.1);
    this.engineGain.gain.setTargetAtTime(flying ? 0.05 + rpm * 0.11 : 0, t, 0.12);
    this.putter.frequency.setTargetAtTime(9 + rpm * 26, t, 0.1);
    this.putterGain.gain.setTargetAtTime(flying ? 0.028 + rpm * 0.05 : 0, t, 0.12);
    const wind = flying ? Math.min(0.16, plane.speed * 0.0016) : 0;
    this.windGain.gain.setTargetAtTime(wind, t, 0.2);
    this.windFilter.frequency.setTargetAtTime(480 + plane.speed * 9, t, 0.2);
  }
  tone(freq, dur, type = 'sine', gain = 0.16, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t0 = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    o.connect(g); g.connect(this.master);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  chime(centred = 0.5) {
    this.tone(880, 0.5, 'sine', 0.18);
    this.tone(1318, 0.65, 'sine', 0.15, null, 0.09);
    if (centred > 0.72) this.tone(1760, 0.8, 'sine', 0.13, null, 0.18);
  }
  splash(onTarget) {
    this.tone(onTarget ? 660 : 330, 0.4, 'triangle', 0.16, onTarget ? 990 : 220);
    if (onTarget) this.tone(990, 0.55, 'sine', 0.14, null, 0.12);
  }
  thud(landing) {
    const hard = Math.min(1, (landing ? landing.damage : 0) / 60 + 0.25);
    this.tone(72, 0.35, 'sine', 0.3 * hard, 40);
    if (landing && landing.damage > 25) this.tone(180, 0.5, 'sawtooth', 0.1, 60);
    else this.tone(523, 0.4, 'sine', 0.1, null, 0.15);
  }
  stallHorn() { this.tone(440, 0.28, 'square', 0.07); }
  click() { this.tone(740, 0.09, 'triangle', 0.1); }
  fanfare(ok) {
    const notes = ok ? [523, 659, 784, 1046] : [392, 330, 262];
    notes.forEach((f, i) => this.tone(f, 0.55, 'triangle', 0.15, null, i * 0.14));
  }
  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
}
