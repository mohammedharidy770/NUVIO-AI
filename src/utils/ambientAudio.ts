export type SoundscapeId = 'off' | 'rain' | 'brown' | 'drone';

class FocusAmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private cleanupNodes: Array<() => void> = [];
  private activeId: SoundscapeId = 'off';

  start(id: SoundscapeId, volume = 0.25) {
    this.stop();
    if (id === 'off') return;
    if (typeof window === 'undefined') return;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.001, ctx.currentTime);
    master.gain.exponentialRampToValueAtTime(Math.max(0.01, Math.min(0.6, volume)), ctx.currentTime + 0.45);
    master.connect(ctx.destination);

    this.ctx = ctx;
    this.masterGain = master;
    this.activeId = id;

    if (id === 'rain' || id === 'brown') {
      const bufferSize = ctx.sampleRate * 3;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let lastOut = 0;

      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        if (id === 'brown') {
          output[i] = (lastOut + 0.02 * white) / 1.02;
          lastOut = output[i];
          output[i] *= 2.8;
        } else {
          // Soft pink-filtered rain texture
          lastOut = lastOut * 0.85 + white * 0.15;
          output[i] = lastOut * 1.6;
        }
      }

      const source = ctx.createBufferSource();
      source.buffer = noiseBuffer;
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = id === 'rain' ? 'bandpass' : 'lowpass';
      filter.frequency.value = id === 'rain' ? 1100 : 280;
      filter.Q.value = id === 'rain' ? 0.55 : 0.7;

      source.connect(filter);
      filter.connect(master);
      source.start();

      this.cleanupNodes.push(() => {
        try {
          source.stop();
          source.disconnect();
          filter.disconnect();
        } catch {
          // ignore
        }
      });
    } else if (id === 'drone') {
      // Warm harmonic 432Hz / fifth study pad
      const freqs = [110, 164.81, 220];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = idx === 0 ? 'sine' : 'triangle';
        osc.frequency.value = f;
        gain.gain.value = idx === 0 ? 0.25 : 0.08;

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 340;

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(master);
        osc.start();

        this.cleanupNodes.push(() => {
          try {
            osc.stop();
            osc.disconnect();
            gain.disconnect();
            filter.disconnect();
          } catch {
            // ignore
          }
        });
      });
    }
  }

  setVolume(volume: number) {
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(
        Math.max(0.005, Math.min(0.6, volume)),
        this.ctx.currentTime,
        0.08
      );
    }
  }

  stop() {
    for (const fn of this.cleanupNodes) fn();
    this.cleanupNodes = [];
    if (this.ctx) {
      try {
        void this.ctx.close();
      } catch {
        // ignore
      }
      this.ctx = null;
    }
    this.masterGain = null;
    this.activeId = 'off';
  }

  getActive(): SoundscapeId {
    return this.activeId;
  }
}

export const focusAudioEngine = new FocusAmbientAudioEngine();
