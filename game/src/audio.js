// Procedural sound: engine hum tracking throttle, wind rush tracking speed,
// a chime for rings and a thud for arrivals. No audio files, starts only
// after a user gesture, M mutes.
export class Sound {
  constructor() {
    this.ctx = null; this.muted = false;
  }

  ensure() {
    if (this.ctx || typeof AudioContext === 'undefined') return;
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(ctx.destination);

    // Engine: two detuned saws through a lowpass, pitch follows throttle.
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc2 = ctx.createOscillator();
    this.engineOsc2.type = 'square';
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass'; engineFilter.frequency.value = 420;
    this.engineGain = ctx.createGain(); this.engineGain.gain.value = 0;
    this.engineOsc.connect(engineFilter);
    this.engineOsc2.connect(engineFilter);
    engineFilter.connect(this.engineGain).connect(this.master);
    this.engineOsc.start(); this.engineOsc2.start();

    // Wind: filtered noise, gain follows airspeed.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer; noise.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass'; windFilter.frequency.value = 900; windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
    noise.connect(windFilter).connect(this.windGain).connect(this.master);
    noise.start();
  }

  update(world) {
    if (!this.ctx) return;
    const p = world.plane;
    const flying = world.phase === 'fly';
    const t = this.ctx.currentTime;
    const rpm = flying && !p.engineOut ? 55 + p.throttle * 95 : 0;
    this.engineOsc.frequency.setTargetAtTime(Math.max(30, rpm), t, 0.08);
    this.engineOsc2.frequency.setTargetAtTime(Math.max(30, rpm * 1.5 + 2), t, 0.08);
    this.engineGain.gain.setTargetAtTime(flying && !p.engineOut ? 0.05 + p.throttle * 0.075 : 0, t, 0.1);
    this.windGain.gain.setTargetAtTime(flying ? Math.min(0.16, p.speed / 520) : 0, t, 0.15);
  }

  blip(freq, dur = 0.18, type = 'sine', gain = 0.16, when = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type; osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(this.master);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  ring(quality) {
    this.blip(880, 0.22, 'sine', 0.18);
    this.blip(quality > 0.7 ? 1568 : 1175, 0.3, 'sine', 0.16, 0.07);
  }

  miss() { this.blip(220, 0.25, 'triangle', 0.12); }
  scrape() { this.blip(90, 0.35, 'sawtooth', 0.2); }
  land() { [523, 659, 784, 1047].forEach((f, i) => this.blip(f, 0.32, 'sine', 0.16, i * 0.11)); }
  crash() { this.blip(64, 0.7, 'sawtooth', 0.26); this.blip(48, 0.9, 'square', 0.18, 0.05); }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
}
