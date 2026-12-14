import type { EasterEggId, GameSettings, TrackPowerUpId, WorldId } from '../shared/types';

// 五声音阶半音偏移（用于粘宠连续递增“啵唧”声，悦耳不刺耳）
const STICK_PENTATONIC_SEMITONES = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

interface WorldBgmPattern {
  stepDuration: number;
  melody: readonly number[];
  bass: readonly number[];
  waveform: OscillatorType;
  bellFreqA: number;
  bellFreqB: number;
}

// 4 世界 + 广场专属轻快节日程序化 BGM 变奏（0 为休止）
const WORLD_BGM_PATTERNS: Record<WorldId, WorldBgmPattern> = {
  // W1 北极圣诞：轻快雪花八音盒旋律（C 大调）
  w1: {
    stepDuration: 0.24,
    waveform: 'sine',
    bellFreqA: 3520,
    bellFreqB: 2960,
    melody: [
      72, 0, 76, 79, 0, 76, 74, 72,
      69, 0, 72, 77, 0, 76, 74, 0,
      76, 0, 79, 81, 0, 79, 77, 76,
      74, 76, 74, 71, 72, 0, 79, 0,
    ],
    bass: [
      48, 0, 0, 0, 55, 0, 0, 0,
      41, 0, 0, 0, 43, 0, 0, 0,
      45, 0, 0, 0, 41, 0, 0, 0,
      43, 0, 47, 0, 48, 0, 55, 0,
    ],
  },
  // W2 热带海岛：明快切分马林巴与钢鼓节奏（F 大调）
  w2: {
    stepDuration: 0.21,
    waveform: 'sine',
    bellFreqA: 2637,
    bellFreqB: 2093,
    melody: [
      77, 0, 81, 79, 0, 77, 74, 0,
      72, 74, 77, 0, 81, 0, 79, 0,
      77, 81, 84, 0, 81, 79, 77, 0,
      74, 0, 76, 79, 77, 0, 72, 0,
    ],
    bass: [
      41, 0, 48, 0, 41, 0, 45, 0,
      48, 0, 43, 0, 48, 0, 55, 0,
      41, 0, 48, 0, 46, 0, 41, 0,
      43, 0, 48, 0, 41, 0, 48, 0,
    ],
  },
  // W3 赛博宇宙：晶莹电子合成器分解和弦（A 小调/C 大调闪烁律动）
  w3: {
    stepDuration: 0.19,
    waveform: 'triangle',
    bellFreqA: 4186,
    bellFreqB: 3136,
    melody: [
      69, 72, 76, 81, 76, 72, 69, 76,
      65, 69, 72, 77, 72, 69, 65, 72,
      67, 71, 74, 79, 74, 71, 67, 74,
      72, 76, 79, 84, 79, 76, 72, 0,
    ],
    bass: [
      45, 0, 45, 0, 52, 0, 45, 0,
      41, 0, 41, 0, 48, 0, 41, 0,
      43, 0, 43, 0, 50, 0, 43, 0,
      48, 0, 48, 0, 55, 0, 48, 0,
    ],
  },
  // W4 跨年烟花城：欢腾喜庆五声大调庆典旋律（G 大调）
  w4: {
    stepDuration: 0.2,
    waveform: 'triangle',
    bellFreqA: 3951,
    bellFreqB: 3136,
    melody: [
      79, 0, 81, 83, 86, 0, 83, 81,
      79, 76, 74, 0, 79, 0, 83, 0,
      86, 0, 88, 86, 83, 81, 79, 0,
      81, 83, 86, 0, 91, 0, 86, 0,
    ],
    bass: [
      43, 0, 50, 0, 43, 0, 50, 0,
      40, 0, 47, 0, 43, 0, 50, 0,
      48, 0, 43, 0, 45, 0, 50, 0,
      43, 0, 50, 0, 43, 0, 55, 0,
    ],
  },
  // 中央广场：暖心篝火轻柔铃音
  plaza: {
    stepDuration: 0.26,
    waveform: 'sine',
    bellFreqA: 3136,
    bellFreqB: 2637,
    melody: [
      72, 0, 74, 76, 0, 79, 0, 76,
      74, 0, 72, 69, 0, 72, 0, 0,
      76, 0, 79, 81, 0, 79, 76, 74,
      72, 0, 74, 72, 67, 0, 72, 0,
    ],
    bass: [
      48, 0, 0, 0, 52, 0, 0, 0,
      41, 0, 0, 0, 48, 0, 0, 0,
      45, 0, 0, 0, 41, 0, 0, 0,
      43, 0, 0, 0, 48, 0, 0, 0,
    ],
  },
};

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, typeof v === 'number' && isFinite(v) ? v : 0));
}

