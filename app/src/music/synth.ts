// Plays a tune of themes.ts on Web Audio. A Band writes its notes a little ahead of the clock (`write`), so it works the same on the
// player's AudioContext and on an OfflineAudioContext (that is how the levels are measured).

import { chordOf, readBar, type Bed, type Drum, type Lead, type Note, type Pad, type Stray, type ThemeDef } from './themes.ts';

/** calm: the map; fight: before and between duels of a fight; boss: the last duel of a land; camp: by the fire */
export type Mood = 'calm' | 'fight' | 'boss' | 'camp';

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
/** partials of the voices that share one wave: [strength of 1st, 2nd, 3rd ...] */
const WAVES: Record<string, number[]> = {
  reed: [1, 0.55, 0.42, 0.28, 0.16, 0.12, 0.06],
  horn: [1, 0.72, 0.46, 0.24, 0.12, 0.05],
  string: [1, 0.5, 0.34, 0.25, 0.2, 0.16, 0.12, 0.09],
  organ: [1, 0.5, 0.12, 0.25, 0, 0, 0, 0.08],
  voice: [1, 0.62, 0.5, 0.2, 0.16, 0.12, 0.05, 0.05],
};
/** struck voices: [partial, strength, seconds until it is gone] */
const STRUCK: Partial<Record<Lead, [number, number, number][]>> = {
  harp: [[1, 1, 1.5], [2, 0.42, 0.8], [3, 0.14, 0.4]],
  bell: [[1, 1, 2.8], [2, 0.42, 1.9], [3.01, 0.24, 1], [4.2, 0.1, 0.5]],
  box: [[2, 1, 1.3], [4, 0.2, 0.6], [6.1, 0.12, 0.2]],
  guitar: [[1, 1, 1.1], [2, 0.5, 0.7], [3, 0.24, 0.4], [4, 0.1, 0.2]],
  marimba: [[1, 1, 0.5], [3.98, 0.3, 0.14], [9.2, 0.06, 0.05]],
  vibes: [[1, 1, 2.1], [4, 0.18, 0.5]],
  epiano: [[1, 1, 1.7], [2, 0.26, 0.9], [7, 0.05, 0.12]],
  piano: [[1, 1, 2.2], [2, 0.46, 1.4], [3, 0.2, 0.9], [4, 0.1, 0.5]],
  pizz: [[1, 1, 0.42], [2, 0.5, 0.24], [3, 0.22, 0.13]],
  oud: [[1, 1, 0.9], [2, 0.66, 0.55], [3, 0.42, 0.35], [4, 0.24, 0.2], [5, 0.12, 0.12]],
};
/** loudness of a lead voice, reverb it gets, lowpass */
const VOICE: Record<Lead, [number, number, number]> = {
  flute: [0.15, 0.5, 2600], harp: [0.17, 0.4, 5000], bell: [0.11, 0.55, 6000], box: [0.085, 0.4, 7000], reed: [0.085, 0.3, 2300], horn: [0.13, 0.45, 1100],
  choir: [0.11, 0.7, 1500], oud: [0.15, 0.32, 3200], guitar: [0.17, 0.3, 3600], marimba: [0.2, 0.28, 5000], vibes: [0.13, 0.45, 5000], epiano: [0.14, 0.35, 3200],
  piano: [0.16, 0.5, 1900], pizz: [0.19, 0.35, 3400],
};
const PADS: Record<Pad, { wave: OscillatorType | string; peak: number; cut: number; rise: number; wet: number; detune: number }> = {
  warm: { wave: 'triangle', peak: 0.034, cut: 900, rise: 0.5, wet: 0.35, detune: 5 },
  strings: { wave: 'string', peak: 0.026, cut: 1300, rise: 0.4, wet: 0.45, detune: 8 },
  organ: { wave: 'organ', peak: 0.026, cut: 1600, rise: 0.12, wet: 0.5, detune: 2 },
  glass: { wave: 'sine', peak: 0.036, cut: 4000, rise: 0.7, wet: 0.6, detune: 6 },
  choirpad: { wave: 'voice', peak: 0.03, cut: 1000, rise: 0.8, wet: 0.7, detune: 9 },
};

/** What all bands share: reverb, limiter, a few seconds of noise. */
export interface Studio {
  ctx: BaseAudioContext;
  dry: GainNode;
  wet: GainNode;
  noise: AudioBuffer;
  crackle: AudioBuffer;
  chirp: AudioBuffer;
  waves: Record<string, PeriodicWave>;
  /** struck notes, computed once: far cheaper on a phone than four oscillators a note */
  struck: Map<string, AudioBuffer>;
}

