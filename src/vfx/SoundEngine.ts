import type { GameSettings, WorldId } from '../shared/types';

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
