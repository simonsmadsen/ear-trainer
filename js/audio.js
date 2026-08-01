/**
 * Web Audio engine.
 *
 * Everything is synthesized locally with oscillators, filters and gains. No
 * audio files exist in this repository and no network request is ever made.
 *
 * A single AudioContext is created lazily, only in response to a user gesture,
 * and reused for the life of the page.
 */

import { midiToFrequency } from './pitch.js';

const ATTACK_S = 0.01;
const RELEASE_S = 0.18;
const MASTER_GAIN = 0.32;

/** A small synthesized room. No impulse-response files: it is decaying noise. */
const REVERB_SECONDS = 1.6;
const REVERB_DECAY = 2.6;
const REVERB_MIX = 0.22;

/** Cents of detune per partial. Enough to sound alive, too little to sound out of tune. */
const DETUNE_CENTS = 3;

/** Chord voices start a few milliseconds apart so the attack is not a single slab. */
const CHORD_SPREAD_MS = 7;

/** Timbre presets. Content and timbre are separate: switching this never changes an answer. */
export const INSTRUMENTS = {
  neutral: {
    id: 'neutral',
    label: 'Clear tone',
    description: 'A plain sine tone with a touch of body.',
    partials: [
      { ratio: 1, gain: 1, type: 'sine', decay: 1.2 },
      { ratio: 2, gain: 0.12, type: 'triangle', decay: 1.0 }
    ]
  },
  piano: {
    id: 'piano',
    label: 'Piano-like',
    description: 'Fast attack with layered decay.',
    partials: [
      { ratio: 1, gain: 1, type: 'sine', decay: 0.9 },
      { ratio: 2, gain: 0.4, type: 'sine', decay: 0.55 },
      { ratio: 3, gain: 0.16, type: 'sine', decay: 0.35 },
      { ratio: 4, gain: 0.08, type: 'sine', decay: 0.25 },
      { ratio: 6, gain: 0.04, type: 'sine', decay: 0.18 }
    ]
  },
  guitar: {
    id: 'guitar',
    label: 'Guitar-like',
    description: 'Brighter pluck that mellows as it rings.',
    plucked: true,
    partials: [
      { ratio: 1, gain: 0.9, type: 'sawtooth', decay: 0.8 },
      { ratio: 2, gain: 0.2, type: 'triangle', decay: 0.5 }
    ]
  }
};

export function instrumentList() {
  return Object.values(INSTRUMENTS).map(({ id, label, description }) => ({ id, label, description }));
}

function defaultContextFactory() {
  const Ctor = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  if (!Ctor) {
    throw new Error('Web Audio is not supported in this browser.');
  }
  return new Ctor();
}

/**
 * @param {object} [options]
 * @param {function} [options.contextFactory] injectable for tests
 */
