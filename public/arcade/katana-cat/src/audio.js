(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : globalThis;
  const KC = root.KC = root.KC || {};
  const Audio = KC.Audio = {};

  // Internal state
  let ctx = null;
  let masterGain = null;
  let compressor = null;
  let noiseBuffer = null;
  let volume = 0.7;
  const BOOST = 3.2; // manager tuning: offline render showed peaks of 0.03-0.27, far too quiet
  let initialized = false;
  let intensity = 0;
  let drumInterval = null;
  let nextDrumTime = 0;
  let drumTempo = 100; // BPM
  let lastLandTime = 0;
  const recentSounds = []; // timestamps of recent sound starts

  // Helper: check if audio is available and initialized
  function ready() {
    return initialized && ctx && ctx.state !== 'closed';
  }

  // Helper: add small random variation
  function vary(val, pct) {
    return val * (1 + (Math.random() * 2 - 1) * pct);
  }

  // Helper: track recent sound starts for voice limiting
  function noteSoundStart() {
    const now = ctx.currentTime;
    recentSounds.push(now);
    while (recentSounds.length && recentSounds[0] < now - 0.1) recentSounds.shift();
  }

  function tooManyVoices() {
    return recentSounds.length > 24;
  }

  // Helper: create master chain (gain -> compressor -> destination)
  function createMasterChain() {
    masterGain = ctx.createGain();
    masterGain.gain.value = volume * BOOST;
    compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -12;
    compressor.knee.value = 30;
    compressor.ratio.value = 6;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.25;
    masterGain.connect(compressor);
    // soft-clip limiter (tanh curve): stacked hits can never clip harshly
    const clip = ctx.createWaveShaper();
    const n = 2048, curve = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; curve[i] = Math.tanh(x * 1.6) / Math.tanh(1.6); }
    clip.curve = curve;
    clip.oversample = '2x';
    compressor.connect(clip);
    clip.connect(ctx.destination);
  }

  // Helper: create shared noise buffer (1 second of white noise)
  function createNoiseBuffer() {
    const length = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    noiseBuffer = buffer;
  }

  // Helper: play noise buffer with random offset
  function playNoise(startTime, duration, filterType, filterFreq, filterQ, gainValue, gainEndValue, gainEndTime) {
    if (!ready()) return null;
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    const offset = Math.random() * (noiseBuffer.duration - duration - 0.01);
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = filterFreq;
    filter.Q.value = filterQ;
    gain.gain.setValueAtTime(gainValue, startTime);
    if (gainEndValue !== undefined && gainEndTime !== undefined) {
      gain.gain.exponentialRampToValueAtTime(Math.max(0.001, gainEndValue), startTime + gainEndTime);
    }
    source.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    source.start(startTime, offset, duration);
    source.stop(startTime + duration);
    source.onended = () => {
      try { source.disconnect(); filter.disconnect(); gain.disconnect(); } catch (e) {}
    };
    return { source, filter, gain };
  }

  // Helper: play oscillator tone
  function playTone(startTime, freq, type, duration, gainValue, gainEndValue, pitchEndFreq, detune = 0) {
    if (!ready()) return null;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    osc.detune.value = detune;
    if (pitchEndFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(pitchEndFreq, startTime + duration);
    }
    gain.gain.setValueAtTime(gainValue, startTime);
    if (gainEndValue !== undefined) {
      gain.gain.exponentialRampToValueAtTime(Math.max(0.001, gainEndValue), startTime + duration);
    }
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(startTime);
    osc.stop(startTime + duration);
    osc.onended = () => {
      try { osc.disconnect(); gain.disconnect(); } catch (e) {}
    };
    return { osc, gain };
  }

  // Helper: play filtered noise with frequency sweep
  function playNoiseSweep(startTime, duration, filterType, freqStart, freqEnd, filterQ, gainValue, gainEndValue) {
    if (!ready()) return null;
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    const offset = Math.random() * (noiseBuffer.duration - duration - 0.01);
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freqStart, startTime);
    filter.frequency.exponentialRampToValueAtTime(freqEnd, startTime + duration);
    filter.Q.value = filterQ;
    gain.gain.setValueAtTime(gainValue, startTime);
    if (gainEndValue !== undefined) {
      gain.gain.exponentialRampToValueAtTime(Math.max(0.001, gainEndValue), startTime + duration);
    }
    source.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    source.start(startTime, offset, duration);
    source.stop(startTime + duration);
    source.onended = () => {
      try { source.disconnect(); filter.disconnect(); gain.disconnect(); } catch (e) {}
    };
    return { source, filter, gain };
  }

  // ---- Public API ----

  Audio.init = function () {
    if (initialized) {
      if (ctx && ctx.state === 'suspended') ctx.resume();
      return;
    }
    try {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) { initialized = false; return; }
      ctx = new AC();
      createMasterChain();
      createNoiseBuffer();
      initialized = true;
      if (ctx.state === 'suspended') ctx.resume();
    } catch (e) {
      initialized = false;
    }
  };

  Audio.setVolume = function (v) {
    volume = Math.max(0, Math.min(1, v));
    if (masterGain) masterGain.gain.value = volume * BOOST;
  };
