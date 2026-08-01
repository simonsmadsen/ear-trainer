import { describe, it, assert } from './harness.js';
import { INSTRUMENTS, createAudio, instrumentList } from '../js/audio.js';
import { midiToFrequency } from '../js/pitch.js';

/** Minimal AudioContext mock: records what was scheduled, makes no sound. */
function createMockContextFactory({ withConvolver = true } = {}) {
  const state = { contexts: 0, oscillators: [], gains: [], filters: [], convolvers: [], resumed: 0 };

  function param(name) {
    const calls = [];
    return {
      name,
      value: 0,
      calls,
      setValueAtTime(value, time) {
        this.value = value;
        calls.push(['setValueAtTime', value, time]);
      },
      linearRampToValueAtTime(value, time) {
        calls.push(['linearRampToValueAtTime', value, time]);
      },
      exponentialRampToValueAtTime(value, time) {
        calls.push(['exponentialRampToValueAtTime', value, time]);
      },
      cancelScheduledValues(time) {
        calls.push(['cancelScheduledValues', time]);
      }
    };
  }

  function factory() {
    state.contexts += 1;
    const context = {
      state: 'suspended',
      currentTime: 0,
      sampleRate: 44100,
      destination: { id: 'destination' },
      async resume() {
        state.resumed += 1;
        this.state = 'running';
      },
      createGain() {
        const node = { gain: param('gain'), connect() {}, disconnect() {} };
        state.gains.push(node);
        return node;
      },
      createOscillator() {
        const node = {
          type: 'sine',
          frequency: param('frequency'),
          detune: param('detune'),
          started: null,
          stopped: null,
          stopCalls: 0,
          onended: null,
          connect() {},
          disconnect() {},
          start(time) {
            node.started = time;
          },
          stop(time) {
            node.stopped = time;
            node.stopCalls += 1;
          }
        };
        state.oscillators.push(node);
        return node;
      },
      createBiquadFilter() {
        const node = { type: 'lowpass', frequency: param('frequency'), connect() {}, disconnect() {} };
        state.filters.push(node);
        return node;
      }
    };

    if (withConvolver) {
      context.createBuffer = (channels, length) => ({
        length,
        getChannelData: () => new Float32Array(length)
      });
      context.createConvolver = () => {
        const node = { buffer: null, connect() {}, disconnect() {} };
        state.convolvers.push(node);
        return node;
      };
    }
    return context;
  }

  factory.state = state;
  return factory;
}

/** Voice envelopes are the gains that got ramped; master and reverb send are not. */
function envelopeGains(factory) {
  return factory.state.gains.filter((gain) =>
    gain.gain.calls.some((call) => call[0] === 'linearRampToValueAtTime')
  );
}

const shortNote = { voices: [{ midi: 69, startMs: 0, durMs: 10 }], totalMs: 10 };
const shortChord = {
  voices: [
    { midi: 60, startMs: 0, durMs: 10 },
    { midi: 64, startMs: 0, durMs: 10 },
    { midi: 67, startMs: 0, durMs: 10 }
  ],
  totalMs: 10
};

describe('audio — context lifecycle', () => {
  it('creates no context until something is played', async () => {
    const factory = createMockContextFactory();
    createAudio({ contextFactory: factory });
    assert.equal(factory.state.contexts, 0);
  });

  it('reuses one context across plays instead of one per note', async () => {
    const factory = createMockContextFactory();
    const audio = createAudio({ contextFactory: factory });
    await audio.play(shortNote, { instrument: 'neutral' });
    await audio.play(shortChord, { instrument: 'neutral' });
    assert.equal(factory.state.contexts, 1);
  });

  it('resumes a suspended context on the first gesture', async () => {
    const factory = createMockContextFactory();
    const audio = createAudio({ contextFactory: factory });
    await audio.play(shortNote, { instrument: 'neutral' });
    assert.equal(factory.state.resumed, 1);
    assert.equal(audio.status, 'ready');
  });

  it('reports unavailable audio instead of throwing', async () => {
    const audio = createAudio({
      contextFactory: () => {
        throw new Error('no Web Audio here');
      }
    });
    const played = await audio.play(shortNote);
    assert.notOk(played);
    assert.equal(audio.status, 'unavailable');
  });
});

