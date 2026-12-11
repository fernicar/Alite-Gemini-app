/**
 * Procedural Web Audio SFX & Cockpit Soundscape Engine for ALITE
 * Synthesizes retro-modern Elite/Alite sound effects, layered plasma thrusters,
 * stereo spatial combat cues, and dynamic space/station ambience with zero external files.
 */

export type LaserVariant = 'pulse' | 'beam' | 'military' | 'npc';
export type AmbienceMode = 'none' | 'space' | 'docked' | 'hyperspace';

export interface SpatialHint {
  /** Stereo pan from -1 (left/port) to +1 (right/starboard). */
  pan?: number;
  /** Distance attenuation multiplier from 0 to 1. */
  gain?: number;
}

interface ThrusterRig {
  subOsc: OscillatorNode;
  driveOsc: OscillatorNode;
  driveFilter: BiquadFilterNode;
  noiseSrc: AudioBufferSourceNode;
  noiseFilter: BiquadFilterNode;
  noiseGain: GainNode;
  masterGain: GainNode;
}

interface AmbienceRig {
  oscA: OscillatorNode;
  oscB: OscillatorNode;
  lfo: OscillatorNode;
  lfoGain: GainNode;
  noiseSrc: AudioBufferSourceNode;
  filter: BiquadFilterNode;
  gain: GainNode;
  mode: AmbienceMode;
}

class AudioService {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private uiBus: GainNode | null = null;
  private ambienceBus: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;

  private whiteNoiseBuffer: AudioBuffer | null = null;
  private brownNoiseBuffer: AudioBuffer | null = null;
  private softClipCurve: Float32Array<ArrayBuffer> | null = null;

  private masterVolume = 0.8;
  private sfxVolume = 0.85;
  private ambienceVolume = 0.45;

  private thrusterRig: ThrusterRig | null = null;
  private thrusterWanted = false;
  private lastThrust = 0;

  private ambienceRig: AmbienceRig | null = null;
  private desiredAmbienceMode: AmbienceMode = 'none';

  private cooldownTimestamps = new Map<string, number>();
  private unlockBound = false;

  constructor() {
    this.bindGestureUnlock();
  }

  private bindGestureUnlock(): void {
    if (this.unlockBound || typeof window === 'undefined') return;
    this.unlockBound = true;

    const unlock = () => {
      if (!this.ctx) {
        this.ensureContext();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume().then(() => {
          if (this.thrusterWanted && !this.thrusterRig) {
            this.buildThrusterRig();
          }
          if (this.desiredAmbienceMode !== 'none' && !this.ambienceRig) {
            this.applyAmbienceMode(this.desiredAmbienceMode);
          }
        });
      }
    };

    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      try {
        const ctx = new AudioCtx();
        this.ctx = ctx;

        // Master broadcast compressor/limiter to prevent clipping during hectic dogfights
        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.setValueAtTime(-14, ctx.currentTime);
        compressor.knee.setValueAtTime(18, ctx.currentTime);
        compressor.ratio.setValueAtTime(6, ctx.currentTime);
        compressor.attack.setValueAtTime(0.004, ctx.currentTime);
        compressor.release.setValueAtTime(0.18, ctx.currentTime);

        const masterGain = ctx.createGain();
        const sfxBus = ctx.createGain();
        const uiBus = ctx.createGain();
        const ambienceBus = ctx.createGain();
        const reverbSend = ctx.createGain();
        reverbSend.gain.setValueAtTime(0.22, ctx.currentTime);

        // Short metallic starship hull stereo impulse response for depth
        const convolver = ctx.createConvolver();
        convolver.buffer = this.createCockpitImpulse(ctx, 0.42, 2.8);

        sfxBus.connect(masterGain);
        uiBus.connect(masterGain);
        ambienceBus.connect(masterGain);
        reverbSend.connect(convolver);
        convolver.connect(masterGain);

        masterGain.connect(compressor);
        compressor.connect(ctx.destination);

        this.compressor = compressor;
        this.masterGain = masterGain;
        this.sfxBus = sfxBus;
        this.uiBus = uiBus;
        this.ambienceBus = ambienceBus;
        this.reverbSend = reverbSend;

        this.whiteNoiseBuffer = this.createWhiteNoiseBuffer(ctx, 2.0);
        this.brownNoiseBuffer = this.createBrownNoiseBuffer(ctx, 2.5);
        this.softClipCurve = this.createSoftClipCurve(2.4);

        this.syncBusVolumes();
      } catch {
        return null;
      }
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    return this.ctx;
  }

