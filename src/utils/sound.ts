class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  constructor() {
    try {
      this.muted = localStorage.getItem('selva_muted') === '1';
    } catch {
      this.muted = false;
    }
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      localStorage.setItem('selva_muted', this.muted ? '1' : '0');
    } catch {
      // ignore storage failure
    }
    return this.muted;
  }

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType = 'square',
    gainLevel = 0.08,
    delaySec = 0,
    endFreq?: number,
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const start = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), start + durationSec);
    }

    gain.gain.setValueAtTime(gainLevel, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + durationSec + 0.02);
  }

  playClick(): void {
    this.playTone(520, 0.055, 'square', 0.05, 0, 740);
  }

  playAttack(): void {
    this.playTone(340, 0.08, 'square', 0.08, 0, 680);
    this.playTone(540, 0.11, 'triangle', 0.08, 0.06, 880);
  }

  playSynergy(): void {
    this.playTone(523.25, 0.09, 'square', 0.07, 0);
    this.playTone(659.25, 0.09, 'square', 0.07, 0.08);
    this.playTone(783.99, 0.12, 'square', 0.08, 0.16);
    this.playTone(1046.5, 0.18, 'triangle', 0.09, 0.24);
  }

  playWrong(): void {
    this.playTone(210, 0.13, 'sawtooth', 0.07, 0, 120);
    this.playTone(150, 0.16, 'sawtooth', 0.06, 0.11, 95);
  }

  playTick(): void {
    this.playTone(760, 0.035, 'triangle', 0.035, 0);
  }

  playVictory(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.16, 'square', 0.07, idx * 0.11);
    });
  }

  playRankUp(): void {
    const notes = [440, 554.37, 659.25, 880, 1108.73, 1318.51];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.18, 'square', 0.075, idx * 0.09);
    });
  }
}

export const sound = new SoundEngine();