const BAKED = 24000;
function strike(studio: Studio, parts: [number, number, number][], f: number, life: number): AudioBuffer {
  const list = parts.filter(([k]) => f * k < BAKED * 0.42);
  const long = Math.min(4, Math.max(...list.map((p) => p[2])) * life * 1.3);
  const b = studio.ctx.createBuffer(1, Math.ceil(BAKED * long), BAKED);
  const x = b.getChannelData(0);
  for (const [k, strength, gone] of list) {
    const turn = (2 * Math.PI * f * k) / BAKED;
    const fall = Math.exp(-4.6 / (gone * life * BAKED));
    let level = strength;
    for (let i = 0; i < x.length && level > 0.0004; i++, level *= fall) x[i] += Math.sin(turn * i) * level;
  }
  const rise = BAKED * 0.004;
  const end = BAKED * 0.05;
  for (let i = 0; i < rise; i++) x[i] *= i / rise;
  for (let i = 0; i < end; i++) x[x.length - 1 - i] *= i / end;
  return b;
}

export function makeStudio(ctx: BaseAudioContext, dest: AudioNode, light = false): Studio {
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -14;
  limit.ratio.value = 6;
  limit.connect(dest);
  const dry = ctx.createGain();
  dry.connect(limit);
  const wet = ctx.createGain();
  const rate = ctx.sampleRate;
  if (light) wet.gain.value = 0;
  else {
    const hall = ctx.createConvolver();
    const size = Math.floor(rate * 2.1);
    const ir = ctx.createBuffer(2, size, rate);
    for (let c = 0; c < 2; c++) {
      const x = ir.getChannelData(c);
      let low = 0;
      for (let i = 0; i < size; i++) {
        const t = i / size;
        // the tail loses its high notes first
        low += (Math.random() * 2 - 1 - low) * (0.75 - 0.6 * t);
        x[i] = low * (1 - t) ** 3.2 * Math.min(1, i / (rate * 0.012));
      }
    }
    hall.buffer = ir;
    wet.connect(hall);
    hall.connect(limit);
  }
  const mono = (seconds: number, fill: (x: Float32Array) => void) => {
    const b = ctx.createBuffer(1, Math.floor(rate * seconds), rate);
    fill(b.getChannelData(0));
    return b;
  };
  return {
    ctx, dry, wet,
    struck: new Map(),
    noise: mono(3, (x) => { for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1; }),
    // a fire: a low murmur and sparks
    crackle: mono(5, (x) => {
      let low = 0;
      for (let i = 0; i < x.length; i++) x[i] = (low += (Math.random() * 2 - 1 - low) * 0.02) * 1.6;
      for (let n = 0; n < 90; n++) {
        const at = Math.floor(Math.random() * (x.length - 900));
        const loud = Math.random() ** 3 * 0.9 + 0.05;
        const long = 40 + Math.random() * 500;
        for (let i = 0; i < 900; i++) x[at + i] += (Math.random() * 2 - 1) * loud * Math.exp(-i / long * 4);
      }
    }),
    // crickets: two of them, each with its own beat
    chirp: mono(6, (x) => {
      for (const [f, every, from] of [[4350, 0.9, 0.1], [3900, 1.5, 0.55]])
        for (let t0 = from; t0 < 5.7; t0 += every)
          for (let p = 0; p < 3; p++)
            for (let i = 0; i < rate * 0.035; i++) {
              const k = Math.floor((t0 + p * 0.055) * rate) + i;
              if (k < x.length) x[k] += Math.sin((2 * Math.PI * f * i) / rate) * Math.sin((Math.PI * i) / (rate * 0.035)) * 0.5;
            }
    }),
    waves: Object.fromEntries(Object.entries(WAVES).map(([id, p]) => [id, ctx.createPeriodicWave(new Float32Array(p.length + 1), new Float32Array([0, ...p]))])),
  };
}

interface Bus {
  in: AudioNode;
  /** detune that wavers, for the voices that hold a note */
  vibrato?: GainNode;
}

