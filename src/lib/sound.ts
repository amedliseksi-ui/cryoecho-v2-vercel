/**
 * CryoEcho v2 Local Audible Sound Bank (Web Audio API)
 *
 * Honest scope: These cues are designed strictly for local / nearby human-ear
 * alerting and UI feedback. They are NOT cellular, radio, or satellite transmissions.
 */

class SoundCueBank {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private whistleTimer: number | null = null;
  private whistleActive = false;
  private volume = 0.65;
  private muted = false;

  private ensure() {
    if (typeof window === "undefined") return null;
    if (!this.ctx || !this.master) {
      const w = window as unknown as { webkitAudioContext?: typeof AudioContext };
      const AC = window.AudioContext ?? w.webkitAudioContext;
      if (!AC) return null;
      const ctx = new AC();
      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : this.volume;
      master.connect(ctx.destination);
      this.ctx = ctx;
      this.master = master;
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    this.master.gain.setValueAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime);
    return { ctx: this.ctx, master: this.master };
  }

  setVolume(val: number) {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.master && this.ctx) {
      this.master.gain.setValueAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime);
    }
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setValueAtTime(muted ? 0 : this.volume, this.ctx.currentTime);
    }
    if (muted) this.stopWhistle();
  }

  isWhistling() {
    return this.whistleActive;
  }

  /** Crisp two-tone confirmation chime for pairing, saving, or queuing actions */
  playConfirm() {
    const audio = this.ensure();
    if (!audio || this.muted) return;
    const { ctx, master } = audio;
    const notes = [587.33, 880]; // D5 -> A5
    notes.forEach((freq, i) => {
      const t = ctx.currentTime + i * 0.09;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.28, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      g.connect(master);

      const o = ctx.createOscillator();
      o.type = "sine";
      o.frequency.setValueAtTime(freq, t);
      o.connect(g);
      o.start(t);
      o.stop(t + 0.26);
    });
  }

  /** Distinct double radar-like alert when a paired device sends a ping or update */
  playIncomingPing() {
    const audio = this.ensure();
    if (!audio || this.muted) return;
    const { ctx, master } = audio;
    [1046.5, 1318.5].forEach((freq, i) => {
      const t = ctx.currentTime + i * 0.14;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.24, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      g.connect(master);

      const o = ctx.createOscillator();
      o.type = "triangle";
      o.frequency.setValueAtTime(freq, t);
      o.connect(g);
      o.start(t);
      o.stop(t + 0.32);
    });
  }

  /** Short warning tone when entering Storm / Weak Signal or queuing offline SOS */
  playQueueTone() {
    const audio = this.ensure();
    if (!audio || this.muted) return;
    const { ctx, master } = audio;
    const t = ctx.currentTime;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.22, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    g.connect(master);

    const o = ctx.createOscillator();
    o.type = "triangle";
    o.frequency.setValueAtTime(494, t);
    o.frequency.exponentialRampToValueAtTime(370, t + 0.26);
    o.connect(g);
    o.start(t);
    o.stop(t + 0.28);
  }

  /** Single piercing 3-tone emergency whistle burst (2.8–3.2 kHz dual peak) */
  private fireWhistleBlast(durationMs = 550) {
    const audio = this.ensure();
    if (!audio || this.muted) return;
    const { ctx, master } = audio;
    const t = ctx.currentTime + 0.01;
    const dur = durationMs / 1000;

    // Classic rescue pea-whistle dual frequencies
    [2820, 3150].forEach((f, idx) => {
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(idx === 0 ? 0.35 : 0.24, t + 0.025);
      g.gain.setValueAtTime(idx === 0 ? 0.35 : 0.24, t + dur - 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      g.connect(master);

      const o = ctx.createOscillator();
      o.type = "triangle";
      o.frequency.setValueAtTime(f, t);
      o.frequency.linearRampToValueAtTime(f + 65, t + dur * 0.5);
      o.frequency.linearRampToValueAtTime(f, t + dur);
      o.connect(g);
      o.start(t);
      o.stop(t + dur + 0.02);
    });
  }

  /** Repeating SOS distress whistle beacon (3 quick blasts every 3.8s) */
  startWhistle(onStateChange?: (active: boolean) => void) {
    this.stopWhistle();
    if (this.muted) return;
    this.whistleActive = true;
    onStateChange?.(true);

    const runCycle = () => {
      if (!this.whistleActive) return;
      // 3-short-blast alpine distress pattern (International Alpine Distress)
      this.fireWhistleBlast(280);
      window.setTimeout(() => {
        if (this.whistleActive) this.fireWhistleBlast(280);
      }, 420);
      window.setTimeout(() => {
        if (this.whistleActive) this.fireWhistleBlast(280);
      }, 840);
      this.whistleTimer = window.setTimeout(runCycle, 3400);
    };
    runCycle();
  }

  stopWhistle(onStateChange?: (active: boolean) => void) {
    if (this.whistleTimer !== null) {
      window.clearTimeout(this.whistleTimer);
      this.whistleTimer = null;
    }
    this.whistleActive = false;
    onStateChange?.(false);
  }
}

export const soundBank = new SoundCueBank();
