import { describe, it, assert } from './harness.js';
import {
  ALL_PITCH_CLASSES,
  NATURAL_PITCH_CLASSES,
  chordMidiNotes,
  midiToFrequency,
  midiToLabel,
  midiToPitchClass,
  pitchClassAlias,
  pitchClassName,
  pitchClassToMidi
} from '../js/pitch.js';

describe('pitch — frequency conversion', () => {
  it('A4 (MIDI 69) is 440 Hz', () => {
    assert.close(midiToFrequency(69), 440, 1e-9);
  });

  it('C4 (MIDI 60) is about 261.63 Hz', () => {
    assert.close(midiToFrequency(60), 261.6255653, 1e-6);
  });

  it('an octave up doubles the frequency', () => {
    assert.close(midiToFrequency(72) / midiToFrequency(60), 2, 1e-9);
  });

  it('an octave down halves the frequency', () => {
    assert.close(midiToFrequency(57) / midiToFrequency(69), 0.5, 1e-9);
  });
});

describe('pitch — labels and pitch classes', () => {
  it('names accidentals with sharps and keeps a flat alias', () => {
    assert.equal(pitchClassName(1), 'C♯');
    assert.equal(pitchClassAlias(1), 'D♭');
    assert.equal(pitchClassAlias(0), null);
  });

  it('labels MIDI notes with their octave', () => {
    assert.equal(midiToLabel(60), 'C4');
    assert.equal(midiToLabel(71), 'B4');
  });

  it('round-trips a pitch class through MIDI', () => {
    for (const pc of ALL_PITCH_CLASSES) {
      assert.equal(midiToPitchClass(pitchClassToMidi(pc, 4)), pc);
    }
  });

  it('the natural set has seven pitch classes and no accidentals', () => {
    assert.equal(NATURAL_PITCH_CLASSES.length, 7);
    assert.deepEqual(NATURAL_PITCH_CLASSES, [0, 2, 4, 5, 7, 9, 11]);
  });
});

describe('pitch — chords', () => {
  it('builds a root-position major triad', () => {
    assert.deepEqual(chordMidiNotes(60, 'major'), [60, 64, 67]);
  });

  it('builds a root-position minor triad', () => {
    assert.deepEqual(chordMidiNotes(60, 'minor'), [60, 63, 67]);
  });

  it('rejects an unknown quality', () => {
    assert.throws(() => chordMidiNotes(60, 'diminished'));
  });
});
