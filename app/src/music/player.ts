// The one player of the lobby's music. It listens to three things: what the page wants to hear (`play`, and `borrow` for a page inside a
// page), the player's settings, and whether the lobby is in front at all (a duel or another app covers it: `sleep`).

import { useEffect } from 'react';
import { audio } from '../utils/audio';
import type { Cue } from './cue';
import { Band, makeStudio, type Studio } from './synth';
import { themeDef } from './themes';

const TICK = 350;
const AHEAD = 1.5;

class Music {
  private studio: Studio | null = null;
  private master: GainNode | null = null;
  private meter: AnalyserNode | null = null;
  private band: Band | null = null;
  private now: Cue | null = null;
  private base: Cue | null = null;
  private readonly loans: { cue: Cue }[] = [];
  private on = true;
  private light = false;
  private volume = 0.45;
  private asleep = false;
  private hidden = false;
  private timer = 0;
  private switching = 0;
  private waking = false;

  constructor() {
    if (typeof document === 'undefined') return;
    document.addEventListener('visibilitychange', () => {
      this.hidden = document.visibilityState === 'hidden';
      this.settle(0);
    });
    // a page may only make a sound after the first touch
    for (const e of ['pointerdown', 'keydown']) window.addEventListener(e, () => !this.band && this.settle(0), { capture: true, passive: true });
  }

  setUp(on: boolean, volume: number, light: boolean) {
    this.volume = volume;
    if (this.master) this.master.gain.setTargetAtTime(this.level(), this.master.context.currentTime, 0.1);
    if (light !== this.light) {
      this.light = light;
      this.end();
      this.studio = null;
    }
    this.on = on && volume > 0.01;
    this.settle(0);
  }

  play(cue: Cue | null) {
    this.base = cue;
    this.settle();
  }

  /** Another tune for as long as a page inside the page is open. */
  borrow(cue: Cue): () => void {
    const loan = { cue };
    this.loans.push(loan);
    this.settle();
    return () => {
      this.loans.splice(this.loans.indexOf(loan), 1);
      this.settle();
    };
  }

  sleep(yes: boolean) {
    this.asleep = yes;
    this.settle(0);
  }

  playing(): Cue | null {
    return this.band ? this.now : null;
  }

  /** Loudness of `n` bands from low to high, 0..1, for the music box. */
  bars(n: number): number[] {
    if (!this.meter || !this.band) return new Array<number>(n).fill(0);
    const x = new Uint8Array(this.meter.frequencyBinCount);
    this.meter.getByteFrequencyData(x);
    // bins 2..170 of a 1024-point window: about 90 Hz to 8 kHz
    return Array.from({ length: n }, (_, i) => {
      const a = Math.floor(2 * 85 ** (i / n));
      const b = Math.max(a + 1, Math.floor(2 * 85 ** ((i + 1) / n)));
      let top = 0;
      for (let k = a; k < b; k++) top = Math.max(top, x[k]);
      return top / 255;
    });
  }

  /** a full slider is loud, the default (45%) stays behind the sound effects */
  private level = () => 1.5 * this.volume ** 2;

  /** Screens follow each other quickly: wait a moment before the band changes. */
  private settle(wait = 350) {
    window.clearTimeout(this.switching);
    this.switching = window.setTimeout(() => this.change(), wait);
  }

  private change() {
    const want = this.on && !this.asleep && !this.hidden && !audio.hasOwnTracks() ? (this.loans.at(-1)?.cue ?? this.base) : null;
    if (!want) return this.end();
    if (this.band && this.now?.id === want.id && this.now.mood === want.mood) return;
    const ctx = audio.context();
    if (!ctx) return;
    if (ctx.state !== 'running') {
      if (this.waking) return;
      this.waking = true;
      const awake = () => {
        this.waking = false;
        if (ctx.state === 'running') this.settle(0);
      };
      ctx.resume().then(awake, awake);
      return;
    }
    if (!this.studio) {
      this.master = ctx.createGain();
      this.master.gain.value = this.level();
      this.meter = ctx.createAnalyser();
      this.meter.fftSize = 1024;
      this.meter.smoothingTimeConstant = 0.72;
      this.master.connect(this.meter).connect(ctx.destination);
      this.studio = makeStudio(ctx, this.master, this.light);
    }
    this.end();
    this.now = want;
    this.band = new Band(this.studio, themeDef(want.id), want.mood, ctx.currentTime + 0.05);
    this.tick();
    this.timer = window.setInterval(() => this.tick(), TICK);
  }

  private tick() {
    const ctx = this.studio!.ctx;
    this.band!.catchUp(ctx.currentTime);
    this.band!.write(ctx.currentTime + AHEAD);
  }

  private end() {
    window.clearInterval(this.timer);
    const old = this.band;
    if (!old) return;
    this.band = null;
    this.now = null;
    old.stop(this.studio!.ctx.currentTime);
    window.setTimeout(() => old.leave(), 3500);
  }
}

export const music = new Music();

/** While the component is on the screen, this tune plays. */
export function useTune(id: string | null, mood: Cue['mood'] = 'calm') {
  useEffect(() => (id ? music.borrow({ id, mood }) : undefined), [id, mood]);
}
