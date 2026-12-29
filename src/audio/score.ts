/**
 * An original, procedurally synthesised score (no samples, no borrowed melodies):
 * warm pad, felt-piano notes, glass bells, garden wind, paper ticks.
 * The same scheduler plays live and renders offline for the film.
 */
const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

// D major world, one chord per bar
const CHORDS = [
  [50, 57, 61, 64, 66], // Dmaj9
  [47, 54, 57, 61, 62], // Bm9
  [43, 54, 57, 59, 62], // Gmaj9
  [45, 52, 55, 59, 61], // A9
  [42, 52, 57, 61, 64], // F#m7
  [43, 50, 54, 59, 66], // Gmaj7
  [40, 50, 55, 59, 66], // Em9
  [45, 50, 52, 59, 64], // Asus
];
// scale degrees of an original motif: [beat, chord-tone index, octave]
const MOTIFS: [number, number, number][][] = [
  [[0.5, 3, 1], [1.5, 4, 1], [3, 2, 1]],
  [[0, 2, 1], [1, 4, 1], [2, 3, 1], [3.5, 1, 2]],
  [[1, 4, 1], [2.5, 3, 1]],
  [[0, 1, 2], [0.75, 4, 1], [1.5, 3, 1], [3, 2, 1]],
];
const BAR = 4.4;

export type Sfx = "drop" | "door" | "pencil" | "page" | "click" | "paper" | "crystal" | "wave" | "heart" | "wing" | "cricket" | "sunrise";

export class Score {
  private master: GainNode;
  private dry: GainNode;
  private wet: GainNode;
  private nextBar = 0;
  private bar = 0;
  private noise: AudioBuffer;
  intensity = 0.3;

