/**
 * Pitch utilities.
 *
 * Pure functions only: no DOM, no audio, no storage. Everything here is safe to
 * call from tests without a browser environment beyond ES module support.
 */

export const A4_MIDI = 69;
export const A4_FREQUENCY = 440;

/** Canonical MVP octave for single-pitch exercises (C4-B4). */
export const DEFAULT_OCTAVE = 4;

/**
 * Pitch classes with sharp spelling as canonical and flat spelling as an alias,
 * per the recommended MVP notation decision.
 */
export const PITCH_CLASSES = [
  { pc: 0, name: 'C', alias: null, natural: true },
  { pc: 1, name: 'C♯', alias: 'D♭', natural: false },
  { pc: 2, name: 'D', alias: null, natural: true },
  { pc: 3, name: 'D♯', alias: 'E♭', natural: false },
  { pc: 4, name: 'E', alias: null, natural: true },
  { pc: 5, name: 'F', alias: null, natural: true },
  { pc: 6, name: 'F♯', alias: 'G♭', natural: false },
  { pc: 7, name: 'G', alias: null, natural: true },
  { pc: 8, name: 'G♯', alias: 'A♭', natural: false },
  { pc: 9, name: 'A', alias: null, natural: true },
  { pc: 10, name: 'A♯', alias: 'B♭', natural: false },
  { pc: 11, name: 'B', alias: null, natural: true }
];

export const NATURAL_PITCH_CLASSES = PITCH_CLASSES.filter((entry) => entry.natural).map((entry) => entry.pc);
export const ALL_PITCH_CLASSES = PITCH_CLASSES.map((entry) => entry.pc);

/** Chord recipes as semitone offsets from the root. Root position only for MVP. */
export const CHORD_QUALITIES = {
  major: { id: 'major', label: 'Major', intervals: [0, 4, 7], feel: 'bright and open' },
  minor: { id: 'minor', label: 'Minor', intervals: [0, 3, 7], feel: 'softer and darker' }
};

/** Intervals available to the curriculum, ascending from a root. */
export const INTERVALS = [
  { id: 'm2', semitones: 1, label: 'Minor 2nd', short: 'm2', hint: 'the smallest step' },
  { id: 'M2', semitones: 2, label: 'Major 2nd', short: 'M2', hint: 'a whole step' },
  { id: 'm3', semitones: 3, label: 'Minor 3rd', short: 'm3', hint: 'the sad-sounding third' },
  { id: 'M3', semitones: 4, label: 'Major 3rd', short: 'M3', hint: 'the bright third' },
  { id: 'P4', semitones: 5, label: 'Perfect 4th', short: 'P4', hint: 'strong and stable' },
  { id: 'TT', semitones: 6, label: 'Tritone', short: 'TT', hint: 'restless and tense' },
  { id: 'P5', semitones: 7, label: 'Perfect 5th', short: 'P5', hint: 'wide open and hollow' },
  { id: 'm6', semitones: 8, label: 'Minor 6th', short: 'm6', hint: 'a stretched third' },
  { id: 'M6', semitones: 9, label: 'Major 6th', short: 'M6', hint: 'warm and reaching' },
  { id: 'm7', semitones: 10, label: 'Minor 7th', short: 'm7', hint: 'almost an octave' },
  { id: 'M7', semitones: 11, label: 'Major 7th', short: 'M7', hint: 'leaning up to the octave' },
  { id: 'P8', semitones: 12, label: 'Octave', short: 'P8', hint: 'the same note, higher' }
];

/** Major-scale degrees used by the key-centre lesson. */
export const SCALE_DEGREES = [
  { id: 'd1', semitones: 0, label: '1', solfege: 'Do', hint: 'home' },
  { id: 'd2', semitones: 2, label: '2', solfege: 'Re', hint: 'one step above home' },
  { id: 'd3', semitones: 4, label: '3', solfege: 'Mi', hint: 'the bright third' },
  { id: 'd4', semitones: 5, label: '4', solfege: 'Fa', hint: 'wants to fall back' },
  { id: 'd5', semitones: 7, label: '5', solfege: 'Sol', hint: 'strong and open' },
  { id: 'd6', semitones: 9, label: '6', solfege: 'La', hint: 'gentle and floating' },
  { id: 'd7', semitones: 11, label: '7', solfege: 'Ti', hint: 'pulls up to home' }
];

/** Three-note melodic shapes used by the melody lesson. */
export const CONTOURS = [
  { id: 'up-up', label: 'Up then up', steps: [1, 1], symbol: '↗↗' },
  { id: 'up-down', label: 'Up then down', steps: [1, -1], symbol: '↗↘' },
  { id: 'down-down', label: 'Down then down', steps: [-1, -1], symbol: '↘↘' },
  { id: 'down-up', label: 'Down then up', steps: [-1, 1], symbol: '↘↗' }
];

/** Equal-temperament frequency of a MIDI note number. */
export function midiToFrequency(midi) {
  return A4_FREQUENCY * Math.pow(2, (midi - A4_MIDI) / 12);
}

/** Pitch class (0-11) of a MIDI note number. */
export function midiToPitchClass(midi) {
  return ((midi % 12) + 12) % 12;
}

/** Octave number of a MIDI note number, using the convention C4 = 60. */
export function midiToOctave(midi) {
  return Math.floor(midi / 12) - 1;
}

/** MIDI note number for a pitch class in a given octave. */
export function pitchClassToMidi(pc, octave = DEFAULT_OCTAVE) {
  return (octave + 1) * 12 + midiToPitchClass(pc);
}

/** Canonical (sharp) name of a pitch class, e.g. 1 -> "C♯". */
export function pitchClassName(pc) {
  return PITCH_CLASSES[midiToPitchClass(pc)].name;
}

/** Flat alias of a pitch class, or null for naturals. */
export function pitchClassAlias(pc) {
  return PITCH_CLASSES[midiToPitchClass(pc)].alias;
}

/** True when the pitch class has no accidental. */
export function isNatural(pc) {
  return PITCH_CLASSES[midiToPitchClass(pc)].natural;
}

/** Human label for a MIDI note including octave, e.g. "C♯4". */
export function midiToLabel(midi) {
  return `${pitchClassName(midi)}${midiToOctave(midi)}`;
}

/** Look up an interval descriptor by id. */
export function getInterval(id) {
  return INTERVALS.find((interval) => interval.id === id) || null;
}

/** Look up a scale degree descriptor by id. */
export function getScaleDegree(id) {
  return SCALE_DEGREES.find((degree) => degree.id === id) || null;
}

/** Look up a melodic contour descriptor by id. */
export function getContour(id) {
  return CONTOURS.find((contour) => contour.id === id) || null;
}

/** MIDI notes of a root-position triad. */
export function chordMidiNotes(rootMidi, qualityId) {
  const quality = CHORD_QUALITIES[qualityId];
  if (!quality) {
    throw new Error(`Unknown chord quality: ${qualityId}`);
  }
  return quality.intervals.map((semitones) => rootMidi + semitones);
}