export function createAudio({ contextFactory = defaultContextFactory } = {}) {
  let context = null;
  let master = null;
  let status = 'idle';
  let active = [];
  let playToken = 0;

  /**
   * Build a short impulse response from decaying noise. Nothing is downloaded;
   * a browser without ConvolverNode simply plays dry.
   */
  function createReverb(ctx) {
    if (typeof ctx.createConvolver !== 'function' || typeof ctx.createBuffer !== 'function') {
      return null;
    }
    try {
      const sampleRate = ctx.sampleRate || 44100;
      const length = Math.max(1, Math.floor(sampleRate * REVERB_SECONDS));
      const impulse = ctx.createBuffer(2, length, sampleRate);
      for (let channel = 0; channel < 2; channel += 1) {
        const data = impulse.getChannelData(channel);
        for (let i = 0; i < length; i += 1) {
          data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, REVERB_DECAY);
        }
      }
      const convolver = ctx.createConvolver();
      convolver.buffer = impulse;
      return convolver;
    } catch (error) {
      return null;
    }
  }

  function ensureContext() {
    if (context) {
      return context;
    }
    context = contextFactory();
    master = context.createGain();
    master.gain.value = MASTER_GAIN;
    master.connect(context.destination);

    const reverb = createReverb(context);
    if (reverb) {
      const wet = context.createGain();
      wet.gain.value = REVERB_MIX;
      master.connect(wet);
      wet.connect(reverb);
      reverb.connect(context.destination);
    }
    return context;
  }

  /** Create or resume the context. Must be called from a user gesture. */
  async function unlock() {
    try {
      const ctx = ensureContext();
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        await ctx.resume();
      }
      status = 'ready';
      return true;
    } catch (error) {
      status = 'unavailable';
      return false;
    }
  }

  function stop() {
    const ctx = context;
    if (!ctx) {
      return;
    }
    const now = ctx.currentTime;
    for (const node of active) {
      try {
        node.gain.gain.cancelScheduledValues(now);
        node.gain.gain.setValueAtTime(node.gain.gain.value, now);
        node.gain.gain.linearRampToValueAtTime(0, now + 0.05);
        node.osc.stop(now + 0.06);
      } catch (error) {
        /* A node that already stopped is not an error worth surfacing. */
      }
    }
    active = [];
  }

  function scheduleVoice(voice, instrument, voiceGain, startAt) {
    const ctx = context;
    const frequency = midiToFrequency(voice.midi);
    const durationS = voice.durMs / 1000;

    instrument.partials.forEach((partial, index) => {
      const osc = ctx.createOscillator();
      osc.type = partial.type;
      osc.frequency.setValueAtTime(frequency * partial.ratio, startAt);
      /* A few cents of detune per partial: real strings are never perfectly in phase. */
      if (osc.detune && typeof osc.detune.setValueAtTime === 'function') {
        osc.detune.setValueAtTime(index % 2 === 0 ? DETUNE_CENTS : -DETUNE_CENTS, startAt);
      }

      const gain = ctx.createGain();
      const peak = voiceGain * partial.gain;
      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.linearRampToValueAtTime(peak, startAt + ATTACK_S);
      gain.gain.exponentialRampToValueAtTime(
        Math.max(0.0001, peak * 0.25),
        startAt + ATTACK_S + partial.decay * durationS
      );
      gain.gain.linearRampToValueAtTime(0.0001, startAt + durationS + RELEASE_S);

      let tail = gain;
      if (instrument.plucked) {
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(Math.min(9000, frequency * 8), startAt);
        filter.frequency.exponentialRampToValueAtTime(
          Math.max(220, frequency * 2),
          startAt + durationS
        );
        gain.connect(filter);
        tail = filter;
      }

      osc.connect(gain);
      tail.connect(master);
      osc.start(startAt);
      osc.stop(startAt + durationS + RELEASE_S + 0.02);

      const record = { osc, gain };
      active.push(record);
      osc.onended = () => {
        active = active.filter((entry) => entry !== record);
        try {
          osc.disconnect();
          gain.disconnect();
          if (tail !== gain) {
            tail.disconnect();
          }
        } catch (error) {
          /* Already disconnected. */
        }
      };
    });
  }

  /**
   * Play a neutral audio spec with the chosen timbre. Any prompt still sounding
   * is faded out first, so replay never overlaps itself.
   *
   * @returns {Promise<boolean>} resolves false when audio is unavailable
   */
  async function play(audioSpec, { instrument = 'piano' } = {}) {
    const ok = await unlock();
    if (!ok || !audioSpec || !audioSpec.voices.length) {
      return false;
    }
    stop();

    const preset = INSTRUMENTS[instrument] || INSTRUMENTS.piano;
    const simultaneous = Math.max(
      1,
      audioSpec.voices.filter((voice) => voice.startMs === audioSpec.voices[0].startMs).length
    );
    const voiceGain = 1 / Math.sqrt(simultaneous + 0.5);
    const startAt = context.currentTime + 0.03;

    /* Voices that share an onset are spread by a few milliseconds. A chord whose
       notes land at exactly the same instant sounds like one hard slab. */
    const spreadCounts = new Map();
    for (const voice of audioSpec.voices) {
      const index = spreadCounts.get(voice.startMs) || 0;
      spreadCounts.set(voice.startMs, index + 1);
      const spreadS = (index * CHORD_SPREAD_MS) / 1000;
      scheduleVoice(voice, preset, voiceGain, startAt + voice.startMs / 1000 + spreadS);
    }

    const token = (playToken += 1);
    await new Promise((resolve) => setTimeout(resolve, audioSpec.totalMs + RELEASE_S * 1000));
    return token === playToken;
  }

  return {
    play,
    stop,
    unlock,
    get status() {
      return status;
    },
    get context() {
      return context;
    }
  };
}