// Voice limiting check for land() and combo()
  function checkVoiceLimit() {
    if (!ready()) return true;
    noteSoundStart();
    return tooManyVoices();
  }

  Audio.slash = function (power) {
    if (!ready()) return;
    const t = ctx.currentTime;
    const p = Math.max(0, Math.min(1, power));
    const dur = vary(0.16, 0.05);
    noteSoundStart();
    const whooshFreqStart = vary(3000 + p * 4000, 0.1);
    const whooshFreqEnd = vary(600 + p * 800, 0.1);
    playNoiseSweep(t, dur, 'bandpass', whooshFreqStart, whooshFreqEnd, vary(1.4, 0.1), vary(1.1 * p + 0.5, 0.1), 0.001);
    const ringFreq = vary(2500 + p * 3000, 0.06);
    playTone(t, ringFreq, 'sine', 0.3, vary(0.14 * p + 0.06, 0.1), 0.001);
    playTone(t, ringFreq * 1.51, 'sine', 0.18, vary(0.06 * p + 0.03, 0.1), 0.001);
  };

  Audio.impact = function (material, power) {
    if (!ready()) return;
    const t = ctx.currentTime;
    const p = Math.max(0, Math.min(1, power));
    noteSoundStart();
    const thumpDur = vary(0.08 + p * 0.04, 0.1);
    playTone(t, vary(150, 0.06), 'sine', thumpDur, vary(0.5 * p + 0.2, 0.1), 0.001, vary(45, 0.06));
    switch (material) {
      case 'wood': {
        const crackDur = vary(0.04, 0.1);
        playNoiseSweep(t, crackDur, 'bandpass', vary(1800, 0.1), vary(1200, 0.1), vary(3, 0.1), vary(0.3 * p + 0.1, 0.1), 0.001);
        for (let i = 0; i < 2 + Math.floor(Math.random() * 2); i++) {
          const clickDelay = 0.02 + Math.random() * 0.04;
          playNoiseSweep(t + clickDelay, vary(0.005, 0.1), 'bandpass', vary(3000, 0.1), vary(2000, 0.1), vary(5, 0.1), vary(0.15 * p, 0.1), 0.001);
        }
        break;
      }
      case 'clay': {
        const shatterDur = vary(0.06, 0.1);
        playNoiseSweep(t, shatterDur, 'highpass', vary(4000, 0.1), vary(3000, 0.1), vary(2, 0.1), vary(0.25 * p + 0.05, 0.1), 0.001);
        for (let i = 0; i < 3 + Math.floor(Math.random() * 3); i++) {
          const tinkleDelay = Math.random() * 0.1;
          const tinkleFreq = vary(2000 + Math.random() * 3000, 0.06);
          playTone(t + tinkleDelay, tinkleFreq, 'sine', vary(0.2, 0.1), vary(0.1 * p, 0.1), 0.001);
        }
        break;
      }
      case 'goo': {
        const splatDur = vary(0.08, 0.1);
        playNoiseSweep(t, splatDur, 'lowpass', vary(800, 0.1), vary(400, 0.1), vary(2, 0.1), vary(0.3 * p + 0.1, 0.1), 0.001);
        playTone(t, vary(300, 0.06), 'sine', vary(0.1, 0.1), vary(0.2 * p + 0.05, 0.1), 0.001, vary(90, 0.06));
        break;
      }
      case 'metal': {
        const partials = [vary(1400, 0.06), vary(2350, 0.06), vary(3900, 0.06)];
        for (let i = 0; i < partials.length; i++) {
          playTone(t, partials[i], 'sine', vary(0.4, 0.05), vary(0.15 * p + 0.03, 0.1), 0.001);
        }
        playNoiseSweep(t, vary(0.15, 0.1), 'highpass', vary(5000, 0.1), vary(3000, 0.1), vary(1.5, 0.1), vary(0.1 * p + 0.02, 0.1), 0.001);
        break;
      }
      case 'cloth': {
        const clothDur = vary(0.06, 0.1);
        playNoiseSweep(t, clothDur, 'lowpass', vary(900, 0.1), vary(500, 0.1), vary(2, 0.1), vary(0.3 * p + 0.1, 0.1), 0.001);
        playTone(t, vary(80, 0.06), 'sine', vary(0.12, 0.1), vary(0.4 * p + 0.15, 0.1), 0.001, vary(40, 0.06));
        break;
      }
      case 'bomb': {
        playNoiseSweep(t, vary(0.3, 0.1), 'highpass', vary(3000, 0.1), vary(2000, 0.1), vary(1.5, 0.1), vary(0.15 * p + 0.05, 0.1), 0.001);
        break;
      }
    }
  };

  Audio.explosion = function (power) {
    if (!ready()) return;
    const t = ctx.currentTime;
    const p = Math.max(0, Math.min(1, power));
    noteSoundStart();
    const noiseDur = vary(0.8, 0.05);
    playNoiseSweep(t, noiseDur, 'lowpass', vary(800, 0.1), vary(80, 0.1), vary(2, 0.1), vary(0.5 * p + 0.2, 0.1), 0.001);
    playTone(t, vary(60, 0.06), 'sine', noiseDur, vary(0.6 * p + 0.2, 0.1), 0.001, vary(30, 0.06));
    for (let i = 0; i < 8 + Math.floor(Math.random() * 6); i++) {
      const crackleT = t + Math.random() * noiseDur * 0.8;
      const crackleDur = vary(0.02 + Math.random() * 0.05, 0.1);
      playNoiseSweep(crackleT, crackleDur, 'bandpass', vary(1500 + Math.random() * 3000, 0.1), vary(800, 0.1), vary(3, 0.1), vary(0.2 * p, 0.1), 0.001);
    }
  };

  Audio.combo = function (streak) {
    if (!ready()) return;
    if (checkVoiceLimit()) return;
    const t = ctx.currentTime;
    const s = Math.max(0, Math.floor(streak));
    const pentatonic = [1, 3, 5, 8, 10];
    const step = s % 5;
    const octave = Math.floor(s / 5) + Math.floor(s / 10);
    const baseFreq = 523.25 * Math.pow(2, octave / 12);
    const freq = baseFreq * Math.pow(2, pentatonic[step] / 12);
    const cappedFreq = Math.min(freq, 2500);
    playTone(t, vary(cappedFreq, 0.06), 'sine', vary(0.18, 0.05), vary(0.22, 0.1), 0.001);
  };

  Audio.milestone = function (level) {
    if (!ready()) return;
    const t = ctx.currentTime;
    const l = Math.max(1, Math.floor(level));
    const baseFreq = 440 * Math.pow(2, (l - 1) / 6);
    const notes = [0, 4, 7];
    for (let i = 0; i < 3; i++) {
      const noteT = t + i * 0.08;
      const freq = baseFreq * Math.pow(2, notes[i] / 12);
      playTone(noteT, vary(freq, 0.03), 'sine', 0.3, vary(0.08, 0.1), 0.001);
    }
    playNoiseSweep(t, 0.4, 'highpass', vary(6000, 0.1), vary(4000, 0.1), vary(1.5, 0.1), vary(0.06, 0.1), 0.001);
  };
