/**
 * Zero-dependency Web Audio API synthesizer tailored for Cyber-Baroque metal,
 * flint-and-copper impacts, cathedral bells, and server-sanctum drone ambience.
 */
class ProceduralAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientStarted = false;
  private ambientGain: GainNode | null = null;
  private musicTimerId: number | null = null;
  private musicMode: 'nave' | 'boss' | 'silent' = 'silent';
  private musicStep = 0;
  private muted = false;

  unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.ratio.value = 6;
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72;
      this.masterGain.connect(compressor);
      compressor.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (!this.ambientStarted) {
      this.startAmbient();
    }
    if (this.musicTimerId === null) {
      this.startMusicLoop();
    }
  }

  setMusicMode(mode: 'nave' | 'boss' | 'silent'): void {
    if (this.musicMode !== mode) {
      this.musicMode = mode;
      this.musicStep = 0;
    }
  }

  private startMusicLoop(): void {
    // D Phrygian Dominant Spanish-baroque plucked arpeggio + boss liturgical pulse
    const naveScale = [146.83, 155.56, 185.0, 196.0, 220.0, 233.08, 293.66];
    const navePattern = [0, 2, 4, 3, 2, 1, 0, -1, 0, 4, 6, 4, 3, 2, 1, -1];
    const bossBass = [73.42, 73.42, 77.78, 73.42, 92.5, 87.31, 77.78, 73.42];
    const bossChoir = [220, 233.08, 293.66, 277.18, 293.66, 311.13, 277.18, 220];

    this.musicTimerId = window.setInterval(() => {
      if (!this.ctx || !this.masterGain || this.ctx.state !== 'running' || this.muted) {
        return;
      }
      if (this.musicMode === 'nave') {
        const idx = navePattern[this.musicStep % navePattern.length];
        if (idx >= 0) {
          this.playPluck(naveScale[idx], 0.055);
        }
        if (this.musicStep % 8 === 0) {
          this.playTone(73.42, 73.1, 1.4, 'triangle', 0.045);
        }
      } else if (this.musicMode === 'boss') {
        const s = this.musicStep % 8;
        this.playTone(bossBass[s], bossBass[s] * 0.99, 0.34, 'sawtooth', 0.052);
        if (s % 2 === 0) {
          this.playTone(bossChoir[s], bossChoir[s], 0.65, 'triangle', 0.036);
        }
      }
      this.musicStep = (this.musicStep + 1) % 64;
    }, 340);
  }

  private playPluck(freq: number, vol: number): void {
    if (!this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1450, t);
    filter.frequency.exponentialRampToValueAtTime(260, t + 0.55);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.62);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.64);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, this.ctx.currentTime, 0.03);
    }
  }

  private startAmbient(): void {
    if (!this.ctx || !this.masterGain || this.ambientStarted) return;
    this.ambientStarted = true;
    const now = this.ctx.currentTime;

    this.ambientGain = this.ctx.createGain();
    this.ambientGain.gain.setValueAtTime(0.001, now);
    this.ambientGain.gain.exponentialRampToValueAtTime(0.055, now + 1.8);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 210;

    this.ambientGain.connect(filter);
    filter.connect(this.masterGain);

    // Cathedral D1 + A1 fifth server-room drone
    [55, 82.41, 110].forEach((freq, idx) => {
      if (!this.ctx || !this.ambientGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = idx === 1 ? 'triangle' : 'sawtooth';
      osc.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.value = idx === 0 ? 0.5 : 0.22;
      osc.connect(g);
      g.connect(this.ambientGain);
      osc.start(now);
    });
  }

  private createNoiseBuffer(durationSec: number): AudioBuffer | null {
    if (!this.ctx) return null;
    const length = Math.max(1, Math.floor(this.ctx.sampleRate * durationSec));
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType,
    volume: number,
    delaySec = 0
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime + delaySec;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + durationSec);
    gain.gain.setValueAtTime(Math.max(0.001, volume), t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + durationSec);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + durationSec + 0.02);
  }

  private playFilteredNoise(
    durationSec: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    q: number,
    volume: number
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const buf = this.createNoiseBuffer(durationSec);
    if (!buf) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(freqStart, t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t + durationSec);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(t);
  }

  playSlash(comboStep: 1 | 2 | 3): void {
    this.unlock();
    const jitter = 0.94 + Math.random() * 0.12;
    const base = comboStep === 3 ? 620 : comboStep === 2 ? 980 : 1220;
    this.playFilteredNoise(
      comboStep === 3 ? 0.19 : 0.12,
      'bandpass',
      base * jitter,
      240 * jitter,
      2.2,
      comboStep === 3 ? 0.34 : 0.24
    );
    this.playTone(
      (comboStep === 3 ? 190 : 280) * jitter,
      85,
      comboStep === 3 ? 0.16 : 0.09,
      'triangle',
      0.16
    );
  }

  playHit(heavy = false): void {
    this.unlock();
    const jitter = 0.92 + Math.random() * 0.16;
    this.playTone(135 * jitter, 38, heavy ? 0.18 : 0.11, 'sine', heavy ? 0.42 : 0.28);
    this.playFilteredNoise(
      heavy ? 0.16 : 0.09,
      'bandpass',
      (heavy ? 1800 : 2400) * jitter,
      450,
      1.4,
      heavy ? 0.34 : 0.22
    );
    if (heavy) {
      this.playTone(540 * jitter, 240, 0.2, 'sawtooth', 0.12);
    }
  }

  playParry(): void {
    this.unlock();
    // Sharp metallic bronze-on-iron bell ring + punch
    this.playTone(1480, 1420, 0.42, 'sine', 0.32);
    this.playTone(2340, 2290, 0.36, 'triangle', 0.24);
    this.playTone(3580, 3410, 0.28, 'sine', 0.16);
    this.playTone(165, 48, 0.16, 'sine', 0.38);
    this.playFilteredNoise(0.11, 'highpass', 3200, 1200, 1.2, 0.26);
  }

  playRiposte(): void {
    this.unlock();
    this.playTone(110, 34, 0.35, 'sawtooth', 0.38);
    this.playTone(880, 440, 0.42, 'triangle', 0.25);
    this.playTone(1320, 1310, 0.55, 'sine', 0.2);
    this.playFilteredNoise(0.24, 'bandpass', 2200, 320, 1.5, 0.38);
  }

  playJump(): void {
    this.unlock();
    this.playFilteredNoise(0.08, 'lowpass', 720, 260, 1.0, 0.14);
    this.playTone(130, 220, 0.08, 'triangle', 0.09);
  }

  playLand(): void {
    this.unlock();
    this.playTone(95, 36, 0.09, 'sine', 0.16);
    this.playFilteredNoise(0.06, 'lowpass', 520, 180, 1.2, 0.11);
  }

  playSlide(): void {
    this.unlock();
    this.playFilteredNoise(0.22, 'bandpass', 1400, 380, 2.5, 0.2);
  }

  playHeal(): void {
    this.unlock();
    // Glass snap + steam hiss + liturgical chime
    this.playFilteredNoise(0.28, 'highpass', 2800, 1600, 1.8, 0.18);
    this.playTone(587.33, 587.33, 0.45, 'sine', 0.2, 0.04);
    this.playTone(880, 880, 0.5, 'triangle', 0.16, 0.1);
  }

  playPrayer(): void {
    this.unlock();
    // Sacred data-lightning fifth chord
    this.playTone(146.83, 146.83, 0.55, 'sawtooth', 0.18);
    this.playTone(220, 220, 0.55, 'sawtooth', 0.16);
    this.playTone(440, 880, 0.38, 'square', 0.12);
    this.playFilteredNoise(0.32, 'bandpass', 3200, 900, 2.0, 0.24);
  }

  playShrine(): void {
    this.unlock();
    this.playTone(220, 218, 0.9, 'sine', 0.22);
    this.playTone(329.63, 329.63, 0.85, 'triangle', 0.16, 0.08);
    this.playTone(440, 440, 0.95, 'sine', 0.18, 0.16);
  }

  playEnemyTelegraph(unblockable: boolean): void {
    this.unlock();
    if (unblockable) {
      this.playTone(260, 180, 0.22, 'sawtooth', 0.18);
      this.playTone(520, 360, 0.18, 'square', 0.1);
    } else {
      this.playTone(1180, 1760, 0.16, 'sine', 0.16);
    }
  }

  playPlayerHurt(): void {
    this.unlock();
    this.playTone(140, 45, 0.22, 'sawtooth', 0.34);
    this.playFilteredNoise(0.18, 'lowpass', 1100, 260, 1.0, 0.28);
  }

  playRelicPickup(): void {
    this.unlock();
    this.playTone(440, 440, 0.55, 'sine', 0.22);
    this.playTone(659.25, 659.25, 0.65, 'triangle', 0.18, 0.09);
    this.playTone(880, 880, 0.8, 'sine', 0.2, 0.18);
  }

  playBossPhase(): void {
    this.unlock();
    this.playTone(73.42, 55, 0.9, 'sawtooth', 0.32);
    this.playTone(110, 82.41, 0.85, 'sawtooth', 0.26, 0.06);
    this.playTone(293.66, 220, 0.7, 'triangle', 0.18, 0.12);
    this.playFilteredNoise(0.55, 'bandpass', 1600, 320, 1.4, 0.28);
  }

  playBossLaser(): void {
    this.unlock();
    this.playTone(480, 190, 0.45, 'sawtooth', 0.22);
    this.playTone(960, 320, 0.4, 'square', 0.14);
    this.playFilteredNoise(0.42, 'bandpass', 2600, 700, 2.0, 0.22);
  }

  playMoltenDrip(): void {
    this.unlock();
    this.playTone(620, 210, 0.14, 'sine', 0.14);
    this.playFilteredNoise(0.12, 'bandpass', 1800, 650, 2.2, 0.12);
  }

  playBossDefeated(): void {
    this.unlock();
    // Solemn cathedral organ chord + long bell toll
    this.playTone(110, 108, 1.8, 'sawtooth', 0.22);
    this.playTone(164.81, 164, 1.8, 'triangle', 0.18, 0.05);
    this.playTone(220, 219, 1.9, 'sine', 0.25, 0.1);
    this.playTone(440, 438, 2.1, 'sine', 0.2, 0.18);
    this.playTone(659.25, 655, 1.7, 'triangle', 0.14, 0.28);
    this.playFilteredNoise(0.75, 'lowpass', 1400, 180, 1.0, 0.32);
  }

  playExecution(): void {
    this.unlock();
    this.playTone(92.5, 36, 0.45, 'sawtooth', 0.36);
    this.playTone(1320, 1280, 0.52, 'sine', 0.24, 0.02);
    this.playTone(659.25, 440, 0.38, 'triangle', 0.2, 0.06);
    this.playFilteredNoise(0.28, 'bandpass', 2400, 380, 1.6, 0.36);
  }
}

export const proceduralAudio = new ProceduralAudioEngine();