  private createWhiteNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private createBrownNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      data[i] = Math.max(-1, Math.min(1, last * 3.6));
    }
    return buffer;
  }

  private createCockpitImpulse(ctx: AudioContext, duration: number, decay: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const env = Math.pow(1 - t, decay);
        data[i] = (Math.random() * 2 - 1) * env * 0.45;
      }
    }
    return buffer;
  }

  private createSoftClipCurve(amount: number): Float32Array<ArrayBuffer> {
    const samples = 512;
    const curve = new Float32Array(new ArrayBuffer(samples * 4));
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = Math.tanh(x * amount);
    }
    return curve;
  }

  private canTrigger(key: string, minIntervalMs: number): boolean {
    const now = performance.now();
    const prev = this.cooldownTimestamps.get(key) ?? 0;
    if (now - prev < minIntervalMs) return false;
    this.cooldownTimestamps.set(key, now);
    return true;
  }

  private syncBusVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.sfxBus || !this.uiBus || !this.ambienceBus) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.masterVolume, now, 0.02);
    this.sfxBus.gain.setTargetAtTime(this.sfxVolume, now, 0.02);
    this.uiBus.gain.setTargetAtTime(this.sfxVolume * 0.88, now, 0.02);
    this.ambienceBus.gain.setTargetAtTime(this.ambienceVolume, now, 0.06);
  }

  /** Legacy single-multiplier setter kept for backward compatibility. */
  public setVolumeMultiplier(mult: number): void {
    const clamped = Math.max(0, Math.min(1, mult));
    this.sfxVolume = clamped;
    this.syncBusVolumes();
  }

  /** Granular mixer control used by SettingsService. */
  public setVolumes(master: number, sfx: number, ambience: number): void {
    this.masterVolume = Math.max(0, Math.min(1, master));
    this.sfxVolume = Math.max(0, Math.min(1, sfx));
    this.ambienceVolume = Math.max(0, Math.min(1, ambience));
    this.syncBusVolumes();
  }

  /** Route a node cleanly through optional stereo panner to target bus + optional reverb send. */
  private routeNode(
    ctx: AudioContext,
    source: AudioNode,
    bus: 'sfx' | 'ui',
    spatial?: SpatialHint,
    reverbAmount = 0
  ): void {
    const targetBus = bus === 'ui' ? this.uiBus : this.sfxBus;
    if (!targetBus) return;

    let out: AudioNode = source;
    if (spatial && typeof spatial.pan === 'number' && typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-1, Math.min(1, spatial.pan)), ctx.currentTime);
      source.connect(panner);
      out = panner;
    }

    out.connect(targetBus);

    if (reverbAmount > 0 && this.reverbSend) {
      const wet = ctx.createGain();
      wet.gain.setValueAtTime(reverbAmount, ctx.currentTime);
      out.connect(wet);
      wet.connect(this.reverbSend);
    }
  }

  /** Helper for shaped harmonic tone bursts. */
  private scheduleTone(
    ctx: AudioContext,
    bus: 'sfx' | 'ui',
    opts: {
      type: OscillatorType;
      freqStart: number;
      freqEnd?: number;
      startOffset?: number;
      duration: number;
      peakGain: number;
      attack?: number;
      filterFreq?: number;
      filterType?: BiquadFilterType;
      filterQ?: number;
      reverb?: number;
      spatial?: SpatialHint;
    }
  ): void {
    const start = ctx.currentTime + (opts.startOffset ?? 0);
    const attack = opts.attack ?? 0.004;
    const end = start + opts.duration;
    const distanceGain = opts.spatial?.gain ?? 1;
    const peak = Math.max(0.0005, opts.peakGain * distanceGain);

    const osc = ctx.createOscillator();
    osc.type = opts.type;
    osc.frequency.setValueAtTime(Math.max(20, opts.freqStart), start);
    if (opts.freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.freqEnd), end);
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(peak, start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);

    let chain: AudioNode = osc;
    if (opts.filterFreq) {
      const filter = ctx.createBiquadFilter();
      filter.type = opts.filterType ?? 'lowpass';
      filter.frequency.setValueAtTime(opts.filterFreq, start);
      if (opts.filterQ !== undefined) filter.Q.setValueAtTime(opts.filterQ, start);
      chain.connect(filter);
      chain = filter;
    }

    chain.connect(gain);
    this.routeNode(ctx, gain, bus, opts.spatial, opts.reverb ?? 0);

    osc.start(start);
    osc.stop(end + 0.02);
  }

  /** Helper for filtered noise bursts (impacts, thrusters, explosions, airlocks). */
  private scheduleNoise(
    ctx: AudioContext,
    bus: 'sfx' | 'ui',
    opts: {
      color?: 'white' | 'brown';
      startOffset?: number;
      duration: number;
      peakGain: number;
      attack?: number;
      filterType?: BiquadFilterType;
      freqStart: number;
      freqEnd?: number;
      q?: number;
      distort?: boolean;
      reverb?: number;
      spatial?: SpatialHint;
    }
  ): void {
    const buffer = opts.color === 'brown' ? this.brownNoiseBuffer : this.whiteNoiseBuffer;
    if (!buffer) return;

    const start = ctx.currentTime + (opts.startOffset ?? 0);
    const attack = opts.attack ?? 0.006;
    const end = start + opts.duration;
    const distanceGain = opts.spatial?.gain ?? 1;
    const peak = Math.max(0.0005, opts.peakGain * distanceGain);

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = opts.filterType ?? 'bandpass';
    filter.frequency.setValueAtTime(Math.max(30, opts.freqStart), start);
    if (opts.freqEnd !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(30, opts.freqEnd), end);
    }
    if (opts.q !== undefined) filter.Q.setValueAtTime(opts.q, start);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(peak, start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);

    let chain: AudioNode = src;
    chain.connect(filter);
    chain = filter;

    if (opts.distort && this.softClipCurve) {
      const shaper = ctx.createWaveShaper();
      shaper.curve = this.softClipCurve;
      chain.connect(shaper);
      chain = shaper;
    }

    chain.connect(gain);
    this.routeNode(ctx, gain, bus, opts.spatial, opts.reverb ?? 0);

    // Offset playback slightly so consecutive noise bursts don't phase-lock
    src.start(start, Math.random() * 0.8);
    src.stop(end + 0.02);
  }

  // =========================================================================
  // CONTINUOUS ENGINE THRUSTER SOUND (Multi-layer plasma reactor + jet noise)
  // =========================================================================

  private buildThrusterRig(): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus || this.thrusterRig || !this.brownNoiseBuffer) return;

    const now = ctx.currentTime;

    // 1. Sub-reactor harmonic hum
    const subOsc = ctx.createOscillator();
    subOsc.type = 'triangle';
    subOsc.frequency.setValueAtTime(52, now);

    // 2. Warm filtered plasma drive oscillator
    const driveOsc = ctx.createOscillator();
    driveOsc.type = 'sawtooth';
    driveOsc.frequency.setValueAtTime(104.5, now);

    const driveFilter = ctx.createBiquadFilter();
    driveFilter.type = 'lowpass';
    driveFilter.frequency.setValueAtTime(170, now);
    driveFilter.Q.setValueAtTime(2.0, now);

    // 3. Filtered noise jet wash (swells when thrusting)
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = this.brownNoiseBuffer;
    noiseSrc.loop = true;

    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.setValueAtTime(260, now);
    noiseFilter.Q.setValueAtTime(1.1, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.015, now);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.45, now);

    const driveGain = ctx.createGain();
    driveGain.gain.setValueAtTime(0.22, now);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, now);
    masterGain.gain.linearRampToValueAtTime(0.055, now + 0.2);

    subOsc.connect(subGain);
    subGain.connect(masterGain);

    driveOsc.connect(driveFilter);
    driveFilter.connect(driveGain);
    driveGain.connect(masterGain);

    noiseSrc.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(masterGain);

    masterGain.connect(this.sfxBus);

    subOsc.start(now);
    driveOsc.start(now);
    noiseSrc.start(now);

    this.thrusterRig = {
      subOsc,
      driveOsc,
      driveFilter,
      noiseSrc,
      noiseFilter,
      noiseGain,
      masterGain,
    };

    this.updateThrusterSound(this.lastThrust);
  }

  public startThrusterSound(): void {
    this.thrusterWanted = true;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;
    if (!this.thrusterRig) {
      this.buildThrusterRig();
    }
  }

  public stopThrusterSound(): void {
    this.thrusterWanted = false;
    this.lastThrust = 0;
    const rig = this.thrusterRig;
    const ctx = this.ctx;
    if (!rig || !ctx) {
      this.thrusterRig = null;
      return;
    }

    const now = ctx.currentTime;
    rig.masterGain.gain.cancelScheduledValues(now);
    rig.masterGain.gain.setValueAtTime(Math.max(0.0001, rig.masterGain.gain.value), now);
    rig.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.18);

    const stopAt = now + 0.22;
    try {
      rig.subOsc.stop(stopAt);
      rig.driveOsc.stop(stopAt);
      rig.noiseSrc.stop(stopAt);
    } catch {
      // Already stopped
    }
    this.thrusterRig = null;
  }

  public updateThrusterSound(thrust: number): void {
    this.lastThrust = thrust;
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    if (this.thrusterWanted && !this.thrusterRig) {
      this.buildThrusterRig();
    }
    const rig = this.thrusterRig;
    if (!rig) return;

    const now = ctx.currentTime;
    const clamped = Math.max(-1, Math.min(1, thrust));

    if (clamped > 0.05) {
      // Forward main plasma burn: smooth turbine rise + roaring filtered jet
      rig.subOsc.frequency.setTargetAtTime(54 + clamped * 44, now, 0.08);
      rig.driveOsc.frequency.setTargetAtTime(108 + clamped * 92, now, 0.08);
      rig.driveFilter.frequency.setTargetAtTime(220 + clamped * 520, now, 0.08);
      rig.noiseFilter.frequency.setTargetAtTime(340 + clamped * 680, now, 0.08);
      rig.noiseGain.gain.setTargetAtTime(0.05 + clamped * 0.24, now, 0.08);
      rig.masterGain.gain.setTargetAtTime(0.065 + clamped * 0.14, now, 0.08);
    } else if (clamped < -0.05) {
      // Retro-braking thrusters: deeper pitch + crisp mid-high gas hiss
      const mag = Math.abs(clamped);
      rig.subOsc.frequency.setTargetAtTime(44 + mag * 14, now, 0.07);
      rig.driveOsc.frequency.setTargetAtTime(86 + mag * 26, now, 0.07);
      rig.driveFilter.frequency.setTargetAtTime(180 + mag * 210, now, 0.07);
      rig.noiseFilter.frequency.setTargetAtTime(920 + mag * 460, now, 0.06);
      rig.noiseGain.gain.setTargetAtTime(0.07 + mag * 0.16, now, 0.06);
      rig.masterGain.gain.setTargetAtTime(0.06 + mag * 0.09, now, 0.07);
    } else {
      // Subtle cockpit reactor idle hum
      rig.subOsc.frequency.setTargetAtTime(50, now, 0.12);
      rig.driveOsc.frequency.setTargetAtTime(100.5, now, 0.12);
      rig.driveFilter.frequency.setTargetAtTime(155, now, 0.12);
      rig.noiseFilter.frequency.setTargetAtTime(220, now, 0.12);
      rig.noiseGain.gain.setTargetAtTime(0.012, now, 0.12);
      rig.masterGain.gain.setTargetAtTime(0.04, now, 0.12);
    }
  }

  // =========================================================================
  // CONTINUOUS AMBIENT SPACE / STATION SOUNDSCAPE
  // =========================================================================

  public setAmbienceMode(mode: AmbienceMode): void {
    this.desiredAmbienceMode = mode;
    if (!this.ctx || this.ctx.state !== 'running') return;
    this.applyAmbienceMode(mode);
  }

  private applyAmbienceMode(mode: AmbienceMode): void {
    const ctx = this.ctx;
    if (!ctx || !this.ambienceBus || !this.brownNoiseBuffer) return;

    if (mode === 'none') {
      if (this.ambienceRig) {
        const now = ctx.currentTime;
        const rig = this.ambienceRig;
        rig.gain.gain.setTargetAtTime(0.0001, now, 0.15);
        const stopAt = now + 0.6;
        try {
          rig.oscA.stop(stopAt);
          rig.oscB.stop(stopAt);
          rig.lfo.stop(stopAt);
          rig.noiseSrc.stop(stopAt);
        } catch {
          // Ignore
        }
        this.ambienceRig = null;
      }
      return;
    }

    if (!this.ambienceRig) {
      const now = ctx.currentTime;
      const oscA = ctx.createOscillator();
      const oscB = ctx.createOscillator();
      oscA.type = 'sine';
      oscB.type = 'triangle';

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.14, now);
      const lfoGain = ctx.createGain();
      lfoGain.gain.setValueAtTime(22, now);

      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = this.brownNoiseBuffer;
      noiseSrc.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(160, now);
      filter.Q.setValueAtTime(1.4, now);

      const noiseMix = ctx.createGain();
      noiseMix.gain.setValueAtTime(0.28, now);

      const oscBMix = ctx.createGain();
      oscBMix.gain.setValueAtTime(0.35, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);

      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);

      oscA.connect(filter);
      oscB.connect(oscBMix);
      oscBMix.connect(filter);
      noiseSrc.connect(noiseMix);
      noiseMix.connect(filter);

      filter.connect(gain);
      gain.connect(this.ambienceBus);

      oscA.start(now);
      oscB.start(now);
      lfo.start(now);
      noiseSrc.start(now);

      this.ambienceRig = { oscA, oscB, lfo, lfoGain, noiseSrc, filter, gain, mode };
    }

    const rig = this.ambienceRig;
    const now = ctx.currentTime;
    rig.mode = mode;

    if (mode === 'space') {
      // Deep atmospheric cosmic fifth drone (A1 + E2) with gentle solar-wind sweep
      rig.oscA.frequency.setTargetAtTime(55, now, 0.4);
      rig.oscB.frequency.setTargetAtTime(82.41, now, 0.4);
      rig.lfo.frequency.setTargetAtTime(0.11, now, 0.4);
      rig.filter.frequency.setTargetAtTime(165, now, 0.4);
      rig.gain.gain.setTargetAtTime(0.085, now, 0.45);
    } else if (mode === 'docked') {
      // Warm pressurized starport concourse hum (C2 + G2)
      rig.oscA.frequency.setTargetAtTime(65.41, now, 0.4);
      rig.oscB.frequency.setTargetAtTime(98.0, now, 0.4);
      rig.lfo.frequency.setTargetAtTime(0.08, now, 0.4);
      rig.filter.frequency.setTargetAtTime(135, now, 0.4);
      rig.gain.gain.setTargetAtTime(0.07, now, 0.45);
    } else if (mode === 'hyperspace') {
      // Shimmering witchspace harmonic resonance
      rig.oscA.frequency.setTargetAtTime(110, now, 0.25);
      rig.oscB.frequency.setTargetAtTime(164.81, now, 0.25);
      rig.lfo.frequency.setTargetAtTime(2.6, now, 0.25);
      rig.filter.frequency.setTargetAtTime(420, now, 0.25);
      rig.gain.gain.setTargetAtTime(0.14, now, 0.25);
    }
  }

  // =========================================================================
  // COMBAT & WEAPONS SFX
  // =========================================================================

  public playLaserSound(variant: LaserVariant = 'pulse', spatial?: SpatialHint): void {
    const throttleKey = variant === 'npc' ? 'laser_npc' : 'laser_player';
    if (!this.canTrigger(throttleKey, variant === 'npc' ? 65 : 40)) return;
    if (this.masterVolume * this.sfxVolume <= 0.005) return;

    const ctx = this.ensureContext();
    if (!ctx) return;

    // Subtle organic pitch jitter so sustained fire feels crisp and alive
    const jitter = 0.96 + Math.random() * 0.08;

    if (variant === 'beam') {
      // High-focus Beam Laser: razor-sharp FM harmonic zap
      this.scheduleTone(ctx, 'sfx', {
        type: 'triangle',
        freqStart: 2150 * jitter,
        freqEnd: 460 * jitter,
        duration: 0.14,
        peakGain: 0.24,
        filterType: 'bandpass',
        filterFreq: 1650,
        filterQ: 2.2,
        reverb: 0.14,
        spatial,
      });
      this.scheduleTone(ctx, 'sfx', {
        type: 'sawtooth',
        freqStart: 1080 * jitter,
        freqEnd: 240 * jitter,
        duration: 0.16,
        peakGain: 0.12,
        filterFreq: 1900,
        spatial,
      });
      this.scheduleNoise(ctx, 'sfx', {
        color: 'white',
        duration: 0.045,
        peakGain: 0.12,
        filterType: 'highpass',
        freqStart: 2800,
        spatial,
      });
    } else if (variant === 'military') {
      // Military Laser: heavy plasma discharge with low punch & metallic ring
      this.scheduleTone(ctx, 'sfx', {
        type: 'sawtooth',
        freqStart: 1380 * jitter,
        freqEnd: 135 * jitter,
        duration: 0.22,
        peakGain: 0.26,
        filterFreq: 2400,
        reverb: 0.22,
        spatial,
      });
      this.scheduleTone(ctx, 'sfx', {
        type: 'square',
        freqStart: 690 * jitter,
        freqEnd: 88 * jitter,
        duration: 0.2,
        peakGain: 0.16,
        filterFreq: 1100,
        spatial,
      });
      this.scheduleNoise(ctx, 'sfx', {
        color: 'white',
        duration: 0.08,
        peakGain: 0.18,
        filterType: 'bandpass',
        freqStart: 2400,
        freqEnd: 650,
        q: 1.4,
        distort: true,
        spatial,
      });
    } else if (variant === 'npc') {
      // Distinct hostile / patrol laser chirp
      this.scheduleTone(ctx, 'sfx', {
        type: 'sawtooth',
        freqStart: 1720 * jitter,
        freqEnd: 340 * jitter,
        duration: 0.13,
        peakGain: 0.15,
        filterFreq: 1800,
        reverb: 0.12,
        spatial,
      });
    } else {
      // Classic Pulse Laser: iconic Elite crisp high-to-low bolt + transient crack
      this.scheduleTone(ctx, 'sfx', {
        type: 'sawtooth',
        freqStart: 1560 * jitter,
        freqEnd: 210 * jitter,
        duration: 0.16,
        peakGain: 0.22,
        filterFreq: 2200,
        reverb: 0.15,
        spatial,
      });
      this.scheduleTone(ctx, 'sfx', {
        type: 'sine',
        freqStart: 780 * jitter,
        freqEnd: 145 * jitter,
        duration: 0.14,
        peakGain: 0.16,
        spatial,
      });
      this.scheduleNoise(ctx, 'sfx', {
        color: 'white',
        duration: 0.04,
        peakGain: 0.11,
        filterType: 'bandpass',
        freqStart: 3200,
        freqEnd: 1200,
        q: 1.6,
        spatial,
      });
    }
  }

  public playWeaponEmptySound(): void {
    if (!this.canTrigger('weapon_empty', 180)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.scheduleTone(ctx, 'ui', {
      type: 'triangle',
      freqStart: 260,
      freqEnd: 150,
      duration: 0.055,
      peakGain: 0.16,
      filterFreq: 900,
    });
    this.scheduleNoise(ctx, 'ui', {
      color: 'white',
      duration: 0.025,
      peakGain: 0.1,
      filterType: 'bandpass',
      freqStart: 1800,
      q: 3.0,
    });
  }

  public playMissileArmSound(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.scheduleTone(ctx, 'ui', {
      type: 'triangle',
      freqStart: 880,
      duration: 0.06,
      peakGain: 0.14,
      reverb: 0.1,
    });
    this.scheduleTone(ctx, 'ui', {
      type: 'triangle',
      freqStart: 1174.66,
      startOffset: 0.075,
      duration: 0.075,
      peakGain: 0.16,
      reverb: 0.1,
    });
  }

  public playMissileLockSound(): void {
    if (!this.canTrigger('missile_lock', 200)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const notes = [1396.91, 1760, 2093];
    notes.forEach((freq, idx) => {
      this.scheduleTone(ctx, 'ui', {
        type: 'sine',
        freqStart: freq,
        startOffset: idx * 0.055,
        duration: 0.085,
        peakGain: 0.16,
        reverb: 0.18,
      });
    });
  }

  public playMissileLaunchSound(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    // 1. Pylon release mechanical thump
    this.scheduleTone(ctx, 'sfx', {
      type: 'triangle',
      freqStart: 160,
      freqEnd: 46,
      duration: 0.12,
      peakGain: 0.35,
    });

    // 2. Solid rocket booster ignition roar
    this.scheduleNoise(ctx, 'sfx', {
      color: 'white',
      startOffset: 0.03,
      duration: 0.95,
      attack: 0.04,
      peakGain: 0.34,
      filterType: 'bandpass',
      freqStart: 360,
      freqEnd: 2600,
      q: 0.85,
      distort: true,
      reverb: 0.3,
    });

    // 3. Exhaust tail decay
    this.scheduleNoise(ctx, 'sfx', {
      color: 'brown',
      startOffset: 0.15,
      duration: 1.1,
      attack: 0.08,
      peakGain: 0.28,
      filterType: 'lowpass',
      freqStart: 1400,
      freqEnd: 240,
      reverb: 0.25,
    });

    // 4. Guidance turbine whine
    this.scheduleTone(ctx, 'sfx', {
      type: 'sawtooth',
      freqStart: 220,
      freqEnd: 940,
      startOffset: 0.04,
      duration: 0.72,
      attack: 0.06,
      peakGain: 0.11,
      filterType: 'bandpass',
      filterFreq: 1200,
      filterQ: 2.5,
      reverb: 0.2,
    });
  }

  public playShieldImpactSound(isPlayer: boolean = false, spatial?: SpatialHint): void {
    if (!this.canTrigger(isPlayer ? 'shield_player' : 'shield_npc', 55)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const gainScale = isPlayer ? 1.0 : 0.65;

    // Shimmering plasma field deflection sweep
    this.scheduleTone(ctx, 'sfx', {
      type: 'sine',
      freqStart: isPlayer ? 620 : 880,
      freqEnd: isPlayer ? 160 : 280,
      duration: 0.22,
      peakGain: 0.28 * gainScale,
      reverb: 0.28,
      spatial,
    });
    this.scheduleTone(ctx, 'sfx', {
      type: 'triangle',
      freqStart: isPlayer ? 1240 : 1620,
      freqEnd: isPlayer ? 410 : 620,
      duration: 0.16,
      peakGain: 0.16 * gainScale,
      reverb: 0.22,
      spatial,
    });
    // Electric crackle transient
    this.scheduleNoise(ctx, 'sfx', {
      color: 'white',
      duration: 0.12,
      peakGain: 0.18 * gainScale,
      filterType: 'bandpass',
      freqStart: 2400,
      freqEnd: 700,
      q: 2.8,
      spatial,
    });
  }

  public playHullImpactSound(isPlayer: boolean = false, spatial?: SpatialHint): void {
    if (!this.canTrigger(isPlayer ? 'hull_player' : 'hull_npc', 60)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const gainScale = isPlayer ? 1.0 : 0.7;

    // Heavy metallic thud
    this.scheduleTone(ctx, 'sfx', {
      type: 'sawtooth',
      freqStart: isPlayer ? 175 : 220,
      freqEnd: 38,
      duration: 0.18,
      peakGain: 0.34 * gainScale,
      filterFreq: 420,
      reverb: 0.2,
      spatial,
    });
    // Hull crunch & debris rattle
    this.scheduleNoise(ctx, 'sfx', {
      color: 'brown',
      duration: 0.19,
      peakGain: 0.32 * gainScale,
      filterType: 'lowpass',
      freqStart: 1500,
      freqEnd: 240,
      distort: true,
      reverb: 0.25,
      spatial,
    });
  }

  public playEcmPulseSound(): void {
    if (!this.canTrigger('ecm', 250)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Classic Elite E.C.M. rapid electronic warble
    const start = ctx.currentTime;
    const duration = 0.65;
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(980, start);
    osc.frequency.exponentialRampToValueAtTime(420, start + duration);

    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(28, start);
    lfoGain.gain.setValueAtTime(240, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(0.18, start + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1100, start);
    filter.Q.setValueAtTime(2.0, start);

    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    osc.connect(filter);
    filter.connect(gain);
    this.routeNode(ctx, gain, 'sfx', undefined, 0.3);

    osc.start(start);
    lfo.start(start);
    osc.stop(start + duration + 0.02);
    lfo.stop(start + duration + 0.02);
  }

  public playIncomingMissileAlarm(): void {
    if (!this.canTrigger('incoming_missile', 900)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    [0, 0.14, 0.28].forEach((offset) => {
      this.scheduleTone(ctx, 'ui', {
        type: 'square',
        freqStart: 1240,
        freqEnd: 880,
        startOffset: offset,
        duration: 0.095,
        attack: 0.004,
        peakGain: 0.16,
        filterFreq: 2400,
        reverb: 0.15,
      });
    });
  }

  public playEnergyBombSound(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Massive resonant plasma shockwave + sub-drop
    this.scheduleTone(ctx, 'sfx', {
      type: 'sawtooth',
      freqStart: 420,
      freqEnd: 28,
      duration: 1.65,
      attack: 0.01,
      peakGain: 0.45,
      filterFreq: 1600,
      reverb: 0.55,
    });
    this.scheduleTone(ctx, 'sfx', {
      type: 'sine',
      freqStart: 1280,
      freqEnd: 90,
      duration: 1.1,
      attack: 0.01,
      peakGain: 0.28,
      reverb: 0.5,
    });
    this.scheduleNoise(ctx, 'sfx', {
      color: 'white',
      duration: 1.4,
      attack: 0.008,
      peakGain: 0.42,
      filterType: 'bandpass',
      freqStart: 2800,
      freqEnd: 180,
      q: 0.8,
      distort: true,
      reverb: 0.55,
    });
  }

  public playRetroRocketsSound(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Instant high-impulse reverse ion burn
    this.scheduleTone(ctx, 'sfx', {
      type: 'sawtooth',
      freqStart: 280,
      freqEnd: 65,
      duration: 0.55,
      attack: 0.008,
      peakGain: 0.34,
      filterFreq: 950,
      reverb: 0.25,
    });
    this.scheduleNoise(ctx, 'sfx', {
      color: 'white',
      duration: 0.65,
      attack: 0.01,
      peakGain: 0.36,
      filterType: 'bandpass',
      freqStart: 2200,
      freqEnd: 420,
      q: 1.0,
      distort: true,
      reverb: 0.28,
    });
  }

  public playCloakToggleSound(active: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.scheduleTone(ctx, 'ui', {
      type: 'sine',
      freqStart: active ? 840 : 280,
      freqEnd: active ? 240 : 780,
      duration: 0.35,
      attack: 0.02,
      peakGain: 0.2,
      reverb: 0.42,
    });
    this.scheduleTone(ctx, 'ui', {
      type: 'triangle',
      freqStart: active ? 1680 : 520,
      freqEnd: active ? 460 : 1440,
      startOffset: 0.03,
      duration: 0.3,
      attack: 0.02,
      peakGain: 0.1,
      reverb: 0.35,
    });
  }

  public playEscapeCapsuleSound(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Explosive canopy separation + rescue beacon chirp
    this.scheduleNoise(ctx, 'sfx', {
      color: 'brown',
      duration: 0.6,
      attack: 0.005,
      peakGain: 0.4,
      filterType: 'lowpass',
      freqStart: 1600,
      freqEnd: 220,
      distort: true,
      reverb: 0.35,
    });
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      this.scheduleTone(ctx, 'ui', {
        type: 'sine',
        freqStart: freq,
        startOffset: 0.25 + idx * 0.11,
        duration: 0.22,
        attack: 0.01,
        peakGain: 0.16,
        reverb: 0.35,
      });
    });
  }

  public playExplosionSound(size: 'small' | 'large' = 'large', spatial?: SpatialHint): void {
    if (!this.canTrigger('explosion', 90)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const scale = size === 'large' ? 1.0 : 0.72;
    const dur = size === 'large' ? 1.45 : 0.85;

    // 1. Sub-bass pressure shockwave drop
    this.scheduleTone(ctx, 'sfx', {
      type: 'sine',
      freqStart: 125,
      freqEnd: 24,
      duration: dur * 0.75,
      attack: 0.005,
      peakGain: 0.55 * scale,
      reverb: 0.28,
      spatial,
    });

    // 2. Crunchy distorted fireball roar
    this.scheduleNoise(ctx, 'sfx', {
      color: 'brown',
      duration: dur,
      attack: 0.008,
      peakGain: 0.48 * scale,
      filterType: 'lowpass',
      freqStart: 1550,
      freqEnd: 95,
      distort: true,
      reverb: 0.42,
      spatial,
    });

    // 3. High-energy initial hull flash crack
    this.scheduleNoise(ctx, 'sfx', {
      color: 'white',
      duration: 0.24 * scale,
      attack: 0.002,
      peakGain: 0.32 * scale,
      filterType: 'bandpass',
      freqStart: 2200,
      freqEnd: 340,
      q: 0.9,
      reverb: 0.35,
      spatial,
    });

    // 4. Secondary delayed hull breakup crackle
    if (size === 'large') {
      this.scheduleNoise(ctx, 'sfx', {
        color: 'white',
        startOffset: 0.16,
        duration: 0.35,
        peakGain: 0.18,
        filterType: 'bandpass',
        freqStart: 1200,
        freqEnd: 280,
        q: 1.5,
        reverb: 0.4,
        spatial,
      });
    }
  }

  // =========================================================================
  // FLIGHT, HYPERSPACE & STATION SFX
  // =========================================================================

  public playJumpSound(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Stage 1: Frame-shift / witchspace drive spool-up
    this.scheduleTone(ctx, 'sfx', {
      type: 'sawtooth',
      freqStart: 72,
      freqEnd: 680,
      duration: 1.45,
      attack: 0.18,
      peakGain: 0.22,
      filterType: 'lowpass',
      filterFreq: 1800,
      reverb: 0.35,
    });

    // Harmonic shimmer chord ascending into tunnel
    [144, 216, 288].forEach((base, idx) => {
      this.scheduleTone(ctx, 'sfx', {
        type: 'triangle',
        freqStart: base,
        freqEnd: base * 4.5,
        startOffset: 0.08 * idx,
        duration: 1.5,
        attack: 0.2,
        peakGain: 0.11,
        reverb: 0.45,
      });
    });

    // Stage 2: Witchspace dimensional tear burst + sub-bass boom
    this.scheduleTone(ctx, 'sfx', {
      type: 'sine',
      freqStart: 180,
      freqEnd: 28,
      startOffset: 1.25,
      duration: 0.85,
      attack: 0.015,
      peakGain: 0.48,
      reverb: 0.45,
    });
    this.scheduleNoise(ctx, 'sfx', {
      color: 'white',
      startOffset: 1.15,
      duration: 1.15,
      attack: 0.12,
      peakGain: 0.34,
      filterType: 'bandpass',
      freqStart: 240,
      freqEnd: 3200,
      q: 1.1,
      reverb: 0.5,
    });
  }

  public playDockingSound(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    // 1. Airlock magnetic clamp lock-in thud
    this.scheduleTone(ctx, 'sfx', {
      type: 'triangle',
      freqStart: 130,
      freqEnd: 44,
      duration: 0.18,
      peakGain: 0.34,
      reverb: 0.25,
    });

    // 2. Pressurized docking bay hiss
    this.scheduleNoise(ctx, 'sfx', {
      color: 'white',
      startOffset: 0.05,
      duration: 0.48,
      attack: 0.05,
      peakGain: 0.15,
      filterType: 'bandpass',
      freqStart: 2200,
      freqEnd: 900,
      q: 1.6,
      reverb: 0.3,
    });

    // 3. Warm Elite Blue-Danube-inspired welcome motif (C4 - E4 - G4 - C5)
    const motif = [261.63, 329.63, 392.0, 523.25];
    motif.forEach((freq, idx) => {
      this.scheduleTone(ctx, 'ui', {
        type: 'triangle',
        freqStart: freq,
        startOffset: 0.18 + idx * 0.12,
        duration: idx === motif.length - 1 ? 0.55 : 0.2,
        attack: 0.015,
        peakGain: 0.17,
        filterFreq: 2200,
        reverb: 0.4,
      });
    });
  }

  public playUndockingSound(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Magnetic clamp disengagement clunk
    this.scheduleTone(ctx, 'sfx', {
      type: 'triangle',
      freqStart: 110,
      freqEnd: 55,
      duration: 0.12,
      peakGain: 0.26,
    });

    // Bay vent + thruster spin-up
    this.scheduleNoise(ctx, 'sfx', {
      color: 'white',
      startOffset: 0.04,
      duration: 0.45,
      attack: 0.04,
      peakGain: 0.16,
      filterType: 'bandpass',
      freqStart: 700,
      freqEnd: 2400,
      q: 1.2,
      reverb: 0.3,
    });

    // Rising launch clearance chime (G4 -> B4 -> D5)
    [392.0, 493.88, 587.33].forEach((freq, idx) => {
      this.scheduleTone(ctx, 'ui', {
        type: 'sine',
        freqStart: freq,
        startOffset: 0.08 + idx * 0.09,
        duration: 0.22,
        attack: 0.01,
        peakGain: 0.15,
        reverb: 0.28,
      });
    });
  }

  public playCargoScoopSound(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Magnetic tractor pull sweep
    this.scheduleTone(ctx, 'sfx', {
      type: 'sine',
      freqStart: 180,
      freqEnd: 620,
      duration: 0.24,
      attack: 0.02,
      peakGain: 0.22,
      reverb: 0.22,
    });
    this.scheduleTone(ctx, 'sfx', {
      type: 'triangle',
      freqStart: 360,
      freqEnd: 1240,
      duration: 0.22,
      attack: 0.02,
      peakGain: 0.11,
    });

    // Cargo bay lock clunk + confirmation pip
    this.scheduleTone(ctx, 'sfx', {
      type: 'triangle',
      freqStart: 140,
      freqEnd: 52,
      startOffset: 0.22,
      duration: 0.1,
      peakGain: 0.28,
    });
    this.scheduleTone(ctx, 'ui', {
      type: 'sine',
      freqStart: 880,
      startOffset: 0.26,
      duration: 0.12,
      peakGain: 0.13,
      reverb: 0.2,
    });
  }

  public playFuelScoopTick(): void {
    if (!this.canTrigger('fuel_scoop', 420)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Shimmering solar corona plasma intake pulse
    this.scheduleTone(ctx, 'sfx', {
      type: 'sine',
      freqStart: 320,
      freqEnd: 480,
      duration: 0.28,
      attack: 0.06,
      peakGain: 0.09,
      reverb: 0.35,
    });
    this.scheduleNoise(ctx, 'sfx', {
      color: 'white',
      duration: 0.26,
      attack: 0.06,
      peakGain: 0.055,
      filterType: 'bandpass',
      freqStart: 1400,
      freqEnd: 2200,
      q: 3.5,
      reverb: 0.3,
    });
  }

  // =========================================================================
  // COCKPIT AVIONICS, ALERTS & STATION UI SFX
  // =========================================================================

  public playUIClick(): void {
    if (!this.canTrigger('ui_click', 35)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Crisp tactile glass-cockpit micro-tick
    this.scheduleTone(ctx, 'ui', {
      type: 'triangle',
      freqStart: 1320,
      freqEnd: 920,
      duration: 0.032,
      attack: 0.002,
      peakGain: 0.1,
      filterFreq: 3200,
    });
    this.scheduleNoise(ctx, 'ui', {
      color: 'white',
      duration: 0.015,
      attack: 0.001,
      peakGain: 0.06,
      filterType: 'highpass',
      freqStart: 3600,
    });
  }

  public playTargetCycleSound(): void {
    if (!this.canTrigger('target_cycle', 60)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.scheduleTone(ctx, 'ui', {
      type: 'sine',
      freqStart: 940,
      freqEnd: 1380,
      duration: 0.065,
      attack: 0.003,
      peakGain: 0.13,
      reverb: 0.15,
    });
  }

  public playPipChangeSound(system?: 'sys' | 'eng' | 'wep'): void {
    if (!this.canTrigger('pip_change', 35)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const baseFreq = system === 'sys' ? 740 : system === 'eng' ? 920 : system === 'wep' ? 1140 : 880;
    this.scheduleTone(ctx, 'ui', {
      type: 'triangle',
      freqStart: baseFreq,
      freqEnd: baseFreq * 1.12,
      duration: 0.05,
      attack: 0.002,
      peakGain: 0.12,
    });
  }

  public playWarningAlertSound(): void {
    if (!this.canTrigger('warning_alert', 900)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Urgent dual-pulse cockpit hull/shield warning tone
    [0, 0.17].forEach((offset) => {
      this.scheduleTone(ctx, 'ui', {
        type: 'sawtooth',
        freqStart: 660,
        freqEnd: 520,
        startOffset: offset,
        duration: 0.12,
        attack: 0.006,
        peakGain: 0.15,
        filterFreq: 1600,
        reverb: 0.15,
      });
    });
  }

  public playBuySound(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Affirmative credit debit chime (E5 -> A5)
    this.scheduleTone(ctx, 'ui', {
      type: 'triangle',
      freqStart: 659.25,
      duration: 0.075,
      peakGain: 0.15,
      reverb: 0.15,
    });
    this.scheduleTone(ctx, 'ui', {
      type: 'triangle',
      freqStart: 880,
      startOffset: 0.06,
      duration: 0.12,
      peakGain: 0.16,
      reverb: 0.2,
    });
  }

  public playSellSound(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Shimmering credit profit triad (C6 -> E6 -> G6)
    [1046.5, 1318.51, 1567.98].forEach((freq, idx) => {
      this.scheduleTone(ctx, 'ui', {
        type: 'sine',
        freqStart: freq,
        startOffset: idx * 0.055,
        duration: 0.15,
        peakGain: 0.14,
        reverb: 0.24,
      });
    });
  }

  public playAcceptMissionSound(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Pilot Federation contract dispatch chord (C5 -> E5 -> G5 -> B5)
    [523.25, 659.25, 783.99, 987.77].forEach((freq, idx) => {
      this.scheduleTone(ctx, 'ui', {
        type: 'triangle',
        freqStart: freq,
        startOffset: idx * 0.07,
        duration: idx === 3 ? 0.34 : 0.14,
        peakGain: 0.15,
        filterFreq: 2600,
        reverb: 0.32,
      });
    });
  }

  public playMissionCompleteSound(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      this.scheduleTone(ctx, 'ui', {
        type: 'triangle',
        freqStart: freq,
        startOffset: idx * 0.09,
        duration: idx === 3 ? 0.52 : 0.18,
        peakGain: 0.17,
        reverb: 0.38,
      });
    });
  }

  public playRankUpSound(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Triumphant brassy synth fanfare (D4 -> A4 -> D5 -> F#5 -> A5)
    const fanfare = [293.66, 440.0, 587.33, 739.99, 880.0];
    fanfare.forEach((freq, idx) => {
      this.scheduleTone(ctx, 'ui', {
        type: 'sawtooth',
        freqStart: freq,
        startOffset: idx * 0.095,
        duration: idx === fanfare.length - 1 ? 0.65 : 0.16,
        attack: 0.015,
        peakGain: 0.13,
        filterFreq: 2100,
        reverb: 0.42,
      });
    });
  }

  public playGameOverSound(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Ship reactor offline power-down sweep + somber minor triad
    this.scheduleTone(ctx, 'sfx', {
      type: 'sawtooth',
      freqStart: 220,
      freqEnd: 36,
      duration: 1.5,
      attack: 0.05,
      peakGain: 0.28,
      filterFreq: 750,
      reverb: 0.45,
    });

    const somberChord = [220, 261.63, 329.63]; // A minor
    somberChord.forEach((freq, idx) => {
      this.scheduleTone(ctx, 'ui', {
        type: 'triangle',
        freqStart: freq,
        freqEnd: freq * 0.88,
        startOffset: 0.25 + idx * 0.18,
        duration: 1.35,
        attack: 0.06,
        peakGain: 0.14,
        filterFreq: 1100,
        reverb: 0.5,
      });
    });
  }
}

export const audioService = new AudioService();