const FIGHT: Record<number, Partial<Record<Drum, string>> & { bass: string }> = {
  6: { low: 'x . . x . x', tick: 'x . x . x .', tom: '. . . . x x', bass: '1 . 1 1 . 1' },
  8: { low: 'x . . x . . x .', tick: 'x . x . x . x .', tom: '. . . . x . . x', bass: '1 . 1 1 . 1 1 .' },
  10: { low: 'x . . x . . x . x .', tick: 'x . x . x . x . x .', tom: '. . . . x . . . . x', bass: '1 . 1 1 . 1 . 1 1 .' },
};

/** One tune in one mood, playing round and round until it is stopped. */
export class Band {
  /** time of the next step */
  at: number;
  private step = 0;
  private readonly dry: GainNode;
  private readonly wet: GainNode;
  private readonly buses = new Map<string, Bus>();
  private readonly running: AudioScheduledSourceNode[] = [];
  private readonly bars: Note[][];
  private readonly chords: number[][];
  private readonly stepLen: number;
  private readonly next = new Map<Stray, number>();
  private readonly studio: Studio;
  private readonly def: ThemeDef;
  private readonly mood: Mood;
  private readonly dice: () => number;

  constructor(studio: Studio, def: ThemeDef, mood: Mood, start: number, fade = 1.6, dice: () => number = Math.random) {
    this.studio = studio;
    this.def = def;
    this.mood = mood;
    this.dice = dice;
    const { ctx } = studio;
    const level = 10 ** ((def.trim ?? 0) / 20);
    const door = (to: AudioNode) => {
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(level, start + fade);
      g.connect(to);
      return g;
    };
    this.dry = door(studio.dry);
    this.wet = door(studio.wet);
    this.at = start + 0.1;
    this.stepLen = 30 / (def.bpm * { calm: 1, fight: 1.07, boss: 1.1, camp: 0.84 }[mood]);
    this.bars = def.tune.map((line) => readBar(def, line));
    this.chords = def.tune.map((_, i) => chordOf(def, i));
    const beds: [Bed, number][] = mood === 'camp' ? [['fire', 1], ['night', 0.25]] : (def.bed ?? []);
    for (const [kind, amount] of beds) this.bed(kind, amount * (mood === 'boss' ? 0.7 : 1), start);
    if (mood === 'boss') this.bed('rumble', 0.7, start);
    for (const [kind, every] of def.strays ?? []) this.next.set(kind, start + every * (0.3 + dice() * 0.7));
  }

  /** Writes every note that starts before `until`. */
  write(until: number) {
    while (this.at < until) {
      this.playStep(this.step, this.at);
      this.step++;
      this.at += this.stepLen;
    }
    if (this.mood === 'calm' || this.mood === 'camp')
      for (const [kind, every] of this.def.strays ?? [])
        while (this.next.get(kind)! < until) {
          this.stray(kind, this.next.get(kind)!);
          this.next.set(kind, this.next.get(kind)! + every * (0.6 + this.dice() * 0.9));
        }
  }

  /** The clock ran on without us (the lobby slept): go on from now instead of playing everything at once. */
  catchUp(now: number) {
    if (this.at < now) this.at = now + 0.05;
    for (const [kind, t] of this.next) if (t < now) this.next.set(kind, now + 2 + this.dice() * 8);
  }

  stop(at: number, fade = 1.4) {
    for (const g of [this.dry, this.wet]) {
      g.gain.cancelScheduledValues(at);
      g.gain.setTargetAtTime(0, at, fade / 4);
    }
    for (const s of this.running) s.stop(at + fade * 2);
  }

  /** after the fade: nothing of this band stays in the graph */
  leave() {
    this.dry.disconnect();
    this.wet.disconnect();
  }

  // -------------------------------------------------------------- the score