Audio.miss = function () {
    if (!ready()) return;
    const t = ctx.currentTime;
    noteSoundStart();
    const dur = vary(0.15, 0.05);
    playNoiseSweep(t, dur, 'lowpass', vary(1200, 0.1), vary(400, 0.1), vary(1.5, 0.1), vary(0.45, 0.1), 0.001);
    playTone(t, vary(180, 0.06), 'sine', vary(0.1, 0.1), vary(0.1, 0.1), 0.001, vary(80, 0.06));
  };

  Audio.hurt = function () {
    if (!ready()) return;
    const t = ctx.currentTime;
    noteSoundStart();
    playTone(t, vary(100, 0.06), 'sine', vary(0.15, 0.1), vary(0.5, 0.1), 0.001, vary(40, 0.06));
    const squareDur = vary(0.2, 0.05);
    playTone(t, vary(200, 0.06), 'square', squareDur, vary(0.15, 0.1), 0.001, vary(80, 0.06), vary(50, 0.1));
  };

  Audio.gameOver = function () {
    if (!ready()) return;
    const t = ctx.currentTime;
    noteSoundStart();
    playTone(t, vary(110, 0.03), 'sine', 1.5, vary(0.3, 0.05), 0.001);
    playTone(t, vary(220, 0.03), 'sine', 1.5, vary(0.15, 0.05), 0.001);
    playTone(t, vary(330, 0.03), 'sine', 1.5, vary(0.08, 0.05), 0.001, vary(55, 0.03));
  };

  Audio.throwWhoosh = function (pan) {
    if (!ready()) return;
    const t = ctx.currentTime;
    const p = Math.max(-1, Math.min(1, pan));
    noteSoundStart();
    const dur = vary(0.3, 0.1);
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    const offset = Math.random() * (noiseBuffer.duration - dur - 0.01);
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const panner = ctx.createStereoPanner();
    filter.type = 'bandpass';
    filter.frequency.value = vary(1500, 0.1);
    filter.Q.value = vary(1.5, 0.1);
    filter.frequency.exponentialRampToValueAtTime(vary(600, 0.1), t + dur);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(vary(0.3, 0.1), t + dur * 0.75);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    panner.pan.value = p;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(panner);
    panner.connect(masterGain);
    source.start(t, offset, dur);
    source.stop(t + dur);
    source.onended = () => {
      try { source.disconnect(); filter.disconnect(); gain.disconnect(); panner.disconnect(); } catch (e) {}
    };
  };

  Audio.land = function (power) {
    if (!ready()) return;
    const now = ctx.currentTime;
    if (lastLandTime && now - lastLandTime < 0.025) return;
    if (checkVoiceLimit()) return;
    lastLandTime = now;
    const t = now;
    const p = Math.max(0, Math.min(1, power));
    const dur = vary(0.03, 0.1);
    playNoiseSweep(t, dur, 'bandpass', vary(2000, 0.1), vary(1500, 0.1), vary(4, 0.1), vary(0.05 * p + 0.01, 0.1), 0.001);
    playTone(t, vary(120, 0.06), 'sine', dur, vary(0.08 * p + 0.02, 0.1), 0.001, vary(60, 0.06));
  };

  Audio.heartbeat = function () {
    if (!ready()) return;
    const t = ctx.currentTime;
    noteSoundStart();
    const playThump = (time, freq, gainVal) => {
      playTone(time, vary(freq, 0.06), 'sine', vary(0.08, 0.1), vary(gainVal, 0.1), 0.001, vary(freq * 0.5, 0.06));
    };
    playThump(t, 80, 0.2);
    playThump(t + 0.12, 70, 0.15);
    playThump(t + 0.35, 80, 0.18);
    playThump(t + 0.47, 70, 0.12);
  };
