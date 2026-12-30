// Procedural Web Audio API sound synthesizer — zero external audio assets required

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.initialized = false;

    this.engineOsc = null;
    this.engineSub = null;
    this.engineGain = null;
    this.engineFilter = null;

    this.driftGain = null;
    this.sirenActive = false;
    this.sirenTimer = null;
    this.sirenOsc = null;
    this.sirenGain = null;
  }

  unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.initialized = true;

    // Continuous engine synth
    this.engineOsc = this.ctx.createOscillator();
    this.engineSub = this.ctx.createOscillator();
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineGain = this.ctx.createGain();

    this.engineOsc.type = 'sawtooth';
    this.engineSub.type = 'triangle';
    this.engineOsc.frequency.value = 55;
    this.engineSub.frequency.value = 27.5;

    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 240;

    this.engineGain.gain.value = 0.0;

    this.engineOsc.connect(this.engineFilter);
    this.engineSub.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.ctx.destination);

    this.engineOsc.start();
    this.engineSub.start();

    // Continuous tire screech noise buffer
    const bufLen = this.ctx.sampleRate;
    const noiseBuf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noiseSrc = this.ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;
    noiseSrc.loop = true;

    const driftBand = this.ctx.createBiquadFilter();
    driftBand.type = 'bandpass';
    driftBand.frequency.value = 1450;
    driftBand.Q.value = 5.5;

    this.driftGain = this.ctx.createGain();
    this.driftGain.gain.value = 0;

    noiseSrc.connect(driftBand);
    driftBand.connect(this.driftGain);
    this.driftGain.connect(this.ctx.destination);
    noiseSrc.start();
  }

  setMuted(m) {
    this.muted = m;
    if (this.muted && this.ctx) {
      if (this.engineGain) this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      if (this.driftGain) this.driftGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      this.stopSiren();
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  updateVehicleAudio({ inVehicle, speedKmh, maxSpeedKmh, vehicleType, driftAmount, nitroActive }) {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;

    if (!inVehicle) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.driftGain.gain.setTargetAtTime(0, now, 0.05);
      return;
    }

    const ratio = Math.min(1.2, Math.abs(speedKmh) / Math.max(20, maxSpeedKmh));
    let baseFreq = 48;
    if (vehicleType === 'pulsar_bike') baseFreq = 72;
    else if (vehicleType === 'auto_rickshaw') baseFreq = 62;
    else if (vehicleType === 'campus_cart') baseFreq = 110;
    else if (vehicleType === 'gt_supercar') baseFreq = 58;
    else if (vehicleType === 'campus_bus') baseFreq = 34;

    // Simulated gear shifts for juicy GTA feel
    const gearSaw = (ratio * 3.2) % 1;
    const freq = baseFreq * (1 + ratio * 1.45 + gearSaw * 0.45 + (nitroActive ? 0.35 : 0));

    this.engineOsc.frequency.setTargetAtTime(freq, now, 0.05);
    this.engineSub.frequency.setTargetAtTime(freq * 0.5, now, 0.05);
    this.engineFilter.frequency.setTargetAtTime(vehicleType === 'campus_cart' ? 180 : 220 + ratio * 650, now, 0.06);

    const targetVol = vehicleType === 'campus_cart' ? 0.02 : 0.045 + ratio * 0.045;
    this.engineGain.gain.setTargetAtTime(targetVol, now, 0.06);

    const screechVol = vehicleType === 'campus_cart' ? 0 : Math.min(0.08, driftAmount * 0.075);
    this.driftGain.gain.setTargetAtTime(screechVol, now, 0.04);
  }

  playHorn(vehicleType = 'city_sedan') {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const g = this.ctx.createGain();

    if (vehicleType === 'auto_rickshaw') {
      osc1.type = 'square';
      osc2.type = 'sawtooth';
      osc1.frequency.setValueAtTime(520, now);
      osc2.frequency.setValueAtTime(640, now);
    } else if (vehicleType === 'pulsar_bike') {
      osc1.type = 'square';
      osc2.type = 'square';
      osc1.frequency.setValueAtTime(760, now);
      osc2.frequency.setValueAtTime(780, now);
    } else if (vehicleType === 'campus_bus') {
      osc1.type = 'sawtooth';
      osc2.type = 'sawtooth';
      osc1.frequency.setValueAtTime(195, now);
      osc2.frequency.setValueAtTime(245, now);
    } else {
      osc1.type = 'sawtooth';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(390, now);
      osc2.frequency.setValueAtTime(492, now);
    }

    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.08, now + 0.02);
    g.gain.setValueAtTime(0.08, now + 0.14);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    osc1.connect(g);
    osc2.connect(g);
    g.connect(this.ctx.destination);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.25);
    osc2.stop(now + 0.25);
  }

  toggleSiren(forceState) {
    const next = typeof forceState === 'boolean' ? forceState : !this.sirenActive;
    if (next) this.startSiren();
    else this.stopSiren();
    return this.sirenActive;
  }

  startSiren() {
    if (this.sirenActive || this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    this.sirenActive = true;

    this.sirenOsc = this.ctx.createOscillator();
    this.sirenGain = this.ctx.createGain();
    this.sirenOsc.type = 'triangle';
    this.sirenGain.gain.value = 0.04;
    this.sirenOsc.connect(this.sirenGain);
    this.sirenGain.connect(this.ctx.destination);
    this.sirenOsc.start();

    let high = true;
    const step = () => {
      if (!this.sirenActive || !this.ctx || !this.sirenOsc) return;
      const now = this.ctx.currentTime;
      this.sirenOsc.frequency.setTargetAtTime(high ? 840 : 610, now, 0.06);
      high = !high;
    };
    step();
    this.sirenTimer = setInterval(step, 340);
  }

  stopSiren() {
    this.sirenActive = false;
    if (this.sirenTimer) {
      clearInterval(this.sirenTimer);
      this.sirenTimer = null;
    }
    if (this.sirenOsc) {
      try {
        this.sirenOsc.stop();
        this.sirenOsc.disconnect();
      } catch {}
      this.sirenOsc = null;
    }
    if (this.sirenGain) {
      try {
        this.sirenGain.disconnect();
      } catch {}
      this.sirenGain = null;
    }
  }

  playImpact(intensity = 0.5) {
    if (this.muted || !this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.16);
    g.gain.setValueAtTime(Math.min(0.22, 0.06 + intensity * 0.15), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  playPickup(kind = 'cash') {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = kind === 'mission' ? [523.25, 659.25, 783.99, 1046.5] : [660, 880];
    notes.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.07;
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.08, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.17);
    });
  }

  playDoor() {
    if (this.muted || !this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(185, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.07);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }
}