  private playStep(n: number, time: number) {
    const { def, mood } = this;
    const bar = Math.floor(n / def.steps) % this.bars.length;
    const round = Math.floor(n / def.steps / this.bars.length) % 4;
    const s = n % def.steps;
    const t = time + (s % 2 ? (def.swing ?? 0) * this.stepLen : 0) + this.dice() * 0.008;
    const chord = this.chords[bar];
    const loud = 0.9 + this.dice() * 0.2 + (s === 0 ? 0.08 : 0);
    const tense = mood === 'fight' || mood === 'boss';

    if (s === 0) this.pad(t, chord, def.steps * this.stepLen, mood === 'camp' ? 0.7 : 1);

    // tune: the lead, a rest, the second voice, a longer rest. Tense moods always have it.
    const second = round === 2;
    const sings = round === 0 || second || (tense && round !== 3) || (round === 1 && bar >= 6);
    if (sings)
      for (const note of this.bars[bar])
        if (note.step === s) {
          const voice: Lead = mood === 'camp' ? (second ? 'epiano' : 'guitar') : second || round === 1 ? def.second : def.lead;
          const up = second && !def.low && mood !== 'camp' ? 12 : 0;
          this.lead(voice, t, note.midi + up, note.len * this.stepLen, loud * (round === 1 && !tense ? 0.6 : 1));
          if (mood === 'boss') this.lead('horn', t, note.midi - 12, note.len * this.stepLen, loud * 0.75);
        }

    if (def.arp && !(round === 3 && bar < 4)) {
      const token = def.arp.pat.split(' ')[s];
      if (token !== '.')
        for (const i of token.split('+').map(Number)) this.lead(def.arp.inst, t, chord[i % chord.length] + 12 * Math.floor(i / chord.length) + 12 * (def.arp.oct ?? 0), this.stepLen, loud * 0.36, true);
    }

    const bass = (tense ? FIGHT[def.steps].bass : def.bass).split(' ');
    const b = bass[s];
    if (b !== '.' && b !== '-') {
      let len = 1;
      while (bass[s + len] === '-') len++;
      const root = chord[0] - (chord[0] - 12 >= 52 ? 24 : 12);
      this.bass(t, b === '5' ? root + 7 : b === '8' ? root + 12 : b === '3' ? chord[1] - chord[0] + root : root, len * this.stepLen, loud);
    }

    if (mood !== 'camp' && (tense || round !== 3)) {
      const kit = tense ? { ...def.drums, ...FIGHT[def.steps] } : (def.drums ?? {});
      for (const [drum, pat] of Object.entries(kit)) if (drum !== 'bass' && pat!.split(' ')[s] === 'x') this.drum(drum as Drum, t, loud * (tense ? 1.15 : 0.8));
    }
  }

  // -------------------------------------------------------------- the instruments

