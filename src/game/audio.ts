import { WeaponId } from './types';

type SampleKey =
  | 'gunShot'
  | 'realisticShot'
  | 'ricochet'
  | 'pistolDraw'
  | 'switchWeapon'
  | 'shellHit'
  | 'shellsBounce'
  | 'shotgunShell'
  | 'bodyFall'
  | 'bodySlam'
  | 'musicBattle'
  | 'musicAdrenaline';

const SAMPLE_URLS: Record<SampleKey, string> = {
  gunShot: '/assets/aistudio/freesound_community-gun-shot-1-7069_af4c04a1.mp3',
  realisticShot: '/assets/aistudio/freesound_community-realistic-shot-81087_1e85b94c.mp3',
  ricochet: '/assets/aistudio/freesound_community-bullet-ricochet-108110_31cde462.mp3',
  pistolDraw: '/assets/aistudio/freesound_community-pistol-draw-unholster-80799_3277631c.mp3',
  switchWeapon: '/assets/aistudio/freesound_community-switch_weapon-39260_5961bc21.mp3',
  shellHit: '/assets/aistudio/freesound_community-shell-hitting-ground-36-39821_8ac694c1.mp3',
  shellsBounce: '/assets/aistudio/freesound_community-30-shell-bouncing-87453_30fd55f0.mp3',
  shotgunShell: '/assets/aistudio/freesound_community-shotgun-shell-ejection-34378_1b8f4723.mp3',
  bodyFall: '/assets/aistudio/universfield-body-fall-259680_1d4d3db2.mp3',
  bodySlam: '/assets/aistudio/universfield-fast-body-fall-impact-352725_1aa768f4.mp3',
  musicBattle: '/assets/aistudio/kulakovka-action-battle-268916_a0e8aa47.mp3',
  musicAdrenaline: '/assets/aistudio/mickeyscat-adrenaline-background-music-no-copyright-619396_b7418751.mp3',
};

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private muted = false;

  private buffers = new Map<SampleKey, AudioBuffer>();
  private loadingStarted = false;
  private lastPlayMs = new Map<string, number>();

  private activeMusic: AudioBufferSourceNode | null = null;
  private activeMusicTrack: 'battle' | 'adrenaline' | null = null;
  private musicRequested: 'battle' | 'adrenaline' | null = null;

  constructor(initialMuted = false) {
    this.muted = initialMuted;
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72;
      this.masterGain.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.86;
      this.sfxGain.connect(this.masterGain);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.24;
      this.musicGain.connect(this.masterGain);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    if (!this.loadingStarted) {
      this.loadingStarted = true;
      void this.preloadAllSamples();
    }
    if (this.musicRequested && !this.activeMusic) {
      this.startMusic(this.musicRequested);
    }
  }

  private async preloadAllSamples(): Promise<void> {
    if (!this.ctx) return;
    const keys = Object.keys(SAMPLE_URLS) as SampleKey[];
    // Decode SFX first so gunfire/impacts are immediate, then music tracks
    const sfxKeys = keys.filter((k) => !k.startsWith('music'));
    const musicKeys = keys.filter((k) => k.startsWith('music'));

    await Promise.all(sfxKeys.map((k) => this.loadSample(k)));
    await Promise.all(musicKeys.map((k) => this.loadSample(k)));

    if (this.musicRequested && !this.activeMusic) {
      this.startMusic(this.musicRequested);
    }
  }

  private async loadSample(key: SampleKey): Promise<void> {
    if (!this.ctx || this.buffers.has(key)) return;
    try {
      const resp = await fetch(SAMPLE_URLS[key]);
      if (!resp.ok) return;
      const arr = await resp.arrayBuffer();
      const decoded = await this.ctx.decodeAudioData(arr);
      this.buffers.set(key, decoded);
    } catch {
      // Fallback synth handles missing/failed sample cleanly
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, this.ctx.currentTime, 0.04);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMusicDucked(ducked: boolean): void {
    if (!this.musicGain || !this.ctx) return;
    this.musicGain.gain.setTargetAtTime(ducked ? 0.08 : 0.24, this.ctx.currentTime, 0.25);
  }

  public startMusic(track: 'battle' | 'adrenaline'): void {
    this.musicRequested = track;
    if (!this.ctx || !this.musicGain) return;
    const key: SampleKey = track === 'adrenaline' ? 'musicAdrenaline' : 'musicBattle';
    const buf = this.buffers.get(key);
    if (!buf) return;
    if (this.activeMusic && this.activeMusicTrack === track) return;

    this.stopMusic();
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(this.musicGain);
    try {
      src.start(0);
      this.activeMusic = src;
      this.activeMusicTrack = track;
    } catch {
      // Ignore if context locked
    }
  }

  public stopMusic(): void {
    if (this.activeMusic) {
      try {
        this.activeMusic.stop();
        this.activeMusic.disconnect();
      } catch {
        // Already stopped
      }
      this.activeMusic = null;
      this.activeMusicTrack = null;
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * 1.2;
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private ready(): boolean {
    return Boolean(this.ctx && this.sfxGain && !this.muted && this.ctx.state === 'running');
  }

  private throttle(tag: string, minMs: number): boolean {
    const now = performance.now();
    const last = this.lastPlayMs.get(tag) ?? 0;
    if (now - last < minMs) return false;
    this.lastPlayMs.set(tag, now);
    return true;
  }

  private playBuffer(
    key: SampleKey,
    volume: number,
    playbackRate = 1.0,
    maxDurationSec?: number,
    offsetSec = 0,
  ): boolean {
    if (!this.ready() || !this.ctx || !this.sfxGain) return false;
    const buf = this.buffers.get(key);
    if (!buf) return false;

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = Math.max(0.45, Math.min(2.2, playbackRate));

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    if (maxDurationSec && maxDurationSec < buf.duration) {
      gain.gain.setValueAtTime(volume, now + Math.max(0.02, maxDurationSec - 0.08));
      gain.gain.exponentialRampToValueAtTime(0.001, now + maxDurationSec);
    }

    src.connect(gain);
    gain.connect(this.sfxGain);
    try {
      src.start(now, offsetSec, maxDurationSec);
      return true;
    } catch {
      return false;
    }
  }

  public playGunshot(weaponId: WeaponId, isEnemy = false, distance = 0): void {
    if (!this.ready()) return;
    if (isEnemy && !this.throttle('enemyShot', 80)) return;

    const atten = isEnemy ? Math.max(0.22, Math.min(1, 1 - distance / 52)) : 1;
    const volScale = (isEnemy ? 0.34 : 0.78) * atten;
    const jitter = 0.94 + Math.random() * 0.12;

    if (weaponId === 'sniper') {
      if (this.playBuffer('realisticShot', 0.92 * volScale, 0.78 * jitter, 0.85)) return;
    } else if (weaponId === 'lmg') {
      if (this.playBuffer('realisticShot', 0.82 * volScale, 0.86 * jitter, 0.42)) return;
    } else if (weaponId === 'pistol') {
      if (this.playBuffer('gunShot', 0.7 * volScale, 1.12 * jitter, 0.28)) return;
    } else if (weaponId === 'shotgun') {
      if (this.playBuffer('realisticShot', 0.95 * volScale, 0.68 * jitter, 0.75)) {
        // Pair heavy blast with real shotgun shell ejection click
        setTimeout(() => {
          this.playBuffer('shotgunShell', 0.28 * volScale, 1.0 + Math.random() * 0.08, 0.45);
        }, 180);
        return;
      }
    } else if (weaponId === 'smg') {
      if (this.playBuffer('gunShot', 0.62 * volScale, 1.24 * jitter, 0.32)) return;
    } else {
      // Tactical rifle / HK416
      const useHeavy = !isEnemy && Math.random() > 0.35;
      if (
        this.playBuffer(
          useHeavy ? 'realisticShot' : 'gunShot',
          (useHeavy ? 0.74 : 0.68) * volScale,
          (useHeavy ? 1.02 : 0.98) * jitter,
          0.48,
        )
      ) {
        return;
      }
    }

    // Fallback synthesized shot if MP3 buffer not decoded yet
    this.playSynthGunshot(weaponId, isEnemy);
  }

  private playSynthGunshot(weaponId: WeaponId, isEnemy: boolean): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const volScale = isEnemy ? 0.32 : 0.75;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const gain = this.ctx.createGain();

    let dur = 0.14;
    let freq = 1300;
    let bodyStart = 180;
    if (weaponId === 'smg') {
      dur = 0.095;
      freq = 1800;
      bodyStart = 210;
    } else if (weaponId === 'shotgun') {
      dur = 0.28;
      freq = 760;
      bodyStart = 115;
    } else if (weaponId === 'sniper') {
      dur = 0.32;
      freq = 980;
      bodyStart = 140;
    }

    filter.frequency.setValueAtTime(freq + (Math.random() - 0.5) * 180, now);
    filter.Q.value = weaponId === 'shotgun' ? 0.8 : 1.1;
    gain.gain.setValueAtTime(0.42 * volScale, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    noise.start(now);
    noise.stop(now + dur);

    const osc = this.ctx.createOscillator();
    osc.type = weaponId === 'shotgun' ? 'sawtooth' : 'triangle';
    const oscGain = this.ctx.createGain();
    osc.frequency.setValueAtTime(bodyStart, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + dur * 0.72);
    oscGain.gain.setValueAtTime(0.38 * volScale, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.8);
    osc.connect(oscGain);
    oscGain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + dur * 0.85);
  }

  public playBossHeavyShot(distance = 12): void {
    if (!this.ready() || !this.throttle('bossShot', 120)) return;
    const atten = Math.max(0.32, Math.min(1, 1 - distance / 56));
    if (this.playBuffer('realisticShot', 0.52 * atten, 0.7 + Math.random() * 0.08, 0.45)) return;
    this.playSynthGunshot('shotgun', true);
  }

  public playShellClink(isShotgun = false): void {
    if (!this.ready() || !this.throttle('shell', 95)) return;
    if (isShotgun) {
      if (this.playBuffer('shotgunShell', 0.24, 0.96 + Math.random() * 0.14, 0.5)) return;
    }
    const useMulti = Math.random() > 0.7;
    if (
      this.playBuffer(
        useMulti ? 'shellsBounce' : 'shellHit',
        useMulti ? 0.16 : 0.22,
        0.9 + Math.random() * 0.24,
        0.4,
      )
    ) {
      return;
    }
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    const base = 3600 + Math.random() * 1100;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 0.85, now + 0.045);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.03, now);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.05);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  public playWeaponSwitch(): void {
    if (!this.ready()) return;
    if (this.playBuffer('switchWeapon', 0.55, 0.98 + Math.random() * 0.06, 0.5)) return;
    this.playReload(false);
  }

  public playReload(complete = false): void {
    if (!this.ready()) return;
    if (complete) {
      if (this.playBuffer('pistolDraw', 0.52, 1.05, 0.55)) return;
    } else {
      if (this.playBuffer('switchWeapon', 0.42, 0.88, 0.45)) return;
    }

    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(complete ? 620 : 320, now);
    osc.frequency.exponentialRampToValueAtTime(complete ? 980 : 180, now + 0.08);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  public playReloadMagInsert(): void {
    if (!this.ready()) return;
    if (this.playBuffer('switchWeapon', 0.56, 1.28, 0.36, 0.04)) return;
    this.playReload(false);
  }

  public playBodyFall(fast = false, distance = 8): void {
    if (!this.ready() || !this.throttle('fall', 110)) return;
    const atten = Math.max(0.28, Math.min(1, 1 - distance / 46));
    const key: SampleKey = fast ? 'bodySlam' : 'bodyFall';
    this.playBuffer(key, (fast ? 0.58 : 0.44) * atten, 0.92 + Math.random() * 0.16, 0.85);
  }

  public playImpact(kind: 'metal' | 'sand' | 'flesh' | 'crit'): void {
    if (!this.ready() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    if (kind === 'crit') {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1450, now);
      osc.frequency.exponentialRampToValueAtTime(720, now + 0.11);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.13);
      return;
    }
    if (kind === 'metal') {
      if (this.throttle('ricochet', 140) && this.playBuffer('ricochet', 0.34, 0.85 + Math.random() * 0.3, 0.55)) {
        return;
      }
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(2200 + Math.random() * 900, now);
      osc.frequency.exponentialRampToValueAtTime(900, now + 0.07);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.08);
      return;
    }
    if (!this.noiseBuffer) return;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = kind === 'flesh' ? 680 : 480;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(kind === 'flesh' ? 0.14 : 0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    noise.start(now);
    noise.stop(now + 0.075);
  }

  public playMelee(kind: 'punch' | 'kick' | 'spin' | 'breakdance' | 'counter'): void {
    if (!this.ready() || !this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    // Air whoosh
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(kind === 'breakdance' ? 320 : 520, now);
    filter.frequency.exponentialRampToValueAtTime(kind === 'spin' ? 1900 : 1200, now + 0.16);
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.22, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + (kind === 'breakdance' ? 0.34 : 0.18));
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.sfxGain);
    noise.start(now);
    noise.stop(now + 0.36);

    // Pair melee hit with real body slam impact audio
    this.playBuffer('bodySlam', kind === 'counter' ? 0.72 : 0.5, kind === 'counter' ? 0.85 : 1.0 + Math.random() * 0.12, 0.55);
  }

  public playVault(): void {
    if (!this.ready() || !this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(380, now);
    filter.frequency.linearRampToValueAtTime(900, now + 0.16);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    noise.start(now);
    noise.stop(now + 0.24);
  }

  public playExplosion(): void {
    if (!this.ready() || !this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    this.playBuffer('bodySlam', 0.8, 0.55, 0.9);
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(65, now + 0.72);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.85, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.78);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    noise.start(now);
    noise.stop(now + 0.8);

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + 0.55);
    const oGain = this.ctx.createGain();
    oGain.gain.setValueAtTime(0.68, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    osc.connect(oGain);
    oGain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.6);
  }

  public playZoneClear(): void {
    if (!this.ready() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const notes = [392, 493.88, 587.33];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now + i * 0.08);
      gain.gain.linearRampToValueAtTime(0.14, now + i * 0.08 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.34);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.36);
    });
  }

  public playHurt(): void {
    if (!this.ready() || !this.ctx || !this.sfxGain) return;
    this.playBuffer('bodyFall', 0.35, 1.15, 0.35);
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.14);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public dispose(): void {
    this.stopMusic();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
