export type SfxName =
  | 'click'
  | 'hover'
  | 'confirm'
  | 'pack_open'
  | 'card_flip'
  | 'rare_pull'
  | 'ultra_pull'
  | 'victory'
  | 'defeat'
  | 'rank_up';

const SFX_FILE_MAP: Record<SfxName, string> = {
  click: 'click.wav',
  hover: 'hover.wav',
  confirm: 'duel_start.wav',
  pack_open: 'pack_rip.wav',
  card_flip: 'card_flip.wav',
  rare_pull: 'rare_chime.wav',
  ultra_pull: 'chase_fanfare.wav',
  victory: 'victory.wav',
  defeat: 'defeat.wav',
  rank_up: 'rank_up.wav',
};

/** A sound file of the game. Android's WebView refuses fetch() for goat://, but not the older request. */
const readSound = (file: string): Promise<ArrayBuffer | null> =>
  window.AndroidGoatBridge
    ? new Promise((done) => {
        const x = new XMLHttpRequest();
        x.open('GET', `goat://audio/${file}`);
        x.responseType = 'arraybuffer';
        x.onload = () => done(x.status === 200 ? (x.response as ArrayBuffer) : null);
        x.onerror = () => done(null);
        x.send();
      })
    : fetch(`goat://audio/${file}`).then((r) => (r.ok ? r.arrayBuffer() : null));

class AudioManager {
  private sfxVolume = 0.7;
  private bgmVolume = 0.45;
  private bgmTracks: string[] = [];
  private bgmIdx = 0;
  private bgmEl: HTMLAudioElement | null = null;
  private ctx: AudioContext | null = null;
  private bufferCache = new Map<SfxName, AudioBuffer>();
  private loadingBuffers = new Map<SfxName, Promise<AudioBuffer | null>>();

  private getAudioContext(): AudioContext | null {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    this.ctx = new Ctor();
    return this.ctx;
  }

  /** the one AudioContext of the lobby; the game's music (src/music) plays on it too */
  context(): AudioContext | null {
    return this.getAudioContext();
  }

  /** The sounds of taps and cards, in memory before the first tap ends. */
  warm() {
    if (this.sfxVolume > 0.01) for (const name of ['click', 'confirm', 'hover', 'card_flip', 'pack_open'] as const) void this.loadBuffer(name);
  }

  /** the player put music of their own into the folder: it plays instead of the game's */
  hasOwnTracks(): boolean {
    return this.bgmTracks.length > 0;
  }

  setVolumes(sfx: number, bgm: number) {
    this.sfxVolume = Math.max(0, Math.min(1, sfx));
    this.bgmVolume = Math.max(0, Math.min(1, bgm));
    if (this.bgmEl) {
      this.bgmEl.volume = this.bgmVolume;
    }
  }

  private async loadBuffer(name: SfxName): Promise<AudioBuffer | null> {
    const cached = this.bufferCache.get(name);
    if (cached) return cached;
    const inflight = this.loadingBuffers.get(name);
    if (inflight) return inflight;

    const task = (async () => {
      try {
        const ctx = this.getAudioContext();
        if (!ctx) return null;
        const arr = await readSound(SFX_FILE_MAP[name]);
        if (!arr) return null;
        const decoded = await ctx.decodeAudioData(arr);
        this.bufferCache.set(name, decoded);
        return decoded;
      } catch {
        return null;
      } finally {
        this.loadingBuffers.delete(name);
      }
    })();
    this.loadingBuffers.set(name, task);
    return task;
  }

  playSfx(name: SfxName) {
    if (this.sfxVolume <= 0.01) return;
    void (async () => {
      try {
        const ctx = this.getAudioContext();
        const buf = await this.loadBuffer(name);
        if (ctx && buf) {
          if (ctx.state === 'suspended') {
            await ctx.resume().catch(() => {});
          }
          const src = ctx.createBufferSource();
          src.buffer = buf;
          const gain = ctx.createGain();
          gain.gain.value = this.sfxVolume;
          src.connect(gain);
          gain.connect(ctx.destination);
          src.start(0);
          return;
        }
      } catch {}
      try {
        const fallback = new Audio(`goat://audio/${SFX_FILE_MAP[name]}`);
        fallback.volume = this.sfxVolume;
        void fallback.play().catch(() => {});
      } catch {}
    })();
  }

  async initCustomBgm() {
    try {
      const tracks = await window.goatAPI.listCustomBgm();
      this.bgmTracks = tracks || [];
      if (this.bgmTracks.length > 0 && !this.bgmEl) {
        this.startTrack(0);
      }
    } catch {}
  }

  private startTrack(index: number) {
    if (this.bgmTracks.length === 0) return;
    this.bgmIdx = index % this.bgmTracks.length;
    if (this.bgmEl) {
      this.bgmEl.pause();
    }
    const el = new Audio(this.bgmTracks[this.bgmIdx]);
    el.volume = this.bgmVolume;
    el.addEventListener('ended', () => {
      this.startTrack(this.bgmIdx + 1);
    });
    el.addEventListener('error', () => {
      if (this.bgmEl !== el) return;
      // a damaged file: the list would stand still on it, and keep the game's own music away too
      this.bgmEl = null;
      this.bgmTracks = this.bgmTracks.filter((_, i) => i !== this.bgmIdx);
      this.startTrack(this.bgmIdx);
    });
    this.bgmEl = el;
    void el.play().catch(() => {});
  }

  pauseBgm() {
    if (this.bgmEl) this.bgmEl.pause();
  }

  resumeBgm() {
    if (this.bgmEl && this.bgmVolume > 0.01) {
      void this.bgmEl.play().catch(() => {});
    }
  }
}

export const audio = new AudioManager();
if (typeof window !== 'undefined') window.addEventListener?.('pointerdown', () => audio.warm(), { once: true, capture: true, passive: true });