// Drum loop scheduler
  function scheduleDrums() {
    if (!ready()) return;
    const now = ctx.currentTime;
    const lookahead = 0.1;
    const scheduleUntil = now + lookahead;

    while (nextDrumTime < scheduleUntil) {
      const beatTime = nextDrumTime;
      const beatInterval = 60 / drumTempo;

      playDrum(beatTime, 'deep');

      if (intensity > 0.45) {
        playDrum(beatTime + beatInterval / 2, 'light');
      }

      if (intensity > 0.75) {
        for (let i = 1; i < 4; i++) {
          playDrum(beatTime + beatInterval * i / 4, 'shaker');
        }
      }

      nextDrumTime += beatInterval;
    }
  }

  function playDrum(time, type) {
    if (!ready()) return;
    switch (type) {
      case 'deep':
        playTone(time, vary(60, 0.05), 'sine', 0.15, vary(0.5, 0.1), 0.001, vary(30, 0.05));
        playNoiseSweep(time, 0.02, 'bandpass', vary(3000, 0.1), vary(1500, 0.1), vary(3, 0.1), vary(0.2, 0.1), 0.001);
        break;
      case 'light':
        playTone(time, vary(120, 0.05), 'sine', 0.1, vary(0.25, 0.1), 0.001, vary(60, 0.05));
        playNoiseSweep(time, 0.015, 'bandpass', vary(2500, 0.1), vary(1200, 0.1), vary(2, 0.1), vary(0.1, 0.1), 0.001);
        break;
      case 'shaker':
        playNoiseSweep(time, 0.01, 'highpass', vary(8000, 0.1), vary(5000, 0.1), vary(1, 0.1), vary(0.06, 0.1), 0.001);
        break;
    }
  }

  Audio.setIntensity = function (x) {
    intensity = Math.max(0, Math.min(1, x));

    if (intensity <= 0) {
      if (drumInterval) {
        clearInterval(drumInterval);
        drumInterval = null;
      }
      return;
    }

    if (!ready()) return; // silently do nothing if not initialized

    drumTempo = intensity > 0.75 ? 120 : 100;

    if (!drumInterval) {
      nextDrumTime = ctx.currentTime + 0.05;
      drumInterval = setInterval(scheduleDrums, 25);
    }
  };

  Audio.stopMusic = function () {
    Audio.setIntensity(0);
  };

  // ---- RUNNER mode sounds ----

  Audio.dash = function (power, chain) {
    if (!ready()) return;
    const t = ctx.currentTime;
    const p = Math.max(0, Math.min(1, power));
    const c = Math.max(0, Math.min(10, chain));
    const pitchMul = 1 + c * 0.04;
    const dur = vary(0.11, 0.1);
    noteSoundStart();
    // high-passed noise "zzip" sweep up 1.5 kHz -> 6 kHz
    playNoiseSweep(t, dur, 'highpass', vary(1500 * pitchMul, 0.08), vary(6000 * pitchMul, 0.08), vary(2, 0.1), vary(0.32 * p + 0.14, 0.1), 0.001);
    // thin sine "air tear" 900 -> 2400 Hz
    playTone(t, vary(900 * pitchMul, 0.05), 'sine', dur, vary(0.08 * p + 0.04, 0.1), 0.001, vary(2400 * pitchMul, 0.05));
  };

  Audio.bounce = function (chain) {
    if (!ready()) return;
    const t = ctx.currentTime;
    const c = Math.max(0, Math.min(12, chain));
    const semitoneMul = Math.pow(2, c / 12);
    noteSoundStart();
    // springy pop: sine 220 -> 520 Hz in 70 ms
    playTone(t, vary(220 * semitoneMul, 0.05), 'sine', 0.07, vary(0.35, 0.1), 0.001, vary(520 * semitoneMul, 0.05));
    // soft noise puff
    playNoiseSweep(t, 0.05, 'bandpass', vary(1200, 0.1), vary(800, 0.1), vary(1.5, 0.1), vary(0.18, 0.1), 0.001);
  };

  Audio.airChain = function (n) {
    if (!ready()) return;
    if (n < 2) return;
    const t = ctx.currentTime;
    const step = Math.max(2, Math.floor(n));
    // Major pentatonic: 1, 2, 3, 5, 6 (scale degrees)
    const pentatonic = [0, 2, 4, 7, 9];
    const idx = (step - 2) % 5;
    const octaves = Math.floor((step - 2) / 5);
    const baseFreq = 660 * Math.pow(2, octaves);
    const freq = baseFreq * Math.pow(2, pentatonic[idx] / 12);
    const cappedFreq = Math.min(freq, 2600);
    noteSoundStart();
    // triangle wave pluck, 160 ms decay
    playTone(t, vary(cappedFreq, 0.03), 'triangle', 0.16, vary(0.22, 0.1), 0.001);
    // tiny shimmer: two detuned sines +7/-7 cents
    playTone(t, vary(cappedFreq, 0.03), 'sine', 0.12, vary(0.06, 0.1), 0.001, undefined, 7);
    playTone(t, vary(cappedFreq, 0.03), 'sine', 0.12, vary(0.06, 0.1), 0.001, undefined, -7);
  };

  Audio.chainBreak = function () {
    if (!ready()) return;
    const t = ctx.currentTime;
    noteSoundStart();
    // descending two-note "bwomp": square 330 -> 165 Hz through low-pass 1.2 kHz, 180 ms
    playTone(t, vary(330, 0.05), 'square', 0.18, vary(0.35, 0.1), 0.001, vary(165, 0.05));
    // low-pass filter applied via a noise sweep for texture
    playNoiseSweep(t, 0.18, 'lowpass', vary(1200, 0.1), vary(600, 0.1), vary(2, 0.1), vary(0.12, 0.1), 0.001);
  };

  Audio.fall = function () {
    if (!ready()) return;
    const t = ctx.currentTime;
    noteSoundStart();
    // whistle sine 1400 -> 200 Hz over 0.9 s
    playTone(t, vary(1400, 0.05), 'sine', 0.9, vary(0.18, 0.1), 0.001, vary(200, 0.05));
    // quiet wind noise under it
    playNoiseSweep(t, 0.9, 'bandpass', vary(800, 0.1), vary(400, 0.1), vary(1, 0.1), vary(0.06, 0.1), 0.001);
  };

  let lastFootstepTime = 0;

  // Sky ambience state
  let skyWindGain = null;
  let skyWindFilter = null;
  let skyWindSource = null;
  let skyHumGain = null;
  let skyHumOsc1 = null;
  let skyHumOsc2 = null;
  let skyHumOsc3 = null;
  let skyInitialized = false;

  Audio.footstep = function () {
    if (!ready()) return;
    const t = ctx.currentTime;
    if (lastFootstepTime && t - lastFootstepTime < 0.09) return;
    if (checkVoiceLimit()) return;
    lastFootstepTime = t;
    noteSoundStart();
    // VERY quiet soft tick: band-passed noise 2.5 kHz, 15 ms
    playNoiseSweep(t, 0.015, 'bandpass', vary(2500, 0.1), vary(2500, 0.1), vary(4, 0.1), vary(0.025, 0.1), 0.001);
    // tiny thump 90 Hz
    playTone(t, vary(90, 0.06), 'sine', 0.03, vary(0.04, 0.1), 0.001, vary(45, 0.06));
  };

  Audio.landing = function (power) {
    if (!ready()) return;
    const t = ctx.currentTime;
    const p = Math.max(0, Math.min(1, power));
    noteSoundStart();
    // muffled thud: sine 120 -> 50 Hz, 90 ms
    playTone(t, vary(120, 0.06), 'sine', 0.09, vary(0.35 * p + 0.15, 0.1), 0.001, vary(50, 0.06));
    // short low-passed noise scuff
    playNoiseSweep(t, 0.06, 'lowpass', vary(800, 0.1), vary(400, 0.1), vary(2, 0.1), vary(0.15 * p + 0.05, 0.1), 0.001);
  };

  // ---- SKY sounds ----

  const skyLast = { freq: -1, wind: -1, hum: -1 };
  Audio.setSky = function (alt, fall) {
    if (!ready()) return;
    const t = ctx.currentTime;
    const a = Math.max(0, Math.min(1, alt));
    const f = Math.max(0, Math.min(1, fall));

    // Lazy init the persistent ambience bed
    if (!skyInitialized) {
      skyInitialized = true;

      // WIND: looping noise -> bandpass -> gain
      skyWindSource = ctx.createBufferSource();
      skyWindSource.buffer = noiseBuffer;
      skyWindSource.loop = true;
      const windOffset = Math.random() * (noiseBuffer.duration - 0.01);
      skyWindFilter = ctx.createBiquadFilter();
      skyWindFilter.type = 'bandpass';
      skyWindFilter.Q.value = 0.7;
      skyWindGain = ctx.createGain();
      skyWindGain.gain.value = 0;
      skyWindSource.connect(skyWindFilter);
      skyWindFilter.connect(skyWindGain);
      skyWindGain.connect(masterGain);
      skyWindSource.start(t, windOffset);

      // SPACE HUM: two sine oscillators 55 Hz and 55.4 Hz + quiet 220 Hz sine
      skyHumGain = ctx.createGain();
      skyHumGain.gain.value = 0;
      skyHumOsc1 = ctx.createOscillator();
      skyHumOsc1.type = 'sine';
      skyHumOsc1.frequency.value = 55;
      skyHumOsc2 = ctx.createOscillator();
      skyHumOsc2.type = 'sine';
      skyHumOsc2.frequency.value = 55.4;
      skyHumOsc3 = ctx.createOscillator();
      skyHumOsc3.type = 'sine';
      skyHumOsc3.frequency.value = 220;
      skyHumOsc1.connect(skyHumGain);
      skyHumOsc2.connect(skyHumGain);
      skyHumOsc3.connect(skyHumGain);
      skyHumGain.connect(masterGain);
      skyHumOsc1.start(t);
      skyHumOsc2.start(t);
      skyHumOsc3.start(t);
    }

    // Update wind filter frequency: centre 400 Hz + 900 Hz * fall
    // (manager) setSky runs every frame: only schedule a ramp when a value really moved, so the automation
    // timeline does not grow by three events per frame
    const freq = 400 + 900 * f;
    if (skyWindFilter && Math.abs(freq - skyLast.freq) > 8) {
      skyLast.freq = freq;
      skyWindFilter.frequency.setTargetAtTime(freq, t, 0.15);
    }

    // Wind gain: 0.05 * min(1, alt * 3) * (1 - alt * 0.7) + 0.22 * fall
    const windGain = 0.05 * Math.min(1, a * 3) * (1 - a * 0.7) + 0.09 * f; // fall part: manager audit (0.22 peaked 0.68)
    if (skyWindGain && Math.abs(windGain - skyLast.wind) > 0.002) {
      skyLast.wind = windGain;
      skyWindGain.gain.setTargetAtTime(windGain, t, 0.15);
    }

    // Space hum gain: 0.06 * max(0, (alt - 0.7) / 0.3)
    const humGain = 0.008 * Math.max(0, (a - 0.7) / 0.3); // manager audit (0.06 peaked 0.57)
    if (skyHumGain && Math.abs(humGain - skyLast.hum) > 0.002) {
      skyLast.hum = humGain;
      skyHumGain.gain.setTargetAtTime(humGain, t, 0.15);
    }
  };

  Audio.stopSky = function () {
    if (!ready() || !skyInitialized) return;
    const t = ctx.currentTime;
    if (skyWindGain) skyWindGain.gain.setTargetAtTime(0, t, 0.15);
    if (skyHumGain) skyHumGain.gain.setTargetAtTime(0, t, 0.15);
    skyLast.wind = 0; skyLast.hum = 0;
  };

  Audio.splat = function () {
    if (!ready()) return;
    const t = ctx.currentTime;
    noteSoundStart();
    // heavy low thud: sine 90 -> 35 Hz, 0.3 s
    playTone(t, vary(90, 0.06), 'sine', 0.3, vary(0.6, 0.1), 0.001, vary(35, 0.06));
    // crunchy low-passed noise burst: 1.5 kHz, 0.25 s
    playNoiseSweep(t, 0.25, 'lowpass', vary(1500, 0.1), vary(1500, 0.1), vary(2, 0.1), vary(0.35, 0.1), 0.001);
    // rubble rattle: 3-4 tiny noise ticks over 0.3 s
    for (let i = 0; i < 3 + Math.floor(Math.random() * 2); i++) {
      const tickT = t + (i / 3) * 0.3;
      playNoiseSweep(tickT, 0.015, 'bandpass', vary(2000, 0.1), vary(2000, 0.1), vary(4, 0.1), vary(0.15, 0.1), 0.001);
    }
  };

  Audio.save = function () {
    if (!ready()) return;
    const t = ctx.currentTime;
    noteSoundStart();
    // bright rising "whoomp": noise sweep band-pass 300 -> 3000 Hz, 0.25 s
    playNoiseSweep(t, 0.25, 'bandpass', vary(300, 0.1), vary(3000, 0.1), vary(2, 0.1), vary(0.27, 0.1), 0.001); // levels: manager audit
    // two-note triumphant chime: triangle 784 Hz then 1175 Hz, 120 ms apart, 0.3 s decay
    playTone(t, vary(784, 0.03), 'triangle', 0.3, vary(0.15, 0.1), 0.001);
    playTone(t + 0.12, vary(1175, 0.03), 'triangle', 0.3, vary(0.13, 0.1), 0.001);
  };

  Audio.bandUp = function (level) {
    if (!ready()) return;
    const t = ctx.currentTime;
    const l = Math.max(1, Math.min(4, Math.floor(level)));
    noteSoundStart();
    // airy swell: noise high-pass 2 kHz, 0.4 s fade in/out
    playNoiseSweep(t, 0.4, 'highpass', vary(2000, 0.1), vary(2000, 0.1), vary(1.5, 0.1), vary(0.09, 0.1), 0.001); // levels: manager audit
    // 3-note rising arpeggio of sines: root = 392 Hz * 2^(level * 2 / 12)
    const rootFreq = 392 * Math.pow(2, l * 2 / 12);
    for (let i = 0; i < 3; i++) {
      const noteT = t + i * 0.09;
      const freq = rootFreq * Math.pow(2, [0, 4, 7][i] / 12); // major triad: root, major third, fifth
      playTone(noteT, vary(freq, 0.03), 'sine', 0.25, vary(0.075, 0.1), 0.001);
    }
    // level 4 also gets a long soft 0.8 s shimmer tail
    if (l === 4) {
      playNoiseSweep(t, 0.8, 'highpass', vary(4000, 0.1), vary(4000, 0.1), vary(1, 0.1), vary(0.05, 0.1), 0.001);
    }
  };

  Audio.drum = function () {
    if (!ready()) return;
    const t = ctx.currentTime;
    noteSoundStart();
    // deep drum body: sine 110 Hz falling to 55 Hz over 0.25 s, gain 0.45 -> 0.001
    playTone(t, vary(110, 0.1), 'sine', 0.25, vary(0.45, 0.1), 0.001, vary(55, 0.1));
    // drum skin slap: noise burst low-pass 900 Hz, 0.06 s, gain 0.2 -> 0.001
    playNoiseSweep(t, 0.06, 'lowpass', vary(900, 0.1), vary(900, 0.1), vary(2, 0.1), vary(0.2, 0.1), 0.001);
    // electric crackle 0.05 s later: 4 tiny band-pass noise ticks (3-5 kHz, 0.012 s each, gain 0.08) spread over 0.2 s
    for (let i = 0; i < 4; i++) {
      const crackleT = t + 0.05 + (i / 3) * 0.2;
      const freq = vary(3000 + Math.random() * 2000, 0.1);
      playNoiseSweep(crackleT, 0.012, 'bandpass', freq, freq, vary(4, 0.1), vary(0.08, 0.1), 0.001);
    }
  };

  Audio.hop = function (kind) {
    if (!ready()) return;
    const t = ctx.currentTime;
    noteSoundStart();
    if (kind === 'wood') {
      // dry wooden clack = triangle 620 Hz falling to 480 Hz, 0.05 s, gain 0.14
      playTone(t, vary(620, 0.1), 'triangle', 0.05, vary(0.14, 0.1), 0.001, vary(480, 0.1));
      // plus a band-pass noise tick 2 kHz, 0.02 s, gain 0.08
      playNoiseSweep(t, 0.02, 'bandpass', vary(2000, 0.1), vary(2000, 0.1), vary(4, 0.1), vary(0.08, 0.1), 0.001);
    } else {
      // 'fur' (default): soft low thump = sine 140 Hz falling to 70 Hz, 0.09 s, gain 0.16
      playTone(t, vary(140, 0.1), 'sine', 0.09, vary(0.16, 0.1), 0.001, vary(70, 0.1));
      // plus low-pass noise 500 Hz, 0.06 s, gain 0.05
      playNoiseSweep(t, 0.06, 'lowpass', vary(500, 0.1), vary(500, 0.1), vary(2, 0.1), vary(0.05, 0.1), 0.001);
    }
  };

  Audio.pounce = function () {
    if (!ready()) return;
    const t = ctx.currentTime;
    noteSoundStart();
    // stone grind: band-pass noise sweep 300 -> 900 Hz, Q 3, 0.25 s, gain 0.22 -> 0.001
    playNoiseSweep(t, 0.25, 'bandpass', vary(300, 0.1), vary(900, 0.1), vary(3, 0.1), vary(1.3, 0.1), 0.001); // levels: manager audit (band-pass noise is quiet)
    // low growl: square wave 70 Hz falling to 60 Hz, 0.22 s, gain 0.08 -> 0.001
    playTone(t, vary(70, 0.1), 'square', 0.22, vary(0.2, 0.1), 0.001, vary(60, 0.1));
  };

  Audio.coin = function (i) {
    if (!ready()) return;
    const t = ctx.currentTime;
    noteSoundStart();
    const idx = Math.min(Math.max(0, Math.floor(i)), 12);
    const baseFreq = 1320 * Math.pow(2, idx / 24);
    // bright "ting": square wave, 0.06 s, gain 0.09 -> 0.001
    playTone(t, vary(baseFreq, 0.02), 'square', 0.06, vary(0.2, 0.03), 0.001);
    // second square a fifth higher (x1.5) starting 0.03 s later, 0.08 s, gain 0.07 -> 0.001
    playTone(t + 0.03, vary(baseFreq * 1.5, 0.02), 'square', 0.08, vary(0.15, 0.03), 0.001);
  };

  Audio.unlock = function () {
    if (!ready()) return;
    const t = ctx.currentTime;
    noteSoundStart();
    // rising sparkle: high-pass noise 3 kHz, 0.5 s, gain 0.06 -> 0.001
    playNoiseSweep(t, 0.5, 'highpass', vary(3000, 0.05), vary(3000, 0.05), vary(1.5, 0.1), vary(0.06, 0.05), 0.001);
    // 4-note rising arpeggio of triangles, 70 ms apart: 523, 659, 784, 1047 Hz, each 0.35 s, gain 0.14 -> 0.001
    const arpFreqs = [523, 659, 784, 1047];
    for (let j = 0; j < 4; j++) {
      const noteT = t + j * 0.07;
      playTone(noteT, vary(arpFreqs[j], 0.02), 'triangle', 0.35, vary(0.14, 0.03), 0.001);
    }
    // final soft sine 2093 Hz at +0.28 s, 0.5 s, gain 0.06 -> 0.001
    playTone(t + 0.28, vary(2093, 0.02), 'sine', 0.5, vary(0.06, 0.03), 0.001);
  };

  Audio.rankUp = function (level) {
    if (!ready()) return;
    const t = ctx.currentTime;
    const l = Math.max(1, Math.min(5, Math.floor(level)));
    noteSoundStart();
    // low taiko hit: sine 120 Hz falling to 60 Hz, 0.3 s, gain 0.5 -> 0.001
    playTone(t, vary(120, 0.05), 'sine', 0.3, vary(0.5, 0.05), 0.001, vary(60, 0.05));
    // plus low-pass noise 700 Hz, 0.08 s, gain 0.25 -> 0.001
    playNoiseSweep(t, 0.08, 'lowpass', vary(700, 0.1), vary(700, 0.1), vary(2, 0.1), vary(0.25, 0.1), 0.001);
    // then at +0.15 s a 3-note fanfare of square waves (major triad)
    const rootFreq = 392 * Math.pow(2, l * 2 / 12);
    const fanfareNotes = [0, 4, 7]; // major triad: root, major third, fifth
    for (let j = 0; j < 3; j++) {
      const noteT = t + 0.15 + j * 0.11;
      const freq = rootFreq * Math.pow(2, fanfareNotes[j] / 12);
      const dur = j === 2 ? 0.6 : 0.3; // last note held 0.6 s
      playTone(noteT, vary(freq, 0.02), 'square', dur, vary(0.08, 0.03), 0.001);
    }
    // level 5 adds a 1.0 s high-pass noise shimmer (5 kHz, gain 0.05 -> 0.001) starting at +0.4 s
    if (l === 5) {
      playNoiseSweep(t + 0.4, 1.0, 'highpass', vary(5000, 0.05), vary(5000, 0.05), vary(1, 0.1), vary(0.05, 0.05), 0.001);
    }
  };

  Audio.newRecord = function () {
    if (!ready()) return;
    const t = ctx.currentTime;
    noteSoundStart();
    // quick 5-note run up a pentatonic scale on triangles: 659, 784, 880, 1047, 1319 Hz, 60 ms apart, each 0.2 s, gain 0.13 -> 0.001
    const pentatonicFreqs = [659, 784, 880, 1047, 1319];
    for (let j = 0; j < 5; j++) {
      const noteT = t + j * 0.06;
      playTone(noteT, vary(pentatonicFreqs[j], 0.02), 'triangle', 0.2, vary(0.13, 0.03), 0.001);
    }
    // then at +0.32 s a bright chord held 0.7 s: triangles 1047 + 1319 + 1568 Hz, gain 0.09 each -> 0.001
    const chordFreqs = [1047, 1319, 1568];
    for (let j = 0; j < 3; j++) {
      playTone(t + 0.32, vary(chordFreqs[j], 0.02), 'triangle', 0.7, vary(0.09, 0.03), 0.001);
    }
    // a band-pass noise "whoosh" 500 -> 4000 Hz, Q 1.5, 0.35 s, gain 0.9 -> 0.001
    playNoiseSweep(t + 0.32, 0.35, 'bandpass', vary(500, 0.08), vary(4000, 0.08), vary(1.5, 0.1), vary(0.9, 0.05), 0.001);
  };

  // ---- MENU / DUEL / FLOW sounds ----

  Audio.uiMove = function () {
    if (!ready()) return;
    const t = ctx.currentTime;
    noteSoundStart();
    // tiny soft tick: square 880 Hz, 0.025 s, gain 0.05 -> 0.001
    playTone(t, vary(880, 0.02), 'square', 0.025, vary(0.15, 0.08), 0.001);
  };

  Audio.uiSelect = function () {
    if (!ready()) return;
    const t = ctx.currentTime;
    noteSoundStart();
    // two quick square notes 660 Hz then 990 Hz, 45 ms apart, each 0.05 s, gain 0.08 -> 0.001
    playTone(t, vary(660, 0.02), 'square', 0.05, vary(0.12, 0.08), 0.001);
    playTone(t + 0.045, vary(990, 0.02), 'square', 0.05, vary(0.12, 0.08), 0.001);
  };

  Audio.duelWarn = function () {
    if (!ready()) return;
    const t = ctx.currentTime;
    noteSoundStart();
    // temple GONG: sine 98 Hz, 1.6 s, gain 0.45 -> 0.001
    playTone(t, vary(98, 0.03), 'sine', 1.6, vary(0.32, 0.08), 0.001);
    // sine 147 Hz (x1.5) 1.2 s gain 0.2 -> 0.001
    playTone(t, vary(147, 0.03), 'sine', 1.2, vary(0.15, 0.08), 0.001);
    // sine 247 Hz 0.8 s gain 0.1 -> 0.001
    playTone(t, vary(247, 0.03), 'sine', 0.8, vary(0.1, 0.08), 0.001);
    // low-pass noise hit 600 Hz, 0.1 s, gain 0.3 -> 0.001 at the start
    playNoiseSweep(t, 0.1, 'lowpass', vary(600, 0.08), vary(600, 0.08), vary(1.5, 0.1), vary(0.25, 0.08), 0.001);
  };

  Audio.duelHit = function (n) {
    if (!ready()) return;
    const t = ctx.currentTime;
    noteSoundStart();
    const cappedN = Math.min(n, 14);
    // square at 300 * 2^(n/14) Hz falling to 60% over 0.08 s, gain 0.12 -> 0.001
    const baseFreq = 300 * Math.pow(2, cappedN / 14);
    const endFreq = baseFreq * 0.6;
    playTone(t, vary(baseFreq, 0.03), 'square', 0.08, vary(0.3, 0.08), 0.001, vary(endFreq, 0.03));
    // low thud of the blade biting the armour (added by the manager after the level audit)
    playTone(t, vary(120, 0.05), 'sine', 0.1, vary(0.35, 0.08), 0.001, 55);
    // band-pass noise 2500 Hz, Q 4, 0.05 s, gain 0.8 -> 0.001
    playNoiseSweep(t, 0.05, 'bandpass', vary(2500, 0.08), vary(2500, 0.08), vary(4, 0.1), vary(1.6, 0.08), 0.001);
    // triangle at 4x the square frequency, 0.04 s, gain 0.05 -> 0.001
    playTone(t, vary(baseFreq * 4, 0.03), 'triangle', 0.04, vary(0.1, 0.08), 0.001);
  };

  Audio.duelFinish = function () {
    if (!ready()) return;
    const t = ctx.currentTime;
    noteSoundStart();
    // big slash whoosh: band-pass noise sweep 3000 -> 300 Hz, Q 1.2, 0.3 s, gain 1.2 -> 0.001
    playNoiseSweep(t, 0.3, 'bandpass', vary(3000, 0.08), vary(300, 0.08), vary(1.2, 0.1), vary(1.2, 0.08), 0.001);
    // heavy low boom sine 90 Hz falling to 35 Hz, 0.6 s, gain 0.6 -> 0.001
    playTone(t, vary(90, 0.03), 'sine', 0.6, vary(0.6, 0.08), 0.001, vary(35, 0.03));
    // at +0.25 s a bright triumphant chord of triangles 523 + 659 + 784 + 1047 Hz, 0.8 s, gain 0.07 each -> 0.001
    const chordFreqs = [523, 659, 784, 1047];
    for (let j = 0; j < 4; j++) {
      playTone(t + 0.25, vary(chordFreqs[j], 0.02), 'triangle', 0.8, vary(0.07, 0.03), 0.001);
    }
  };

  Audio.flowUp = function (rank) {
    if (!ready()) return;
    const t = ctx.currentTime;
    noteSoundStart();
    // band-pass noise 400 -> 3000 Hz, Q 2, 0.2 s, gain 0.6 -> 0.001
    playNoiseSweep(t, 0.2, 'bandpass', vary(400, 0.08), vary(3000, 0.08), vary(2, 0.1), vary(0.6, 0.08), 0.001);
    // rank + 1 rising square notes 50 ms apart starting at 523 Hz going up major arpeggio (523, 659, 784, 1047), each 0.12 s, gain 0.07 -> 0.001
    const arpFreqs = [523, 659, 784, 1047];
    const noteCount = Math.min(rank + 1, 4);
    for (let j = 0; j < noteCount; j++) {
      playTone(t + j * 0.05, vary(arpFreqs[j], 0.02), 'square', 0.12, vary(0.07, 0.03), 0.001);
    }
    // rank 3 (S) also adds a 0.5 s high-pass noise shimmer 6 kHz, gain 0.06 -> 0.001
    if (rank === 3) {
      playNoiseSweep(t, 0.5, 'highpass', vary(6000, 0.05), vary(6000, 0.05), vary(1, 0.1), vary(0.06, 0.05), 0.001);
    }
  };

})();