  constructor(public ctx: BaseAudioContext) {
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 3;
    this.master.connect(comp).connect(ctx.destination);
    this.dry = ctx.createGain();
    this.dry.connect(this.master);
    const verb = ctx.createConvolver();
    const len = Math.floor(ctx.sampleRate * 3.2);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = rand() * Math.pow(1 - i / len, 2.8);
    }
    verb.buffer = ir;
    this.wet = ctx.createGain();
    const wetOut = ctx.createGain();
    wetOut.gain.value = 0.34;
    this.wet.connect(verb).connect(wetOut).connect(this.master);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const n = this.noise.getChannelData(0);
    for (let i = 0; i < n.length; i++) n[i] = rand();
    this.wind();
  }

  fade(to: number, seconds = 2, at = this.ctx.currentTime) {
    const g = this.master.gain;
    g.cancelScheduledValues(at);
    g.setValueAtTime(g.value, at);
    g.linearRampToValueAtTime(to, at + seconds);
  }

  private wind() {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 420;
    f.Q.value = 0.6;
    const g = this.ctx.createGain();
    g.gain.value = 0.014;
    const lfo = this.ctx.createOscillator(),
      lg = this.ctx.createGain();
    lfo.frequency.value = 0.07;
    lg.gain.value = 190;
    lfo.connect(lg).connect(f.frequency);
    src.connect(f).connect(g).connect(this.dry);
    src.start();
    lfo.start();
  }

  private tone(freq: number, t: number, dur: number, peak: number, type: OscillatorType, attack: number, wet: number) {
    const o = this.ctx.createOscillator(),
      g = this.ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(this.dry);
    const s = this.ctx.createGain();
    s.gain.value = wet;
    g.connect(s).connect(this.wet);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  piano(midi: number, t: number, vel: number) {
    const f = hz(midi);
    this.tone(f, t, 3.4, 0.1 * vel, "sine", 0.008, 0.9);
    this.tone(f * 2.002, t, 1.7, 0.032 * vel, "sine", 0.006, 0.6);
    this.tone(f * 3.004, t, 0.8, 0.012 * vel, "sine", 0.005, 0.4);
    this.tone(f * 1.001, t, 2.2, 0.018 * vel, "triangle", 0.012, 0.3);
  }

  bell(midi: number, t = this.ctx.currentTime, vel = 1) {
    const f = hz(midi);
    this.tone(f, t, 2.8, 0.045 * vel, "sine", 0.004, 1.3);
    this.tone(f * 2.76, t, 1.1, 0.012 * vel, "sine", 0.003, 1);
  }

  /** tiny sounds: letters settling, petals opening */
  /** short synthesised effects, each tied to a visible event */
  private lastSfx: Record<string, number> = {};
  sfx(kind: Sfx, t = this.ctx.currentTime) {
    // never stack duplicates
    if (t - (this.lastSfx[kind] ?? -9) < (kind === "wing" ? 0.45 : 0.09)) return;
    this.lastSfx[kind] = t;
    const tone = (f: number, at: number, dur: number, vel: number, type: OscillatorType = "sine", to = f) => {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f, at);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + dur);
      g.gain.setValueAtTime(0.0001, at);
      g.gain.linearRampToValueAtTime(vel, at + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      o.connect(g);
      g.connect(this.dry);
      g.connect(this.wet);
      o.start(at);
      o.stop(at + dur + 0.05);
    };
    const hiss = (freq: number, at: number, dur: number, vel: number, q = 1, type: BiquadFilterType = "bandpass") => {
      const n = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
      n.buffer = this.noise;
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      g.gain.setValueAtTime(0.0001, at);
      g.gain.linearRampToValueAtTime(vel, at + Math.min(0.03, dur / 3));
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      n.connect(f).connect(g).connect(this.dry);
      n.start(at, Math.random());
      n.stop(at + dur + 0.05);
    };
    if (kind === "drop") { tone(520, t, 0.28, 0.09, "sine", 1300); tone(900, t + 0.09, 0.35, 0.04, "sine", 700); }
    else if (kind === "door") { tone(1568, t, 1.6, 0.07); tone(2093, t + 0.14, 1.8, 0.06); tone(3136, t + 0.14, 0.7, 0.015); }
    else if (kind === "pencil") for (let k = 0; k < 14; k++) hiss(2600 + Math.random() * 1800, t + 0.9 + k * 0.17 + Math.random() * 0.05, 0.11, 0.035, 2);
    else if (kind === "page") { hiss(1800, t, 0.42, 0.06, 0.7); hiss(3400, t + 0.2, 0.3, 0.04, 0.8); }
    else if (kind === "click") for (let k = 0; k < 6; k++) tone(1150 + k * 40, t + k * 0.11, 0.05, 0.04, "square", 900);
    else if (kind === "paper") { hiss(2200, t, 0.55, 0.07, 0.6); hiss(900, t + 0.35, 0.4, 0.04, 0.6); }
    else if (kind === "crystal") for (const [f, a] of [[1318, 0.05], [1976, 0.035], [2637, 0.02], [1325, 0.03]]) tone(f, t, 2.6, a);
    else if (kind === "wave") for (let k = 0; k < 7; k++) tone([587, 740, 880, 1175, 1480, 1760, 2349][k], t + k * 0.09, 1.8, 0.028);
    else if (kind === "heart") for (const d of [0, 0.28, 1.1, 1.38]) tone(70, t + d, 0.22, 0.2, "sine", 42);
    else if (kind === "wing") for (let k = 0; k < 3; k++) hiss(700, t + k * 0.11, 0.07, 0.012, 1.2, "lowpass");
    else if (kind === "cricket") for (let k = 0; k < 4; k++) tone(4300, t + k * 0.055, 0.04, 0.008);
    else if (kind === "sunrise") [392, 494, 587, 784, 988].forEach((f, k) => tone(f, t + k * 0.35, 3.2, 0.035, "triangle"));
  }

  settle(t = this.ctx.currentTime) {
    for (let i = 0; i < 7; i++) this.bell(86 + [0, 4, 7, 9, 12, 16, 19][(i * 3) % 7], t + i * 0.11, 0.22);
  }
  rustle(t = this.ctx.currentTime, dur = 1.4) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = "highpass";
    f.frequency.value = 2600;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.016, t + dur * 0.4);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.dry);
    src.start(t);
    src.stop(t + dur);
  }

  private scheduleBar(i: number, t: number) {
    const k = this.intensity;
    const chord = CHORDS[i % CHORDS.length];
    // pad
    for (const m of chord.slice(0, 4)) {
      this.tone(hz(m), t, BAR * 1.45, 0.017 + 0.012 * k, "sine", 1.6, 0.6);
      this.tone(hz(m) * 1.004, t, BAR * 1.3, 0.006 + 0.008 * k, "triangle", 2, 0.6);
    }
    if (k <= 0.05) return;
    this.piano(chord[0], t, 0.55 + 0.35 * k);
    if (k > 0.45) [1, 2, 3, 2].forEach((c, n) => this.piano(chord[c] + (n === 2 ? 12 : 0), t + 0.55 + n * 1.02, 0.2 + 0.25 * k));
    const motif = MOTIFS[(i + Math.floor(i / 8)) % MOTIFS.length];
    motif.forEach(([beat, tone, oct], n) => {
      if (k < 0.3 && n > 1) return;
      this.piano(chord[tone] + 12 * oct, t + beat * (BAR / 4), 0.42 + 0.4 * k);
      if (k > 0.75) this.bell(chord[tone] + 12 * (oct + 1), t + beat * (BAR / 4) + 0.02, 0.45);
    });
    if (k > 0.8) this.piano(chord[0] - 12, t + BAR / 2, 0.8);
  }

  /** call often; schedules a little ahead of the clock */
  tick(until = this.ctx.currentTime + 0.5) {
    if (this.nextBar < this.ctx.currentTime - 0.1) this.nextBar = this.ctx.currentTime + 0.05;
    while (this.nextBar < until) {
      this.scheduleBar(this.bar++, this.nextBar);
      this.nextBar += BAR;
    }
  }

  /** deterministic offline render, used by the film exporter */
  static async render(duration: number, curve: (t: number) => number, events: { t: number; kind: "bell" | "settle" | "rustle" }[]) {
    const ctx = new OfflineAudioContext(2, Math.ceil(duration * 44100), 44100);
    const s = new Score(ctx);
    for (let bar = 0, t = 0.2; t < duration; t += BAR, bar++) {
      s.intensity = curve(t + 1);
      s.scheduleBar(bar, t);
    }
    for (const e of events) {
      if (e.kind === "bell") s.bell(86, e.t);
      else if (e.kind === "settle") s.settle(e.t);
      else s.rustle(e.t, 2.2);
    }
    const g = s.master.gain;
    g.setValueAtTime(0, 0);
    g.linearRampToValueAtTime(1, 2.5);
    g.setValueAtTime(1, duration - 3.5);
    g.linearRampToValueAtTime(0, duration);
    return ctx.startRendering();
  }
}