  private bus(id: string, wet: number, cut: number, waver = 0): Bus {
    let b = this.buses.get(id);
    if (b) return b;
    const { ctx } = this.studio;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = cut;
    f.Q.value = 0.4;
    f.connect(this.dry);
    const send = ctx.createGain();
    send.gain.value = wet;
    f.connect(send);
    send.connect(this.wet);
    b = { in: f };
    if (waver) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 5.1;
      const depth = ctx.createGain();
      depth.gain.value = waver;
      lfo.connect(depth);
      lfo.start(this.at);
      this.running.push(lfo);
      b.vibrato = depth;
    }
    this.buses.set(id, b);
    return b;
  }

  private osc(wave: OscillatorType | string, freq: number, detune = 0): OscillatorNode {
    const o = this.studio.ctx.createOscillator();
    const shared = this.studio.waves[wave];
    if (shared) o.setPeriodicWave(shared);
    else o.type = wave as OscillatorType;
    o.frequency.value = freq;
    if (detune) o.detune.value = detune;
    return o;
  }

  /** a note that swells and dies away */
  private held(o: OscillatorNode, to: AudioNode, t: number, dur: number, peak: number, rise: number, fall: number) {
    const g = this.studio.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + Math.min(rise, dur * 0.8));
    g.gain.setTargetAtTime(0, t + dur, fall / 3);
    o.connect(g).connect(to);
    o.start(t);
    o.stop(t + dur + fall * 2);
  }

  /** a note that is struck once */
  private struck(o: OscillatorNode, to: AudioNode, t: number, peak: number, gone: number) {
    const g = this.studio.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.005);
    g.gain.setTargetAtTime(0, t + 0.005, gone / 4.6);
    o.connect(g).connect(to);
    o.start(t);
    o.stop(t + gone * 1.6);
  }

  private lead(voice: Lead, t: number, midi: number, dur: number, vel: number, soft = false) {
    const [level, wet, cut] = VOICE[voice];
    const f = hz(midi);
    const parts = STRUCK[voice];
    if (parts) {
      const b = this.bus(soft ? `${voice}~` : voice, wet, soft ? cut * 0.6 : cut);
      // high strings die sooner than low ones; the arpeggio needs fewer partials
      const life = Math.min(1.5, Math.max(0.55, (72 - midi) / 24 + 1));
      const { ctx, struck } = this.studio;
      const key = `${voice}${midi}${soft ? '~' : ''}`;
      if (!struck.has(key)) struck.set(key, strike(this.studio, soft ? parts.slice(0, 2) : parts, f, life));
      const src = ctx.createBufferSource();
      src.buffer = struck.get(key)!;
      const g = ctx.createGain();
      g.gain.value = level * vel;
      src.connect(g).connect(b.in);
      src.start(t);
      return;
    }
    const b = this.bus(voice, wet, cut, voice === 'choir' ? 9 : 6);
    const wave = { flute: 'sine', reed: 'reed', horn: 'horn', choir: 'voice' }[voice as 'flute'];
    const [rise, fall] = { flute: [0.07, 0.3], reed: [0.05, 0.2], horn: [0.09, 0.35], choir: [0.35, 0.9] }[voice as 'flute'];
    for (const cents of voice === 'choir' ? [-9, 8] : voice === 'reed' ? [-4, 5] : [0]) {
      const o = this.osc(wave, f, cents);
      b.vibrato!.connect(o.detune);
      this.held(o, b.in, t, dur * 0.94, (level * vel) / (voice === 'flute' || voice === 'horn' ? 1 : 1.6), rise, fall);
    }
    if (voice === 'flute') {
      this.held(this.osc('triangle', f * 2), b.in, t, dur * 0.9, level * vel * 0.16, 0.05, 0.2);
      this.puff(b.in, t, 0.1, level * vel * 0.1, 'bandpass', Math.min(6000, f * 3), 1.2);
    }
  }

  private pad(t: number, chord: number[], dur: number, vel: number) {
    const p = PADS[this.def.pad];
    const b = this.bus('pad', p.wet, p.cut);
    chord.forEach((m, i) => {
      // open position: the third goes up an octave when the chord lies low
      const midi = (m > 74 ? m - 12 : m) + (i === 1 && m < 60 ? 12 : 0);
      for (const side of [-1, 1]) this.held(this.osc(p.wave, hz(midi), side * p.detune), b.in, t, dur, p.peak * vel, p.rise, 0.9);
    });
    if (this.mood === 'boss') this.held(this.osc('horn', hz(chord[0] - 24)), b.in, t, dur, 0.1, 0.3, 0.6);
  }

  private bass(t: number, midi: number, dur: number, vel: number) {
    const b = this.bus('bass', 0.06, 700);
    this.held(this.osc('triangle', hz(midi)), b.in, t, Math.max(0.16, dur * 0.85), 0.12 * vel, 0.02, 0.16);
    this.held(this.osc('sine', hz(midi)), b.in, t, Math.max(0.16, dur * 0.85), 0.045 * vel, 0.02, 0.16);
  }

  /** a short breath of noise */
  private puff(to: AudioNode, t: number, gone: number, peak: number, type: BiquadFilterType, freq: number, q = 0.7, slideTo?: number) {
    const { ctx, noise } = this.studio;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (slideTo) f.frequency.exponentialRampToValueAtTime(slideTo, t + gone);
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + Math.min(0.12, gone * 0.12));
    g.gain.setTargetAtTime(0, t + Math.min(0.12, gone * 0.12), gone / 4);
    src.connect(f).connect(g).connect(to);
    src.start(t, this.dice() * 1.2);
    src.stop(t + gone * 1.5);
  }

  private drum(kind: Drum, t: number, vel: number) {
    const b = this.bus('drums', kind === 'low' ? 0.14 : 0.16, 12000).in;
    const thud = (from: number, to: number, gone: number, peak: number) => {
      const o = this.osc('sine', from);
      o.frequency.setValueAtTime(from, t);
      o.frequency.exponentialRampToValueAtTime(to, t + 0.09);
      this.struck(o, b, t, peak * vel, gone);
    };
    switch (kind) {
      case 'low': thud(118, 50, 0.34, 0.3); this.puff(b, t, 0.03, 0.05 * vel, 'lowpass', 900); break;
      case 'tom': thud(190, 96, 0.3, 0.19); break;
      case 'tick': this.puff(b, t, 0.035, 0.05 * vel, 'highpass', 7000); break;
      case 'shaker': this.puff(b, t, 0.07, 0.042 * vel, 'bandpass', 5600, 0.9); break;
      case 'rim': this.puff(b, t, 0.05, 0.11 * vel, 'bandpass', 1700, 3); break;
      case 'ride': this.puff(b, t, 0.3, 0.026 * vel, 'highpass', 7600); break;
      case 'clank': this.puff(b, t, 0.2, 0.1 * vel, 'bandpass', 3100, 9); this.struck(this.osc('square', 523), b, t, 0.012 * vel, 0.2); this.struck(this.osc('square', 781), b, t, 0.01 * vel, 0.16); break;
    }
  }

  /** what a land sounds like without music */
  private bed(kind: Bed, amount: number, start: number) {
    const { ctx, noise, crackle, chirp } = this.studio;
    const lay = (buffer: AudioBuffer, type: BiquadFilterType, freq: number, q: number, peak: number, swell?: [number, number]) => {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = peak * amount;
      if (swell) {
        // the bed breathes: `swell` = [times a second, share of the level]
        const lfo = this.osc('sine', swell[0] * (0.85 + this.dice() * 0.3));
        const depth = ctx.createGain();
        depth.gain.value = peak * amount * swell[1];
        lfo.connect(depth).connect(g.gain);
        lfo.start(start);
        this.running.push(lfo);
      }
      src.connect(f).connect(g).connect(this.dry);
      src.start(start, this.dice() * 2);
      this.running.push(src);
    };
    switch (kind) {
      case 'wind': lay(noise, 'bandpass', 420, 1.1, 0.055, [0.07, 0.7]); lay(noise, 'bandpass', 900, 2.4, 0.022, [0.11, 0.9]); break;
      case 'waves': lay(noise, 'lowpass', 480, 0.5, 0.075, [0.1, 0.75]); lay(noise, 'highpass', 2600, 0.5, 0.009, [0.1, 0.95]); break;
      case 'fire': lay(crackle, 'lowpass', 5200, 0.5, 0.12); break;
      case 'rumble': lay(noise, 'lowpass', 85, 0.8, 0.22, [0.05, 0.5]); break;
      case 'night': lay(chirp, 'highpass', 2500, 0.5, 0.02); break;
      case 'rain': lay(noise, 'highpass', 3200, 0.4, 0.012, [0.06, 0.3]); lay(noise, 'bandpass', 1300, 0.6, 0.014); break;
      case 'steam': lay(noise, 'bandpass', 3600, 0.9, 0.012, [this.def.bpm / 240, 1]); break;
    }
  }

  /** a sound that comes by now and then, from the left or from the right */
  private stray(kind: Stray, t: number) {
    const { ctx } = this.studio;
    const pan = ctx.createStereoPanner();
    pan.pan.value = this.dice() * 1.4 - 0.7;
    pan.connect(this.bus('stray', 0.6, 7000).in);
    const sweep = (wave: OscillatorType, from: number, to: number, at: number, dur: number, peak: number) => {
      const o = this.osc(wave, from);
      o.frequency.setValueAtTime(from, at);
      o.frequency.exponentialRampToValueAtTime(to, at + dur);
      this.held(o, pan, at, dur, peak, dur * 0.3, dur * 0.5);
    };
    const r = this.dice();
    switch (kind) {
      case 'drip': sweep('sine', 820 + r * 300, 1500 + r * 500, t, 0.07, 0.07); if (r > 0.5) sweep('sine', 1100, 1900, t + 0.22, 0.06, 0.04); break;
      case 'owl': sweep('sine', 400, 370, t, 0.2, 0.05); sweep('sine', 405, 345, t + 0.42, 0.5, 0.06); break;
      case 'thunder': this.puff(pan, t, 4, 0.5, 'lowpass', 160, 0.6, 55); break;
      case 'coin': this.struck(this.osc('sine', 1975), pan, t, 0.035, 0.2); this.struck(this.osc('sine', 2637), pan, t + 0.07, 0.045, 0.7); break;
      case 'gear': for (let i = 0; i < 5; i++) this.puff(pan, t + i * 0.09, 0.04, 0.07, 'bandpass', 2300 - i * 160, 7); break;
      case 'page': this.puff(pan, t, 0.42, 0.05, 'bandpass', 1300, 0.8, 4600); break;
      case 'gull': for (let i = 0; i < 2 + Math.round(r); i++) sweep('triangle', 1250 + r * 200, 800, t + i * 0.36, 0.26, 0.018); break;
      case 'toll': for (const [k, s, gone] of STRUCK.bell!) this.struck(this.osc('sine', hz(this.def.root - 12) * k), pan, t, 0.08 * s, gone * 2); break;
      case 'star': [0, 1, 2, 4].forEach((k, i) => this.struck(this.osc('sine', hz(this.chords[0][k % 3] + (k > 2 ? 24 : 12))), pan, t + i * 0.09, 0.03, 0.9)); break;
    }
  }
}
