export const RADIO_STATIONS = ['Ethio-Jazz FM', 'Tizita Gold', 'Merkato Beats'] as const;

export class AddisAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;
  private radioInterval: number | null = null;
  private radioStep = 0;

  public muted = false;
  public radioEnabled = true;
  public stationIndex = 0;
  private paused = true;

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.45;
      this.masterGain.connect(this.ctx.destination);
      this.setupLoops();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private setupLoops(): void {
    if (!this.ctx || !this.masterGain) return;

    // Engine continuous hum
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 55;
    const engineFilter = this.ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 240;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(engineFilter);
    engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);
    this.engineOsc.start();

    // Police siren continuous tone (modulated in update)
    this.sirenOsc = this.ctx.createOscillator();
    this.sirenOsc.type = 'triangle';
    this.sirenOsc.frequency.value = 620;
    this.sirenGain = this.ctx.createGain();
    this.sirenGain.gain.value = 0;
    this.sirenOsc.connect(this.sirenGain);
    this.sirenGain.connect(this.masterGain);
    this.sirenOsc.start();

    // Multi-channel Ethiopian Pentatonic Radio Sequencer
    // 0: Ethio-Jazz FM (D Tizita Minor), 1: Tizita Gold (C Ambassel), 2: Merkato Beats (A Anchihoye)
    const stationsBass = [
      [73.42, 73.42, 87.31, 82.41, 73.42, 110.0, 98.0, 87.31],
      [65.41, 65.41, 87.31, 98.0, 65.41, 103.83, 98.0, 87.31],
      [110.0, 110.0, 130.81, 110.0, 146.83, 130.81, 110.0, 164.81],
    ];
    const stationsLead = [
      [293.66, 349.23, 440.0, 466.16, 440.0, 349.23, 329.63, 293.66],
      [261.63, 277.18, 349.23, 392.0, 415.3, 392.0, 349.23, 261.63],
      [440.0, 466.16, 554.37, 659.25, 698.46, 659.25, 554.37, 440.0],
    ];
    this.radioInterval = window.setInterval(() => {
      if (!this.ctx || !this.masterGain || this.paused || this.muted || !this.radioEnabled) {
        return;
      }
      if (this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const st = this.stationIndex % RADIO_STATIONS.length;
      const step = this.radioStep % 8;
      this.radioStep++;

      const bassNotes = stationsBass[st];
      const leadNotes = stationsLead[st];

      // Bass pulse (faster syncopation on Merkato Beats)
      if (step % 2 === 0 || step === 7 || (st === 2 && step % 3 === 1)) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = st === 2 ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(bassNotes[step], now);
        g.gain.setValueAtTime(st === 2 ? 0.055 : 0.08, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.25);
      }

      // Vibraphone / Krar melody motif
      if (step === 0 || step === 2 || step === 3 || step === 5 || step === 6) {
        const vib = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        vib.type = st === 1 ? 'triangle' : 'sine';
        const oct = this.radioStep % 16 >= 8 ? 1.5 : 1.0;
        vib.frequency.setValueAtTime(leadNotes[step] * oct, now);
        g.gain.setValueAtTime(0.055, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + (st === 1 ? 0.44 : 0.34));
        vib.connect(g);
        g.connect(this.masterGain);
        vib.start(now);
        vib.stop(now + 0.46);
      }
    }, 265);
  }

  public getStationName(): string {
    return RADIO_STATIONS[this.stationIndex % RADIO_STATIONS.length];
  }

  public cycleRadio(): string {
    if (!this.radioEnabled) {
      this.radioEnabled = true;
      this.stationIndex = 0;
      return this.getStationName();
    }
    if (this.stationIndex < RADIO_STATIONS.length - 1) {
      this.stationIndex += 1;
      return this.getStationName();
    }
    this.radioEnabled = false;
    return 'Radio Off';
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused && this.ctx) {
      const now = this.ctx.currentTime;
      this.engineGain?.gain.setTargetAtTime(0, now, 0.04);
      this.sirenGain?.gain.setTargetAtTime(0, now, 0.04);
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.45, this.ctx.currentTime, 0.03);
    }
  }

  public updateLoops(
    inVehicle: boolean,
    speed: number,
    wantedStars: number,
    elapsed: number,
  ): void {
    if (!this.ctx || this.paused || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    if (this.engineOsc && this.engineGain) {
      if (inVehicle) {
        const pitch = 52 + Math.min(115, speed * 2.6);
        this.engineOsc.frequency.setTargetAtTime(pitch, now, 0.06);
        this.engineGain.gain.setTargetAtTime(0.05 + Math.min(0.07, speed * 0.002), now, 0.08);
      } else {
        this.engineGain.gain.setTargetAtTime(0, now, 0.06);
      }
    }

    if (this.sirenOsc && this.sirenGain) {
      if (wantedStars > 0) {
        const sweep = 580 + Math.sin(elapsed * 6.5) * 190;
        this.sirenOsc.frequency.setTargetAtTime(sweep, now, 0.03);
        this.sirenGain.gain.setTargetAtTime(0.028, now, 0.1);
      } else {
        this.sirenGain.gain.setTargetAtTime(0, now, 0.08);
      }
    }
  }

  public playPickup(kind: 'cash' | 'coffee' | 'vault'): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes =
      kind === 'coffee'
        ? [523.25, 659.25, 783.99]
        : kind === 'vault'
          ? [440, 587.33, 880]
          : [587.33, 880];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq * (0.97 + Math.random() * 0.06), now + idx * 0.055);
      g.gain.setValueAtTime(0.14, now + idx * 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.18);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.2);
    });
  }

  public playImpact(intensity: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const clamped = Math.min(1, Math.max(0.15, intensity));

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110 * (0.9 + Math.random() * 0.2), now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.18);
    g.gain.setValueAtTime(0.26 * clamped, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.23);
  }

  public playPulseBlast(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.16);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playHorn(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [0, 0.14].forEach((offset) => {
      if (!this.ctx || !this.masterGain) return;
      const o1 = this.ctx.createOscillator();
      const o2 = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o1.type = 'sawtooth';
      o2.type = 'triangle';
      o1.frequency.setValueAtTime(415, now + offset);
      o2.frequency.setValueAtTime(523, now + offset);
      g.gain.setValueAtTime(0.11, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.11);
      o1.connect(g);
      o2.connect(g);
      g.connect(this.masterGain);
      o1.start(now + offset);
      o2.start(now + offset);
      o1.stop(now + offset + 0.12);
      o2.stop(now + offset + 0.12);
    });
  }

  public playDoorHijack(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.09);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playMissionFanfare(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [440, 523.25, 659.25, 880].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.09);
      g.gain.setValueAtTime(0.16, now + i * 0.09);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.35);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.37);
    });
  }

  public playBustedSting(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [220, 196, 164.81, 130.81].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + i * 0.13);
      g.gain.setValueAtTime(0.14, now + i * 0.13);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.13 + 0.32);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + i * 0.13);
      osc.stop(now + i * 0.13 + 0.34);
    });
  }

  public dispose(): void {
    if (this.radioInterval !== null) {
      clearInterval(this.radioInterval);
      this.radioInterval = null;
    }
    try {
      this.engineOsc?.stop();
      this.sirenOsc?.stop();
      this.ctx?.close();
    } catch {
      // Ignore audio teardown errors
    }
    this.ctx = null;
  }
}
