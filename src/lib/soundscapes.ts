import type { SoundscapeMode } from "../types";

// Pure Web Audio API ambient soundscape engine (0 audio files, 0 API calls)
class SoundscapeEngine {
  private ctx: AudioContext | null = null;
  private sourceNode: AudioBufferSourceNode | null = null;
  private gainNode: GainNode | null = null;
  private filterNodes: AudioNode[] = [];
  private lfoNode: OscillatorNode | null = null;
  private lfoGain: GainNode | null = null;
  private currentMode: SoundscapeMode = "off";
  private volume = 0.45;
  private stopTimer: number | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    if (!this.ctx) {
      this.ctx = new Ctx();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  private buildPinkNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const bufferSize = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(2, bufferSize, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      let b4 = 0;
      let b5 = 0;
      let b6 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.055;
        b6 = white * 0.115926;
      }
    }
    return buffer;
  }

  private buildBrownNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const bufferSize = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(2, bufferSize, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i];
        data[i] *= 0.85;
      }
    }
    return buffer;
  }

  private teardownNodes() {
    if (this.sourceNode) {
      try {
        this.sourceNode.stop();
        this.sourceNode.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
      this.sourceNode = null;
    }
    if (this.lfoNode) {
      try {
        this.lfoNode.stop();
        this.lfoNode.disconnect();
      } catch {
        // Ignore
      }
      this.lfoNode = null;
    }
    if (this.lfoGain) {
      try {
        this.lfoGain.disconnect();
      } catch {
        // Ignore
      }
      this.lfoGain = null;
    }
    for (const node of this.filterNodes) {
      try {
        node.disconnect();
      } catch {
        // Ignore
      }
    }
    this.filterNodes = [];
    if (this.gainNode) {
      try {
        this.gainNode.disconnect();
      } catch {
        // Ignore
      }
      this.gainNode = null;
    }
  }

  start(mode: SoundscapeMode, volume = this.volume) {
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.stopTimer) {
      window.clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }

    if (mode === "off") {
      this.stop();
      return;
    }

    if (this.currentMode === mode && this.sourceNode && this.gainNode && this.ctx) {
      this.setVolume(this.volume);
      return;
    }

    this.teardownNodes();
    const ctx = this.ensureContext();
    if (!ctx) return;

    const buffer =
      mode === "rain" ? this.buildPinkNoiseBuffer(ctx) : this.buildBrownNoiseBuffer(ctx);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const masterGain = ctx.createGain();
    const targetGain = mode === "rain" ? this.volume * 0.6 : this.volume * 0.72;
    masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    masterGain.gain.exponentialRampToValueAtTime(
      Math.max(0.0001, targetGain),
      ctx.currentTime + 0.35,
    );

    if (mode === "rain") {
      // Soft window rain: gentle highpass to remove rumble + modulated lowpass for subtle breeze
      const highpass = ctx.createBiquadFilter();
      highpass.type = "highpass";
      highpass.frequency.setValueAtTime(220, ctx.currentTime);

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = "lowpass";
      lowpass.frequency.setValueAtTime(2600, ctx.currentTime);
      lowpass.Q.setValueAtTime(0.45, ctx.currentTime);

      const lfo = ctx.createOscillator();
      lfo.type = "sine";
      lfo.frequency.setValueAtTime(0.11, ctx.currentTime);
      const lfoGain = ctx.createGain();
      lfoGain.gain.setValueAtTime(520, ctx.currentTime);
      lfo.connect(lfoGain);
      lfoGain.connect(lowpass.frequency);
      lfo.start();

      source.connect(highpass);
      highpass.connect(lowpass);
      lowpass.connect(masterGain);

      this.filterNodes = [highpass, lowpass];
      this.lfoNode = lfo;
      this.lfoGain = lfoGain;
    } else {
      // Warm brown noise: smooth low-pass filter for cocoon-like focus
      const lowpass = ctx.createBiquadFilter();
      lowpass.type = "lowpass";
      lowpass.frequency.setValueAtTime(340, ctx.currentTime);
      lowpass.Q.setValueAtTime(0.6, ctx.currentTime);

      source.connect(lowpass);
      lowpass.connect(masterGain);
      this.filterNodes = [lowpass];
    }

    masterGain.connect(ctx.destination);
    source.start();

    this.sourceNode = source;
    this.gainNode = masterGain;
    this.currentMode = mode;
  }

  setVolume(volume: number) {
    this.volume = Math.max(0, Math.min(1, volume));
    if (!this.ctx || !this.gainNode || this.currentMode === "off") return;
    const targetGain = this.currentMode === "rain" ? this.volume * 0.6 : this.volume * 0.72;
    this.gainNode.gain.setTargetAtTime(Math.max(0.0001, targetGain), this.ctx.currentTime, 0.08);
  }

  stop() {
    if (!this.ctx || !this.gainNode) {
      this.teardownNodes();
      this.currentMode = "off";
      return;
    }
    const now = this.ctx.currentTime;
    try {
      this.gainNode.gain.cancelScheduledValues(now);
      this.gainNode.gain.setValueAtTime(Math.max(0.0001, this.gainNode.gain.value), now);
      this.gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
    } catch {
      // Ignore
    }
    this.currentMode = "off";
    this.stopTimer = window.setTimeout(() => {
      this.teardownNodes();
      this.stopTimer = null;
    }, 280);
  }
}

export const soundscapeEngine = new SoundscapeEngine();
