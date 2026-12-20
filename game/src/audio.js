// All sound is synthesised with WebAudio: a puttering propeller engine,
// wind that rises with airspeed, a chime for each ring and a thud for
// anything less graceful. Nothing loads from the network.

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(ctx.destination);

    // Engine: two detuned saws through a low-pass, chopped by a slow LFO
    // so it putters like a small piston engine rather than humming.
    this.engineGain = ctx.createGain(); this.engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 520; this.engineFilter = filter;
    this.oscA = ctx.createOscillator(); this.oscA.type = 'sawtooth';
    this.oscB = ctx.createOscillator(); this.oscB.type = 'square';
    const chop = ctx.createOscillator(); chop.type = 'square'; chop.frequency.value = 23;
    const chopGain = ctx.createGain(); chopGain.gain.value = 0.35;
    chop.connect(chopGain); chopGain.connect(this.engineGain.gain);
    this.oscA.connect(filter); this.oscB.connect(filter);
    filter.connect(this.engineGain); this.engineGain.connect(this.master);
    this.oscA.start(); this.oscB.start(); chop.start();

    // Wind: looping filtered noise.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buffer;
    const wind = ctx.createBufferSource(); wind.buffer = buffer; wind.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass'; windFilter.frequency.value = 700; windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
    wind.connect(windFilter); windFilter.connect(this.windGain); this.windGain.connect(this.master);
    wind.start();
  }

  update(throttle, speed01, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = 52 + throttle * 78;
    this.oscA.frequency.setTargetAtTime(rpm, t, 0.08);
    this.oscB.frequency.setTargetAtTime(rpm * 0.5 + 1.5, t, 0.08);
    this.engineFilter.frequency.setTargetAtTime(360 + throttle * 720, t, 0.1);
    this.engineGain.gain.setTargetAtTime(flying ? 0.14 + throttle * 0.13 : 0, t, 0.12);
    this.windGain.gain.setTargetAtTime(flying ? speed01 * 0.16 : 0, t, 0.2);
  }

  tone(freq, when, dur, type = 'sine', vol = 0.22) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime + when;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type; osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain); gain.connect(this.master);
    osc.start(t); osc.stop(t + dur + 0.05);
  }

  ring(centre) {
    this.tone(880, 0, 0.35);
    this.tone(1318, 0.09, 0.4);
    if (centre) this.tone(1760, 0.18, 0.55);
  }

  miss() { this.tone(220, 0, 0.3, 'triangle', 0.18); }

  crash() {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, t);
    filter.frequency.exponentialRampToValueAtTime(70, t + 0.7);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.55, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.8);
    src.connect(filter); filter.connect(gain); gain.connect(this.master);
    src.start(t); src.stop(t + 0.85);
    this.tone(58, 0, 0.7, 'sine', 0.4);
  }

  fanfare() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, i * 0.14, 0.5, 'triangle', 0.24));
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
}