describe('audio — scheduling', () => {
  it('schedules one oscillator per partial per voice', async () => {
    const factory = createMockContextFactory();
    const audio = createAudio({ contextFactory: factory });
    await audio.play(shortChord, { instrument: 'neutral' });
    assert.equal(factory.state.oscillators.length, 3 * INSTRUMENTS.neutral.partials.length);
  });

  it('tunes the fundamental to the note frequency', async () => {
    const factory = createMockContextFactory();
    const audio = createAudio({ contextFactory: factory });
    await audio.play(shortNote, { instrument: 'neutral' });
    const fundamental = factory.state.oscillators[0];
    assert.close(fundamental.frequency.value, midiToFrequency(69), 1e-6);
  });

  it('stops every oscillator it starts', async () => {
    const factory = createMockContextFactory();
    const audio = createAudio({ contextFactory: factory });
    await audio.play(shortChord, { instrument: 'piano' });
    assert.ok(factory.state.oscillators.every((osc) => osc.started !== null && osc.stopped !== null));
    assert.ok(factory.state.oscillators.every((osc) => osc.stopped > osc.started));
  });

  it('shapes every voice with an envelope so notes never click', async () => {
    const factory = createMockContextFactory();
    const audio = createAudio({ contextFactory: factory });
    await audio.play(shortNote, { instrument: 'neutral' });
    const envelopes = envelopeGains(factory);
    assert.equal(envelopes.length, INSTRUMENTS.neutral.partials.length, 'one envelope per partial');
    assert.ok(
      envelopes.every(
        (gain) =>
          gain.gain.calls.filter((call) => call[0] === 'linearRampToValueAtTime').length >= 2 &&
          gain.gain.calls.some((call) => call[0] === 'exponentialRampToValueAtTime')
      ),
      'each voice needs an attack ramp, a decay and a release'
    );
  });

  it('keeps chord voices quieter than a solo note so three voices do not clip', async () => {
    const solo = createMockContextFactory();
    const chord = createMockContextFactory();
    await createAudio({ contextFactory: solo }).play(shortNote, { instrument: 'neutral' });
    await createAudio({ contextFactory: chord }).play(shortChord, { instrument: 'neutral' });
    const peakOf = (factory) => {
      const gain = envelopeGains(factory)[0];
      return gain.gain.calls.find((call) => call[0] === 'linearRampToValueAtTime')[1];
    };
    assert.ok(peakOf(chord) < peakOf(solo));
  });

  it('adds a filter for the plucked timbre only', async () => {
    const plain = createMockContextFactory();
    const plucked = createMockContextFactory();
    await createAudio({ contextFactory: plain }).play(shortNote, { instrument: 'neutral' });
    await createAudio({ contextFactory: plucked }).play(shortNote, { instrument: 'guitar' });
    assert.equal(plain.state.filters.length, 0);
    assert.ok(plucked.state.filters.length > 0);
  });

  it('fades the previous prompt before replaying', async () => {
    const factory = createMockContextFactory();
    const audio = createAudio({ contextFactory: factory });
    await audio.play(shortNote, { instrument: 'neutral' });
    const first = factory.state.oscillators.slice();
    await audio.play(shortNote, { instrument: 'neutral' });
    assert.ok(
      first.every((osc) => osc.stopCalls >= 2),
      'the previous prompt should be stopped again before the replay starts'
    );
  });

  it('detunes partials slightly instead of stacking them perfectly in phase', async () => {
    const factory = createMockContextFactory();
    const audio = createAudio({ contextFactory: factory });
    await audio.play(shortNote, { instrument: 'piano' });
    const detunes = factory.state.oscillators.map((osc) => osc.detune.value);
    assert.ok(detunes.some((value) => value !== 0), 'partials should not all sit at 0 cents');
    assert.ok(detunes.every((value) => Math.abs(value) <= 10), 'detune must stay musically tiny');
  });

  it('spreads simultaneous chord voices by a few milliseconds', async () => {
    const factory = createMockContextFactory();
    const audio = createAudio({ contextFactory: factory });
    await audio.play(shortChord, { instrument: 'neutral' });
    const starts = Array.from(new Set(factory.state.oscillators.map((osc) => osc.started)));
    assert.equal(starts.length, 3, 'each chord voice should have its own onset');
    const ordered = starts.slice().sort((a, b) => a - b);
    assert.ok(ordered[2] - ordered[0] < 0.05, 'the spread stays under 50 ms so the chord still sounds together');
  });
});

describe('audio — room', () => {
  it('builds one synthesized reverb, with no downloaded impulse response', async () => {
    const factory = createMockContextFactory();
    const audio = createAudio({ contextFactory: factory });
    await audio.play(shortNote, { instrument: 'neutral' });
    await audio.play(shortNote, { instrument: 'neutral' });
    assert.equal(factory.state.convolvers.length, 1, 'the room is created once with the context');
    assert.ok(factory.state.convolvers[0].buffer, 'the impulse response is generated locally');
  });

  it('plays dry when the browser has no ConvolverNode', async () => {
    const factory = createMockContextFactory({ withConvolver: false });
    const audio = createAudio({ contextFactory: factory });
    const played = await audio.play(shortNote, { instrument: 'neutral' });
    assert.ok(played);
    assert.equal(factory.state.convolvers.length, 0);
  });

  it('offers the documented MVP timbres', () => {
    assert.deepEqual(
      instrumentList().map((entry) => entry.id),
      ['neutral', 'piano', 'guitar']
    );
  });
});