/**
 * 纯 Web Audio API 程序化音效与 4 世界圣诞/跨年节日 BGM 引擎
 * - 零外部音频资源依赖（绝不 404）
 * - 支持独立 BGM / SFX 实时音量滑条控制与静音开关
 * - 首次用户交互自动解锁 AudioContext
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private bgmVolume = 0.65;
  private sfxVolume = 0.85;
  private unlocked = false;
  private bgmWanted = true;
  private bgmTimer: ReturnType<typeof setInterval> | null = null;
  private bgmNextNoteTime = 0;
  private bgmStep = 0;
  private currentWorld: WorldId = 'w1';
  private disposed = false;

  // 防止高频触发音效重叠过密
  private lastStickSoundAt = 0;
  private lastCoinSoundAt = 0;
  private lastFoodSoundAt = 0;
  private lastWheelTickAt = 0;
  private lastDashChargeSoundAt = 0;

  private readonly unlockHandler = (): void => {
    this.unlock();
  };

  constructor(initialMuted = false, initialBgmVol = 0.65, initialSfxVol = 0.85) {
    this.muted = initialMuted;
    this.bgmVolume = clamp01(initialBgmVol);
    this.sfxVolume = clamp01(initialSfxVol);
    this.attachAutoUnlock();
  }

  private attachAutoUnlock(): void {
    if (typeof window === 'undefined') return;
    const events: Array<keyof WindowEventMap> = [
      'pointerdown',
      'touchstart',
      'keydown',
      'click',
    ];
    for (const ev of events) {
      window.addEventListener(ev, this.unlockHandler, { passive: true });
    }
  }

  private detachAutoUnlock(): void {
    if (typeof window === 'undefined') return;
    const events: Array<keyof WindowEventMap> = [
      'pointerdown',
      'touchstart',
      'keydown',
      'click',
    ];
    for (const ev of events) {
      window.removeEventListener(ev, this.unlockHandler);
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.disposed || typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;

      const ctx = new AudioCtx();
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-16, ctx.currentTime);
      compressor.knee.setValueAtTime(18, ctx.currentTime);
      compressor.ratio.setValueAtTime(4, ctx.currentTime);
      compressor.attack.setValueAtTime(0.004, ctx.currentTime);
      compressor.release.setValueAtTime(0.18, ctx.currentTime);

      const master = ctx.createGain();
      master.gain.setValueAtTime(this.muted ? 0 : 1, ctx.currentTime);

      const sfx = ctx.createGain();
      sfx.gain.setValueAtTime(0.85 * this.sfxVolume, ctx.currentTime);

      const bgm = ctx.createGain();
      bgm.gain.setValueAtTime(0.24 * this.bgmVolume, ctx.currentTime);

      sfx.connect(master);
      bgm.connect(master);
      master.connect(compressor);
      compressor.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = master;
      this.sfxGain = sfx;
      this.bgmGain = bgm;
      this.noiseBuffer = this.createNoiseBuffer(ctx);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {
        // 等待下一次交互恢复
      });
    }

    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 1.0);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  public unlock(): void {
    if (this.disposed) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (ctx.state === 'running') {
      this.unlocked = true;
      this.detachAutoUnlock();
      if (this.bgmWanted && !this.bgmTimer) {
        this.startBgm();
      }
      return;
    }

    void ctx.resume().then(() => {
      this.unlocked = true;
      this.detachAutoUnlock();
      if (this.bgmWanted && !this.bgmTimer) {
        this.startBgm();
      }
    }).catch(() => {
      // 保持监听器
    });
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.masterGain) {
      const t = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(t);
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 1, t, 0.025);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    if (!this.muted) {
      this.unlock();
      this.playUiClick();
    }
    return this.muted;
  }

  public setBgmVolume(volume: number): void {
    this.bgmVolume = clamp01(volume);
    if (this.ctx && this.bgmGain) {
      const t = this.ctx.currentTime;
      this.bgmGain.gain.cancelScheduledValues(t);
      this.bgmGain.gain.setTargetAtTime(0.24 * this.bgmVolume, t, 0.03);
    }
  }

  public getBgmVolume(): number {
    return this.bgmVolume;
  }

  public setSfxVolume(volume: number): void {
    this.sfxVolume = clamp01(volume);
    if (this.ctx && this.sfxGain) {
      const t = this.ctx.currentTime;
      this.sfxGain.gain.cancelScheduledValues(t);
      this.sfxGain.gain.setTargetAtTime(0.85 * this.sfxVolume, t, 0.03);
    }
  }

  public getSfxVolume(): number {
    return this.sfxVolume;
  }

  public applySettings(settings: Partial<Pick<GameSettings, 'bgmVolume' | 'sfxVolume'>>): void {
    if (typeof settings.bgmVolume === 'number') {
      this.setBgmVolume(settings.bgmVolume);
    }
    if (typeof settings.sfxVolume === 'number') {
      this.setSfxVolume(settings.sfxVolume);
    }
  }

  public setBgmWorld(worldId: WorldId): void {
    if (this.currentWorld !== worldId) {
      this.currentWorld = worldId;
      this.bgmStep = 0;
    }
  }

  private canPlaySfx(): boolean {
    if (this.disposed || this.muted || this.sfxVolume <= 0.001) return false;
    const ctx = this.ensureContext();
    return Boolean(ctx && this.sfxGain);
  }

  // ============================================================================
  // 核心游戏 Q 弹音效
  // ============================================================================

  /**
   * 递增音高的粘宠“啵唧”声（comboStep 越高音高越欢快）
   */
  public playStickPop(comboStep = 0): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    if (t - this.lastStickSoundAt < 0.035) return;
    this.lastStickSoundAt = t;

    const idx = Math.max(0, Math.min(STICK_PENTATONIC_SEMITONES.length - 1, comboStep));
    const semitone = STICK_PENTATONIC_SEMITONES[idx];
    const baseFreq = 370 * Math.pow(2, semitone / 12);

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';

    osc.frequency.setValueAtTime(baseFreq * 0.56, t);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.48, t + 0.048);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.05, t + 0.11);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.32, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.14);

    if (comboStep >= 3) {
      const chime = this.ctx.createOscillator();
      const cGain = this.ctx.createGain();
      chime.type = 'triangle';
      chime.frequency.setValueAtTime(baseFreq * 2, t + 0.015);
      cGain.gain.setValueAtTime(0.001, t + 0.015);
      cGain.gain.linearRampToValueAtTime(0.12, t + 0.03);
      cGain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      chime.connect(cGain);
      cGain.connect(this.sfxGain);
      chime.start(t + 0.015);
      chime.stop(t + 0.17);
    }
  }

  /**
   * 连粘 Combo 里程碑高亮音效（如 5x / 10x COMBO!）
   */
  public playStickCombo(comboCount: number): void {
    this.playStickPop(Math.min(10, Math.max(0, comboCount - 1)));
    if (comboCount >= 5 && comboCount % 5 === 0) {
      if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
      const t = this.ctx.currentTime;
      const freqs = [1046.5, 1318.5, 1567.98];
      for (let i = 0; i < freqs.length; i++) {
        const start = t + i * 0.045;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freqs[i], start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.15, start + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(start);
        osc.stop(start + 0.24);
      }
    }
  }

  public playFoodPickup(step = 0): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    if (t - this.lastFoodSoundAt < 0.045) return;
    this.lastFoodSoundAt = t;

    const pitch = 520 + (step % 6) * 45;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(pitch * 0.8, t);
    osc.frequency.exponentialRampToValueAtTime(pitch * 1.32, t + 0.055);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.14, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.075);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.08);
  }

  public playIceCrack(): void {
    this.playCrystalShatter();
  }

  /**
   * 水晶分界拱门 80ms Hitstop 碎裂爆散音效
   */
  public playCrystalShatter(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;

    if (this.noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(3200, t);
      filter.Q.setValueAtTime(1.2, t);

      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.48, t);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);

      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(this.sfxGain);
      noise.start(t);
      noise.stop(t + 0.3);
    }

    const thud = this.ctx.createOscillator();
    const thudGain = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(150, t);
    thud.frequency.exponentialRampToValueAtTime(38, t + 0.18);
    thudGain.gain.setValueAtTime(0.46, t);
    thudGain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    thud.connect(thudGain);
    thudGain.connect(this.sfxGain);
    thud.start(t);
    thud.stop(t + 0.21);

    // 清脆琉璃水晶碎片高频泛音
    const crystalFreqs = [2093, 2637, 3136, 3951, 5274];
    for (let i = 0; i < crystalFreqs.length; i++) {
      const start = t + i * 0.028;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(crystalFreqs[i], start);
      osc.frequency.exponentialRampToValueAtTime(crystalFreqs[i] * 0.88, start + 0.14);
      gain.gain.setValueAtTime(0.14, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.16);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.17);
    }
  }

  /**
   * Sticky Fever 8 秒连粘暴走激活 / 续杯音效
   */
  public playFeverTrigger(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;

    const sweep = this.ctx.createOscillator();
    const sGain = this.ctx.createGain();
    sweep.type = 'sawtooth';
    sweep.frequency.setValueAtTime(240, t);
    sweep.frequency.exponentialRampToValueAtTime(980, t + 0.24);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2200, t);
    sGain.gain.setValueAtTime(0.001, t);
    sGain.gain.linearRampToValueAtTime(0.18, t + 0.03);
    sGain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    sweep.connect(filter);
    filter.connect(sGain);
    sGain.connect(this.sfxGain);
    sweep.start(t);
    sweep.stop(t + 0.28);

    const arp = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51];
    for (let i = 0; i < arp.length; i++) {
      const start = t + i * 0.036;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(arp[i], start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.18, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.24);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.25);
    }
  }

  /**
   * 天空黄金巨像降临宏大音效
   */
  public playColossusArrival(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const notes = [196.0, 293.66, 392.0, 493.88, 587.33, 783.99];
    for (let i = 0; i < notes.length; i++) {
      const start = t + i * 0.06;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = i < 2 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(notes[i], start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.18, start + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.85);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.88);
    }
  }

  /**
   * 全服派对感谢领谢礼音效
   */
  public playThankChime(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const notes = [659.25, 830.61, 987.77, 1318.51];
    for (let i = 0; i < notes.length; i++) {
      const start = t + i * 0.045;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(notes[i], start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.16, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.24);
    }
  }

  /**
   * Jackpot 喷金雨连串暴富音效
   */
  public playJackpotRain(): void {
    this.playPinataBoom(12);
    this.playCoinJingle(6);
  }

  public playPinataBoom(petCount = 6): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;

    const boom = this.ctx.createOscillator();
    const boomGain = this.ctx.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(165, t);
    boom.frequency.exponentialRampToValueAtTime(36, t + 0.25);
    boomGain.gain.setValueAtTime(0.55, t);
    boomGain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    boom.connect(boomGain);
    boomGain.connect(this.sfxGain);
    boom.start(t);
    boom.stop(t + 0.3);

    if (this.noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(1400, t);
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.32, t);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(this.sfxGain);
      noise.start(t);
      noise.stop(t + 0.3);
    }

    const notes = petCount >= 8 ? [523.25, 659.25, 783.99, 1046.5, 1318.5] : [523.25, 659.25, 783.99, 1046.5];
    for (let i = 0; i < notes.length; i++) {
      const start = t + 0.04 + i * 0.055;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(notes[i], start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.18, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.34);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.36);
    }
  }

  /**
   * W4 烟花炮台冲天发射 + 爆裂音效
   */
  public playFireworkLaunch(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;

    // 1. 呼啸升空哨音
    const whistle = this.ctx.createOscillator();
    const wGain = this.ctx.createGain();
    whistle.type = 'sine';
    whistle.frequency.setValueAtTime(360, t);
    whistle.frequency.exponentialRampToValueAtTime(1650, t + 0.26);
    wGain.gain.setValueAtTime(0.001, t);
    wGain.gain.linearRampToValueAtTime(0.18, t + 0.03);
    wGain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    whistle.connect(wGain);
    wGain.connect(this.sfxGain);
    whistle.start(t);
    whistle.stop(t + 0.29);

    // 2. 高空砰然炸开
    const boomAt = t + 0.22;
    const boom = this.ctx.createOscillator();
    const bGain = this.ctx.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(180, boomAt);
    boom.frequency.exponentialRampToValueAtTime(42, boomAt + 0.22);
    bGain.gain.setValueAtTime(0.36, boomAt);
    bGain.gain.exponentialRampToValueAtTime(0.001, boomAt + 0.24);
    boom.connect(bGain);
    bGain.connect(this.sfxGain);
    boom.start(boomAt);
    boom.stop(boomAt + 0.25);

    if (this.noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(1900, boomAt);
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.24, boomAt);
      nGain.gain.exponentialRampToValueAtTime(0.001, boomAt + 0.34);
      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(this.sfxGain);
      noise.start(boomAt);
      noise.stop(boomAt + 0.35);
    }
  }

  public playSleighBells(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const hitOffsets = [0, 0.085, 0.17, 0.28];
    const partials = [2349, 3136, 4186];

    for (let h = 0; h < hitOffsets.length; h++) {
      const start = t + hitOffsets[h];
      const ampScale = h === 3 ? 1.15 : 0.85;
      for (let p = 0; p < partials.length; p++) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(partials[p] * (1 + h * 0.015), start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime((0.085 / (p + 1)) * ampScale, start + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.001, start + (h === 3 ? 0.32 : 0.14));
        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(start);
        osc.stop(start + 0.34);
      }
    }
  }

  public playCoinJingle(count = 4): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    if (t - this.lastCoinSoundAt < 0.05) return;
    this.lastCoinSoundAt = t;

    const clamped = Math.max(1, Math.min(6, count));
    for (let i = 0; i < clamped; i++) {
      const start = t + i * 0.048;
      const pitchShift = 1 + i * 0.045;
      const f1 = 987.77 * pitchShift;
      const f2 = 1318.51 * pitchShift;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f1, start);
      osc.frequency.setValueAtTime(f2, start + 0.032);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.16, start + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.19);

      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.2);
    }
  }

  public playBearSeal(clicksLeft = 0): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;

    if (clicksLeft > 0) {
      const progress = Math.max(0, 4 - clicksLeft);
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const freq = 340 + progress * 110;
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.4, t + 0.07);
      gain.gain.setValueAtTime(0.24, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.1);
      return;
    }

    const chord = [587.33, 739.99, 880, 1174.66];
    for (let i = 0; i < chord.length; i++) {
      const start = t + i * 0.04;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(chord[i], start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.22, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.37);
    }
    this.playCoinJingle(4);
  }

  public playUpgradeHolyChord(isRebirth = false): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;

    const notes = isRebirth
      ? [261.63, 392.0, 493.88, 523.25, 659.25, 783.99, 1046.5, 1318.5]
      : [349.23, 440.0, 523.25, 659.25, 783.99];

    const stepDelay = isRebirth ? 0.065 : 0.048;
    const decay = isRebirth ? 0.9 : 0.52;

    for (let i = 0; i < notes.length; i++) {
      const start = t + i * stepDelay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(notes[i], start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.16, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + decay);

      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + decay + 0.03);
    }
  }

  /**
   * 任务领奖 / 签到领奖轻快礼花音效
   */
  public playQuestClaim(): void {
    this.playNewPetFanfare();
    this.playCoinJingle(3);
  }

  /**
   * 幸运大转盘扇区拨片清脆卡哒声
   */
  public playWheelTick(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    if (t - this.lastWheelTickAt < 0.022) return;
    this.lastWheelTickAt = t;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1240, t);
    osc.frequency.exponentialRampToValueAtTime(480, t + 0.028);
    gain.gain.setValueAtTime(0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.032);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.036);
  }

  /**
   * 幸运大转盘中奖 / 头奖欢呼音效
   */
  public playWheelJackpot(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
    for (let i = 0; i < notes.length; i++) {
      const start = t + i * 0.055;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = i % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(notes[i], start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.2, start + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.36);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.38);
    }
    this.playCoinJingle(5);
  }

  /**
   * 5 分钟双倍增益药水激活气泡魔法音
   */
  public playPotionActivate(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const bubbles = [
      [340, 680],
      [480, 960],
      [640, 1320],
    ];
    for (let i = 0; i < bubbles.length; i++) {
      const start = t + i * 0.06;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(bubbles[i][0], start);
      osc.frequency.exponentialRampToValueAtTime(bubbles[i][1], start + 0.085);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.22, start + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.14);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.15);
    }
  }

  /**
   * 在线时长礼包 / 兑换码拆礼盒叮咚声
   */
  public playGiftClaim(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const notes = [783.99, 987.77, 1174.66, 1567.98];
    for (let i = 0; i < notes.length; i++) {
      const start = t + i * 0.05;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(notes[i], start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.18, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.24);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.26);
    }
    this.playCoinJingle(2);
  }

  /**
   * 新图鉴 / 史诗以上稀有神宠发现闪耀和弦
   */
  public playRareDiscovery(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const notes = [349.23, 440.0, 523.25, 659.25, 783.99, 1046.5];
    for (let i = 0; i < notes.length; i++) {
      const start = t + i * 0.052;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = i % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(notes[i], start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.19, start + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.48);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.5);
    }
  }

  // ============================================================================
  // 8 大整活彩蛋纯 Web Audio 喜剧音效
  // ============================================================================

  /**
   * 1. 滑稽“千万别按”核弹警报器（双音高交替闪烁）
   */
  public playFunnyAlarm(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;

    // 机械按下咔哒声
    const clickOsc = this.ctx.createOscillator();
    const clickGain = this.ctx.createGain();
    clickOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(280, t);
    clickOsc.frequency.exponentialRampToValueAtTime(95, t + 0.04);
    clickGain.gain.setValueAtTime(0.32, t);
    clickGain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    clickOsc.connect(clickGain);
    clickGain.connect(this.sfxGain);
    clickOsc.start(t);
    clickOsc.stop(t + 0.055);

    // 4 响滑稽双频警报
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2200, t);
    filter.connect(this.sfxGain);

    for (let i = 0; i < 4; i++) {
      const start = t + 0.045 + i * 0.145;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      const freq = i % 2 === 0 ? 740 : 987.77;
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.92, start + 0.11);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.16, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.125);

      osc.connect(gain);
      gain.connect(filter);
      osc.start(start);
      osc.stop(start + 0.13);
    }
  }

  /**
   * 2. DJ 雪怪蹦迪 Drop（滤波 Riser + 重低音 Kick + 欢快电音和弦）
   */
  public playDiscoDjDrop(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;

    // 1. Riser 扫频上升
    const riser = this.ctx.createOscillator();
    const rGain = this.ctx.createGain();
    riser.type = 'sawtooth';
    riser.frequency.setValueAtTime(260, t);
    riser.frequency.exponentialRampToValueAtTime(1650, t + 0.22);
    const rFilter = this.ctx.createBiquadFilter();
    rFilter.type = 'lowpass';
    rFilter.frequency.setValueAtTime(2400, t);
    rGain.gain.setValueAtTime(0.001, t);
    rGain.gain.linearRampToValueAtTime(0.16, t + 0.04);
    rGain.gain.exponentialRampToValueAtTime(0.001, t + 0.23);
    riser.connect(rFilter);
    rFilter.connect(rGain);
    rGain.connect(this.sfxGain);
    riser.start(t);
    riser.stop(t + 0.24);

    // 2. Four-on-the-Floor 节奏 Kick + 电音跳音
    const beatOffsets = [0.22, 0.44, 0.66, 0.88];
    const riffNotes = [523.25, 659.25, 783.99, 1046.5];
    for (let i = 0; i < beatOffsets.length; i++) {
      const bt = t + beatOffsets[i];
      const kick = this.ctx.createOscillator();
      const kGain = this.ctx.createGain();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(145, bt);
      kick.frequency.exponentialRampToValueAtTime(42, bt + 0.12);
      kGain.gain.setValueAtTime(0.38, bt);
      kGain.gain.exponentialRampToValueAtTime(0.001, bt + 0.14);
      kick.connect(kGain);
      kGain.connect(this.sfxGain);
      kick.start(bt);
      kick.stop(bt + 0.15);

      const synth = this.ctx.createOscillator();
      const sGain = this.ctx.createGain();
      synth.type = 'triangle';
      synth.frequency.setValueAtTime(riffNotes[i], bt + 0.02);
      sGain.gain.setValueAtTime(0.001, bt + 0.02);
      sGain.gain.linearRampToValueAtTime(0.18, bt + 0.035);
      sGain.gain.exponentialRampToValueAtTime(0.001, bt + 0.19);
      synth.connect(sGain);
      sGain.connect(this.sfxGain);
      synth.start(bt + 0.02);
      synth.stop(bt + 0.2);
    }
  }

  /**
   * 3. 墨镜巨鸭皇滑稽“嘎-嘎-嘎!”连叫（共振峰扫频）
   */
  public playGiantDuckQuack(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const quacks = [
      { offset: 0, dur: 0.13, pitch: 215 },
      { offset: 0.15, dur: 0.13, pitch: 235 },
      { offset: 0.31, dur: 0.21, pitch: 195 },
    ];

    for (let i = 0; i < quacks.length; i++) {
      const q = quacks[i];
      const start = t + q.offset;
      const osc = this.ctx.createOscillator();
      const formant = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(q.pitch * 1.15, start);
      osc.frequency.exponentialRampToValueAtTime(q.pitch * 0.78, start + q.dur);

      formant.type = 'bandpass';
      formant.Q.setValueAtTime(4.2, start);
      formant.frequency.setValueAtTime(1050, start);
      formant.frequency.exponentialRampToValueAtTime(430, start + q.dur);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.45, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + q.dur);

      osc.connect(formant);
      formant.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + q.dur + 0.02);
    }
  }

  /**
   * 4. 圣诞烟囱冲天大炮发射喜剧哨音（低沉炮轰 + 抛物线滑稽长哨 + 爆裂）
   */
  public playCannonLaunchWhistle(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;

    // 炮膛闷响
    const thump = this.ctx.createOscillator();
    const tGain = this.ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(135, t);
    thump.frequency.exponentialRampToValueAtTime(34, t + 0.2);
    tGain.gain.setValueAtTime(0.48, t);
    tGain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    thump.connect(tGain);
    tGain.connect(this.sfxGain);
    thump.start(t);
    thump.stop(t + 0.24);

    // 滑稽抛物线升空哨
    const whistle = this.ctx.createOscillator();
    const wGain = this.ctx.createGain();
    whistle.type = 'sine';
    whistle.frequency.setValueAtTime(380, t + 0.03);
    whistle.frequency.exponentialRampToValueAtTime(1920, t + 0.28);
    whistle.frequency.exponentialRampToValueAtTime(520, t + 0.46);
    wGain.gain.setValueAtTime(0.001, t + 0.03);
    wGain.gain.linearRampToValueAtTime(0.2, t + 0.06);
    wGain.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
    whistle.connect(wGain);
    wGain.connect(this.sfxGain);
    whistle.start(t + 0.03);
    whistle.stop(t + 0.5);
  }

  /**
   * 5. 外星飞碟 UFO 怪波（LFO FM 颤音“WOO-WEE-OOO”）
   */
  public playUfoWeirdBeam(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;

    const carrier = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const mainGain = this.ctx.createGain();

    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(420, t);
    carrier.frequency.exponentialRampToValueAtTime(920, t + 0.35);
    carrier.frequency.exponentialRampToValueAtTime(320, t + 0.72);

    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(10.5, t);
    lfoGain.gain.setValueAtTime(155, t);

    mainGain.gain.setValueAtTime(0.001, t);
    mainGain.gain.linearRampToValueAtTime(0.26, t + 0.06);
    mainGain.gain.exponentialRampToValueAtTime(0.001, t + 0.74);

    lfo.connect(lfoGain);
    lfoGain.connect(carrier.frequency);
    carrier.connect(mainGain);
    mainGain.connect(this.sfxGain);

    lfo.start(t);
    carrier.start(t);
    lfo.stop(t + 0.76);
    carrier.stop(t + 0.76);
  }

  /**
   * 6. 暴富黄金大锣“哐——嗡!”（非谐波金属泛音簇 + 金币连响）
   */
  public playFortuneGong(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;

    if (this.noiseBuffer) {
      const hit = this.ctx.createBufferSource();
      hit.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(950, t);
      filter.Q.setValueAtTime(0.9, t);
      const hGain = this.ctx.createGain();
      hGain.gain.setValueAtTime(0.38, t);
      hGain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      hit.connect(filter);
      filter.connect(hGain);
      hGain.connect(this.sfxGain);
      hit.start(t);
      hit.stop(t + 0.18);
    }

    const partials = [
      { freq: 185, amp: 0.28, dur: 1.25 },
      { freq: 279, amp: 0.2, dur: 1.05 },
      { freq: 394, amp: 0.15, dur: 0.85 },
      { freq: 562, amp: 0.11, dur: 0.65 },
      { freq: 728, amp: 0.08, dur: 0.45 },
    ];
    for (let i = 0; i < partials.length; i++) {
      const p = partials[i];
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(p.freq, t);
      osc.frequency.exponentialRampToValueAtTime(p.freq * 0.985, t + p.dur);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(p.amp, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + p.dur);

      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + p.dur + 0.03);
    }

    this.playCoinJingle(5);
  }

  /**
   * 7. 彩蛋发现惊喜铃（递增音高糖果铃铛琶音）
   */
  public playEasterEggFound(foundCount = 1): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const semitoneLift = Math.min(7, Math.max(0, foundCount - 1));
    const liftMult = Math.pow(2, semitoneLift / 12);
    const notes = [587.33, 739.99, 880.0, 1174.66];

    for (let i = 0; i < notes.length; i++) {
      const start = t + i * 0.052;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(notes[i] * liftMult, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.2, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.3);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.32);
    }
  }

  /**
   * 按彩蛋 ID 一键播放对应整活喜剧音效（可选附带首次发现惊喜铃）
   */
  public playEasterEggSfx(
    eggId: EasterEggId,
    isFirstDiscovery = false,
    foundCount = 1
  ): void {
    switch (eggId) {
      case 'egg_do_not_press':
        this.playFunnyAlarm();
        break;
      case 'egg_dj_yeti':
        this.playDiscoDjDrop();
        break;
      case 'egg_giant_duck':
        this.playGiantDuckQuack();
        break;
      case 'egg_chimney_cannon':
        this.playCannonLaunchWhistle();
        break;
      case 'egg_banana_slip':
        this.playBounceBoing();
        this.playCoinJingle(3);
        break;
      case 'egg_ufo_abduct':
        this.playUfoWeirdBeam();
        break;
      case 'egg_fortune_gong':
        this.playFortuneGong();
        break;
      case 'egg_developer_bench':
        this.playQuestClaim();
        break;
    }

    if (isFirstDiscovery) {
      this.playEasterEggFound(foundCount);
    }
  }

  public playNewPetFanfare(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    for (let i = 0; i < notes.length; i++) {
      const start = t + i * 0.07;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(notes[i], start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.2, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.3);
    }
  }

  public playSprintWhoosh(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;

    if (this.noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(420, t);
      filter.frequency.exponentialRampToValueAtTime(1900, t + 0.22);
      filter.Q.setValueAtTime(1.8, t);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.22, t + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);
      noise.start(t);
      noise.stop(t + 0.27);
    }
  }

  /**
   * V6.6 长按保龄球蓄力上升音（随 chargePct 0..1 节流升调）
   */
  public playDashChargeRise(chargePct = 0.5): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    if (t - this.lastDashChargeSoundAt < 0.09) return;
    this.lastDashChargeSoundAt = t;

    const clamped = clamp01(chargePct);
    const freq = 260 + clamped * 520;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = clamped >= 0.95 ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.18, t + 0.07);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(clamped >= 0.95 ? 0.16 : 0.1, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.085);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.095);
  }

  /**
   * V6.6 保龄球猛冲 STRIKE! 清脆连击音
   */
  public playBowlingStrike(strikeCount = 1): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;

    const thump = this.ctx.createOscillator();
    const tGain = this.ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(190, t);
    thump.frequency.exponentialRampToValueAtTime(52, t + 0.16);
    tGain.gain.setValueAtTime(0.36, t);
    tGain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    thump.connect(tGain);
    tGain.connect(this.sfxGain);
    thump.start(t);
    thump.stop(t + 0.19);

    const chord =
      strikeCount >= 3
        ? [659.25, 830.61, 987.77, 1318.51, 1661.22]
        : [587.33, 739.99, 880.0, 1174.66];
    for (let i = 0; i < chord.length; i++) {
      const start = t + i * 0.032;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(chord[i], start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.18, start + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.24);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.26);
    }
  }

  /**
   * V6.6 逃跑神秘金蛋滑稽摔倒音效
   */
  public playEggTripBoing(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(480, t);
    osc.frequency.exponentialRampToValueAtTime(160, t + 0.11);
    osc.frequency.exponentialRampToValueAtTime(340, t + 0.21);
    osc.frequency.exponentialRampToValueAtTime(220, t + 0.3);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.24, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.34);
  }

  /**
   * V6.6 59m 黄金靶盘砸奖 + 0.6s 神秘金蛋破壳欢呼音
   */
  public playTargetPadSmashAndEggCrack(hasEgg = true, isRare = false): void {
    this.playPinataBoom(hasEgg ? 10 : 6);
    if (!hasEgg) return;
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;

    const t = this.ctx.currentTime + 0.58;
    const crack = this.ctx.createOscillator();
    const cGain = this.ctx.createGain();
    crack.type = 'triangle';
    crack.frequency.setValueAtTime(920, t);
    crack.frequency.exponentialRampToValueAtTime(320, t + 0.06);
    cGain.gain.setValueAtTime(0.28, t);
    cGain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    crack.connect(cGain);
    cGain.connect(this.sfxGain);
    crack.start(t);
    crack.stop(t + 0.09);

    const fanfare = isRare
      ? [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98]
      : [523.25, 659.25, 783.99, 1046.5];
    for (let i = 0; i < fanfare.length; i++) {
      const start = t + 0.05 + i * 0.048;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = i % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(fanfare[i], start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.18, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.3);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.32);
    }
  }

  /**
   * V6.6 10 秒神庙跑酷道具拾取清脆音效
   */
  public playPowerUpPickup(powerUpId?: TrackPowerUpId): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const notes =
      powerUpId === 'turbo_rocket'
        ? [523.25, 783.99, 1046.5, 1567.98]
        : powerUpId === 'golden_fever'
          ? [587.33, 739.99, 880.0, 1174.66]
          : [440.0, 554.37, 659.25, 880.0];
    for (let i = 0; i < notes.length; i++) {
      const start = t + i * 0.04;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(notes[i], start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.2, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.24);
    }
  }

  public playBounceBoing(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, t);
    osc.frequency.exponentialRampToValueAtTime(540, t + 0.14);
    osc.frequency.exponentialRampToValueAtTime(320, t + 0.32);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.3, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.35);
  }

  public playBossHit(isDefeat = false): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;

    const punch = this.ctx.createOscillator();
    const pGain = this.ctx.createGain();
    punch.type = 'sawtooth';
    punch.frequency.setValueAtTime(isDefeat ? 160 : 120, t);
    punch.frequency.exponentialRampToValueAtTime(34, t + (isDefeat ? 0.45 : 0.16));

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(600, t);

    pGain.gain.setValueAtTime(isDefeat ? 0.48 : 0.3, t);
    pGain.gain.exponentialRampToValueAtTime(0.001, t + (isDefeat ? 0.48 : 0.18));

    punch.connect(filter);
    filter.connect(pGain);
    pGain.connect(this.sfxGain);
    punch.start(t);
    punch.stop(t + (isDefeat ? 0.5 : 0.2));

    if (isDefeat) {
      this.playPinataBoom(12);
      this.playSleighBells();
    }
  }

  public playUiClick(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, t);
    osc.frequency.exponentialRampToValueAtTime(880, t + 0.04);
    gain.gain.setValueAtTime(0.14, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.055);
  }

  public playErrorBuzz(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, t);
    osc.frequency.setValueAtTime(175, t + 0.07);
    gain.gain.setValueAtTime(0.16, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.17);
  }

  // ============================================================================
  // 4 世界轻快不吵人的圣诞/跨年节日程序化 BGM 循环
  // ============================================================================

  public startBgm(): void {
    this.bgmWanted = true;
    if (this.disposed) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;
    if (this.bgmTimer) return;

    this.bgmNextNoteTime = ctx.currentTime + 0.08;
    this.bgmTimer = setInterval(() => {
      this.scheduleBgmLookahead();
    }, 80);
  }

  public stopBgm(): void {
    this.bgmWanted = false;
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private scheduleBgmLookahead(): void {
    if (this.disposed || !this.ctx || !this.bgmGain || this.ctx.state !== 'running') {
      return;
    }

    const pattern = WORLD_BGM_PATTERNS[this.currentWorld] ?? WORLD_BGM_PATTERNS.w1;
    const stepDuration = pattern.stepDuration;
    const lookahead = 0.22;

    if (this.bgmNextNoteTime < this.ctx.currentTime - 0.5) {
      this.bgmNextNoteTime = this.ctx.currentTime + 0.05;
    }

    while (this.bgmNextNoteTime < this.ctx.currentTime + lookahead) {
      if (!this.muted && this.bgmVolume > 0.001) {
        this.scheduleBgmStep(this.bgmStep, this.bgmNextNoteTime, pattern);
      }
      this.bgmNextNoteTime += stepDuration;
      this.bgmStep = (this.bgmStep + 1) % pattern.melody.length;
    }
  }

  private scheduleBgmStep(step: number, time: number, pattern: WorldBgmPattern): void {
    if (!this.ctx || !this.bgmGain) return;

    const melodyMidi = pattern.melody[step];
    const bassMidi = pattern.bass[step];
    const stepDuration = pattern.stepDuration;

    if (melodyMidi > 0) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const freq = midiToFreq(melodyMidi);

      osc.type = pattern.waveform;
      if (this.currentWorld === 'w2') {
        osc.frequency.setValueAtTime(freq * 1.008, time);
        osc.frequency.exponentialRampToValueAtTime(freq, time + 0.03);
      } else {
        osc.frequency.setValueAtTime(freq, time);
      }

      const decay = this.currentWorld === 'w2' ? stepDuration * 0.85 : stepDuration * 1.25;
      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(0.24, time + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, time + decay);

      osc.connect(gain);
      gain.connect(this.bgmGain);
      osc.start(time);
      osc.stop(time + decay + 0.02);
    }

    if (bassMidi > 0) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(midiToFreq(bassMidi), time);
      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(0.22, time + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, time + stepDuration * 2.3);

      osc.connect(gain);
      gain.connect(this.bgmGain);
      osc.start(time);
      osc.stop(time + stepDuration * 2.4);
    }

    if (step % 2 === 1) {
      const bell = this.ctx.createOscillator();
      const bGain = this.ctx.createGain();
      bell.type = 'sine';
      bell.frequency.setValueAtTime(step % 4 === 3 ? pattern.bellFreqA : pattern.bellFreqB, time);
      bGain.gain.setValueAtTime(0.001, time);
      bGain.gain.linearRampToValueAtTime(0.032, time + 0.005);
      bGain.gain.exponentialRampToValueAtTime(0.001, time + 0.075);
      bell.connect(bGain);
      bGain.connect(this.bgmGain);
      bell.start(time);
      bell.stop(time + 0.085);
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stopBgm();
    this.detachAutoUnlock();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.masterGain = null;
    this.sfxGain = null;
    this.bgmGain = null;
    this.noiseBuffer = null;
  }
}
