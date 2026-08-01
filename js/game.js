/**
 * Pure game logic: randomness, question generation, answer evaluation and the
 * session reducer.
 *
 * Nothing in this module touches the DOM, Web Audio or localStorage. All
 * randomness arrives through an injected `rng` (a function returning a float in
 * [0, 1)) so tests can be fully deterministic.
 */

import {
  ALL_PITCH_CLASSES,
  CHORD_QUALITIES,
  CONTOURS,
  DEFAULT_OCTAVE,
  NATURAL_PITCH_CLASSES,
  chordMidiNotes,
  getContour,
  getInterval,
  getScaleDegree,
  midiToLabel,
  midiToPitchClass,
  pitchClassAlias,
  pitchClassName,
  pitchClassToMidi
} from './pitch.js';

/** Tunable durations, in milliseconds. Validated by listening, not by theory. */
export const TIMING = {
  noteMs: 900,
  chordMs: 1200,
  gapMs: 250,
  melodyNoteMs: 520,
  referenceMs: 700
};

const MAX_GENERATION_ATTEMPTS = 16;

/* -------------------------------------------------------------------------- */
/* Randomness                                                                  */
/* -------------------------------------------------------------------------- */

/** Small deterministic PRNG (mulberry32) so tests can seed generation. */
export function createRng(seed = 1) {
  let state = seed >>> 0;
  return function random() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pick(rng, items) {
  return items[Math.floor(rng() * items.length) % items.length];
}

export function shuffle(rng, items) {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/* -------------------------------------------------------------------------- */
/* Audio specifications                                                        */
/* -------------------------------------------------------------------------- */

/**
 * An audio spec is a neutral musical description: which MIDI notes sound, when
 * and for how long. It carries no timbre, so the same prompt can be replayed on
 * any instrument without changing its answer.
 */
function spec(voices) {
  const totalMs = voices.reduce((max, voice) => Math.max(max, voice.startMs + voice.durMs), 0);
  return { voices, totalMs };
}

function noteSpec(midi, { startMs = 0, durMs = TIMING.noteMs } = {}) {
  return spec([{ midi, startMs, durMs }]);
}

function sequenceSpec(midis, { durMs = TIMING.noteMs, gapMs = TIMING.gapMs } = {}) {
  return spec(
    midis.map((midi, index) => ({
      midi,
      startMs: index * (durMs + gapMs),
      durMs
    }))
  );
}

function chordSpec(midis, { startMs = 0, durMs = TIMING.chordMs } = {}) {
  return spec(midis.map((midi) => ({ midi, startMs, durMs })));
}

function mergeSpecs(...specs) {
  return spec(specs.flatMap((entry) => entry.voices));
}

function offsetSpec(source, offsetMs) {
  return spec(source.voices.map((voice) => ({ ...voice, startMs: voice.startMs + offsetMs })));
}

/* -------------------------------------------------------------------------- */
/* Pools                                                                       */
/* -------------------------------------------------------------------------- */

/** Pitch classes allowed by a difficulty label. */
export function pitchClassPool(difficulty) {
  return difficulty === 'full' ? ALL_PITCH_CLASSES.slice() : NATURAL_PITCH_CLASSES.slice();
}

export const DIFFICULTIES = [
  { id: 'beginner', label: 'Beginner', scope: 'natural notes only (C D E F G A B)' },
  { id: 'full', label: 'Full', scope: 'all 12 notes, including sharps and flats' }
];

/* -------------------------------------------------------------------------- */
/* Question generation                                                         */
/* -------------------------------------------------------------------------- */

/**
 * Kids mode leans on pictures instead of reading. Emoji are decorative: they sit
 * beside a short word and are hidden from assistive technology, so nothing
 * depends on recognising a picture.
 */
const DIGIT_EMOJI = ['0️⃣', '1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣'];

function intervalEmoji(semitones) {
  if (semitones <= 2) {
    return '🐜';
  }
  if (semitones <= 4) {
    return '🐤';
  }
  if (semitones <= 6) {
    return '🐕';
  }
  if (semitones <= 9) {
    return '🦘';
  }
  return '🚀';
}

let questionCounter = 0;

function nextQuestionId() {
  questionCounter += 1;
  return `q${questionCounter}`;
}

function pitchClassChoice(pc) {
  const alias = pitchClassAlias(pc);
  return { id: `pc${pc}`, label: pitchClassName(pc), sublabel: alias };
}

/**
 * Where a question sits on the keyboard.
 *
 * Relative-pitch lessons set a `register` range so the same interval turns up
 * high and low. A fixed register lets a learner answer from remembered absolute
 * pitch instead of the relationship, which is the skill we actually want.
 * Lessons about note *labels* keep a stable octave on purpose.
 */
function midiForPitchClass(pc, config, rng) {
  const target = midiToPitchClass(pc);
  if (!config.register) {
    return pitchClassToMidi(target, config.octave ?? DEFAULT_OCTAVE);
  }
  const [low, high] = config.register;
  const options = [];
  for (let midi = low; midi <= high; midi += 1) {
    if (midiToPitchClass(midi) === target) {
      options.push(midi);
    }
  }
  return options.length ? pick(rng, options) : pitchClassToMidi(target, DEFAULT_OCTAVE);
}

function baseRootMidi(rng, config) {
  const roots = config.roots ?? pitchClassPool(config.difficulty);
  return midiForPitchClass(pick(rng, roots), config, rng);
}

/** The C at or below a MIDI note, so a question's other voices share its register. */
function octaveBase(midi) {
  return midi - midiToPitchClass(midi);
}

const GENERATORS = {
  /* Chapter 1 — are these two sounds the same? */
  sameDifferent(config, rng, itemId) {
    const rootMidi = baseRootMidi(rng, config);
    const distance = pick(rng, [3, 4, 5, 7, 12]);
    const direction = rng() < 0.5 ? 1 : -1;
    const secondMidi = itemId === 'same' ? rootMidi : rootMidi + distance * direction;
    return {
      itemId,
      promptText: 'Listen to two notes. Are they the same sound or different?',
      shortPrompt: 'Same or different?',
      audioSpec: sequenceSpec([rootMidi, secondMidi]),
      answerUi: 'choice',
      choices: [
        { id: 'same', label: 'Same', sublabel: '=', emoji: '🔵🔵' },
        { id: 'different', label: 'Different', sublabel: '≠', emoji: '🔵🟠' }
      ],
      expectedAnswer: itemId,
      expectedLabel: itemId === 'same' ? 'Same' : 'Different',
      explanation:
        itemId === 'same'
          ? 'Both notes were the same pitch.'
          : 'The second note moved away from the first.'
    };
  },

  /* Chapter 1 — did the second note go up, down, or stay put? */
  direction(config, rng, itemId) {
    const rootMidi = baseRootMidi(rng, config);
    const distance = pick(rng, config.distances ?? [4, 5, 7, 12]);
    const delta = itemId === 'up' ? distance : itemId === 'down' ? -distance : 0;
    return {
      itemId,
      promptText: 'Listen to two notes. Did the second note go up, go down, or stay the same?',
      shortPrompt: 'Which way?',
      audioSpec: sequenceSpec([rootMidi, rootMidi + delta]),
      answerUi: 'choice',
      choices: [
        { id: 'up', label: 'Up', sublabel: '↑', emoji: '⬆️' },
        { id: 'down', label: 'Down', sublabel: '↓', emoji: '⬇️' },
        { id: 'same', label: 'Same', sublabel: '=', emoji: '🟰' }
      ],
      expectedAnswer: itemId,
      expectedLabel: itemId === 'up' ? 'Up' : itemId === 'down' ? 'Down' : 'Same',
      explanation:
        itemId === 'same'
          ? 'The second note stayed on the same pitch.'
          : `The second note moved ${itemId} by ${distance} semitones.`
    };
  },

  /* Chapter 2 — which of these notes matches the reference? */
  match(config, rng) {
    const pool = shuffle(rng, config.roots ?? pitchClassPool(config.difficulty));
    const targetPc = pool[0];
    const decoys = pool.slice(1, 3);
    const targetMidi = midiForPitchClass(targetPc, config, rng);
    /* Every candidate shares the target's octave, so the task is pitch, not register. */
    const base = octaveBase(targetMidi);
    const options = shuffle(
      rng,
      [targetPc, ...decoys].map((pc, index) => ({
        id: `option${index}`,
        pc,
        midi: base + midiToPitchClass(pc)
      }))
    ).map((option, index) => ({ ...option, id: `option${index}`, label: `Sound ${index + 1}` }));
    const target = options.find((option) => option.pc === targetPc);
    return {
      itemId: 'match',
      promptText: 'Play the reference note, then play each sound. Which one matches the reference?',
      shortPrompt: 'Find the same sound',
      audioSpec: noteSpec(targetMidi),
      referenceLabel: 'Reference note',
      answerUi: 'audioChoice',
      choices: options.map((option, index) => ({
        id: option.id,
        label: option.label,
        sublabel: null,
        emoji: DIGIT_EMOJI[index + 1]
      })),
      audioChoices: options.map((option) => ({ id: option.id, audioSpec: noteSpec(option.midi) })),
      expectedAnswer: target.id,
      expectedLabel: target.label,
      explanation: `The reference was ${midiToLabel(targetMidi)}.`
    };
  },

  /* Chapter 3 — name the distance between two notes. */
  interval(config, rng, itemId) {
    const interval = getInterval(itemId);
    const rootMidi = baseRootMidi(rng, config);
    const descending = config.allowDescending && rng() < 0.35;
    const secondMidi = rootMidi + (descending ? -interval.semitones : interval.semitones);
    const midis = descending ? [rootMidi, secondMidi] : [rootMidi, secondMidi];
    return {
      itemId,
      promptText: descending
        ? 'Two notes, played downwards. How far apart are they?'
        : 'Two notes, played upwards. How far apart are they?',
      shortPrompt: 'How far?',
      audioSpec: sequenceSpec(midis),
      answerUi: 'choice',
      choices: (config.items ?? []).map((id) => {
        const entry = getInterval(id);
        return { id, label: entry.label, sublabel: entry.short, emoji: intervalEmoji(entry.semitones) };
      }),
      expectedAnswer: itemId,
      expectedLabel: interval.label,
      explanation: `${interval.label} — ${interval.hint} (${interval.semitones} semitones).`
    };
  },

  /* Chapter 4 — major or minor, against a supplied root. */
  chordQuality(config, rng, itemId) {
    const rootMidi = baseRootMidi(rng, config);
    const reference = noteSpec(rootMidi, { durMs: TIMING.referenceMs });
    const chord = offsetSpec(chordSpec(chordMidiNotes(rootMidi, itemId)), TIMING.referenceMs + TIMING.gapMs);
    const quality = CHORD_QUALITIES[itemId];
    return {
      itemId,
      promptText: 'You will hear the root note, then a chord built on it. Is the chord major or minor?',
      shortPrompt: 'Bright or dark?',
      audioSpec: mergeSpecs(reference, chord),
      answerUi: 'choice',
      choices: [
        { id: 'major', label: 'Major', sublabel: 'bright', emoji: '☀️' },
        { id: 'minor', label: 'Minor', sublabel: 'darker', emoji: '🌧️' }
      ],
      expectedAnswer: itemId,
      expectedLabel: quality.label,
      explanation: `${quality.label} — ${quality.feel}. The middle note sits ${
        itemId === 'major' ? 'four' : 'three'
      } semitones above the root.`
    };
  },

  /* Chapter 4 — full chord naming: root plus quality. */
  chordId(config, rng, itemId) {
    const roots = config.roots ?? pitchClassPool(config.difficulty);
    const rootPc = pick(rng, roots);
    const octave = config.octave ?? DEFAULT_OCTAVE;
    const rootMidi = pitchClassToMidi(rootPc, octave);
    const quality = CHORD_QUALITIES[itemId];
    return {
      itemId,
      promptText: 'Listen to the chord. Choose its root note, then choose major or minor.',
      shortPrompt: 'Which chord?',
      audioSpec: chordSpec(chordMidiNotes(rootMidi, itemId)),
      answerUi: 'rootQuality',
      choices: roots.map(pitchClassChoice),
      qualityChoices: [
        { id: 'major', label: 'Major', sublabel: 'bright', emoji: '☀️' },
        { id: 'minor', label: 'Minor', sublabel: 'darker', emoji: '🌧️' }
      ],
      expectedAnswer: `pc${rootPc}:${itemId}`,
      expectedLabel: `${pitchClassName(rootPc)} ${quality.label}`,
      explanation: `The chord was ${pitchClassName(rootPc)} ${quality.label.toLowerCase()} — ${quality.feel}.`
    };
  },

  /* Chapter 5 — scale degree against an established key centre. */
  scaleDegree(config, rng, itemId) {
    const degree = getScaleDegree(itemId);
    const tonicMidi = baseRootMidi(rng, config);
    const tonicChord = chordSpec(chordMidiNotes(tonicMidi, 'major'), { durMs: TIMING.chordMs });
    const target = offsetSpec(noteSpec(tonicMidi + degree.semitones), TIMING.chordMs + TIMING.gapMs);
    return {
      itemId,
      promptText: 'The key centre sounds first, then one note of the scale. Which scale degree was it?',
      shortPrompt: 'Which step?',
      audioSpec: mergeSpecs(tonicChord, target),
      answerUi: 'choice',
      choices: (config.items ?? []).map((id) => {
        const entry = getScaleDegree(id);
        return {
          id,
          label: entry.label,
          sublabel: entry.solfege,
          emoji: id === 'd1' ? '🏠' : DIGIT_EMOJI[Number(entry.label)]
        };
      }),
      expectedAnswer: itemId,
      expectedLabel: `${degree.label} (${degree.solfege})`,
      explanation: `Degree ${degree.label} — ${degree.solfege}, ${degree.hint}.`
    };
  },

  /* Chapter 6 — shape of a short melodic pattern. */
  contour(config, rng, itemId) {
    const contour = getContour(itemId);
    const startMidi = baseRootMidi(rng, config);
    const midis = [startMidi];
    for (const step of contour.steps) {
      const distance = pick(rng, [2, 3, 4, 5, 7]);
      midis.push(midis[midis.length - 1] + step * distance);
    }
    return {
      itemId,
      promptText: 'Listen to three notes. What shape did the melody make?',
      shortPrompt: 'Which shape?',
      audioSpec: sequenceSpec(midis, { durMs: TIMING.melodyNoteMs, gapMs: 90 }),
      answerUi: 'choice',
      choices: CONTOURS.filter((entry) => (config.items ?? []).includes(entry.id)).map((entry) => ({
        id: entry.id,
        label: entry.label,
        sublabel: entry.symbol,
        emoji: entry.steps.map((step) => (step > 0 ? '⬆️' : '⬇️')).join('')
      })),
      expectedAnswer: itemId,
      expectedLabel: contour.label,
      explanation: `The melody went ${contour.label.toLowerCase()} (${contour.symbol}).`
    };
  },

  /*
   * Chapter 7 — check a suggested note instead of naming one.
   *
   * The home note sounds first, then a candidate. The learner only has to judge
   * "yes, that is the note" or "that sat above / below it", which is a much
   * smaller job than picking one name out of twelve — and because the home note
   * is given, it is a relative-pitch judgement rather than absolute recall.
   */
  noteCheck(config, rng, itemId) {
    const pool = config.roots ?? pitchClassPool(config.difficulty);
    const requested = Number(String(itemId).replace('pc', ''));
    const targetPc = pool.includes(requested) ? requested : pick(rng, pool);
    const octave = config.octave ?? DEFAULT_OCTAVE;
    const anchorMidi = pitchClassToMidi(config.anchorPc ?? 0, octave);
    const targetMidi = pitchClassToMidi(targetPc, octave);

    const roll = rng();
    const distance = pick(rng, config.missDistances ?? [1, 2]);
    const verdict = roll < 0.4 ? 'yes' : roll < 0.7 ? 'high' : 'low';
    const offset = verdict === 'yes' ? 0 : verdict === 'high' ? distance : -distance;
    const soundedMidi = targetMidi + offset;

    const targetName = pitchClassName(targetPc);
    const anchorName = pitchClassName(config.anchorPc ?? 0);
    const semitones = Math.abs(offset);
    const step = `${semitones} semitone${semitones === 1 ? '' : 's'}`;

    return {
      itemId: `pc${targetPc}`,
      promptText: `The home note ${anchorName} sounds first, then one more note. Was that second note ${targetName}?`,
      shortPrompt: `Was it ${targetName}?`,
      targetLabel: targetName,
      audioSpec: mergeSpecs(
        noteSpec(anchorMidi, { durMs: TIMING.referenceMs }),
        offsetSpec(noteSpec(soundedMidi), TIMING.referenceMs + TIMING.gapMs)
      ),
      answerUi: 'choice',
      choices: [
        { id: 'yes', label: 'Yes', sublabel: `that was ${targetName}`, emoji: '✅' },
        { id: 'high', label: 'Too high', sublabel: 'above it', emoji: '⬆️' },
        { id: 'low', label: 'Too low', sublabel: 'below it', emoji: '⬇️' }
      ],
      expectedAnswer: verdict,
      /* Repeat prevention keys on note *and* verdict, so "yes" never becomes
         predictable by elimination. */
      repeatKey: `pc${targetPc}:${verdict}`,
      expectedLabel:
        verdict === 'yes'
          ? `Yes — that was ${targetName}`
          : `${verdict === 'high' ? 'Too high' : 'Too low'} — that was ${pitchClassName(soundedMidi)}`,
      explanation:
        verdict === 'yes'
          ? `That really was ${targetName}, ${midiToLabel(soundedMidi)}.`
          : `You were listening for ${targetName}. It sounded ${midiToLabel(soundedMidi)}, ${step} ${
              verdict === 'high' ? 'above' : 'below'
            }.`
    };
  },

  /* Optional playful chapter — isolated note naming (absolute-pitch style play). */
  noteName(config, rng, itemId) {
    const pool = config.roots ?? pitchClassPool(config.difficulty);
    const pc = Number(String(itemId).replace('pc', ''));
    const usablePc = pool.includes(pc) ? pc : pick(rng, pool);
    const octave = config.octave ?? DEFAULT_OCTAVE;
    const midi = pitchClassToMidi(usablePc, octave);
    return {
      itemId: `pc${usablePc}`,
      promptText: 'Listen to the single note. Which note name is it?',
      shortPrompt: 'Which note?',
      audioSpec: noteSpec(midi),
      answerUi: 'choice',
      choices: pool.map(pitchClassChoice),
      expectedAnswer: `pc${usablePc}`,
      expectedLabel: pitchClassName(usablePc),
      explanation: `That was ${midiToLabel(midi)}. Naming single notes with no reference is absolute-pitch play, not relative pitch.`
    };
  }
};

export function questionKinds() {
  return Object.keys(GENERATORS);
}

/**
 * Build one question.
 *
 * @param {object} config  {kind, items, roots?, octave?, difficulty?, ...}
 * @param {function} rng   float in [0,1)
 * @param {object} options {itemId?, previousAnswer?}
 */
export function generateQuestion(config, rng, options = {}) {
  const generator = GENERATORS[config.kind];
  if (!generator) {
    throw new Error(`Unknown question kind: ${config.kind}`);
  }
  const items = config.items ?? [];
  const requestedItem = options.itemId ?? (items.length ? pick(rng, items) : null);
  const canVary = items.length > 1 || config.kind === 'chordId' || config.kind === 'match';

  let built = null;
  for (let attempt = 0; attempt < MAX_GENERATION_ATTEMPTS; attempt += 1) {
    const itemId = attempt === 0 || options.itemId ? requestedItem : pick(rng, items);
    built = generator(config, rng, itemId);
    const repeats = options.previousAnswer && repeatKeyOf(built) === options.previousAnswer;
    if (!repeats || !canVary) {
      break;
    }
  }

  return {
    id: nextQuestionId(),
    kind: config.kind,
    lessonId: config.lessonId ?? null,
    difficulty: config.difficulty ?? null,
    ...built
  };
}

/**
 * What "the same question again" means for repeat prevention. Most kinds are
 * identified by their answer; kinds with few possible answers supply their own
 * key so alternating answers never become guessable.
 */
export function repeatKeyOf(question) {
  return question ? question.repeatKey ?? question.expectedAnswer : null;
}

/* -------------------------------------------------------------------------- */
/* Evaluation                                                                  */
/* -------------------------------------------------------------------------- */

/** True when the submitted answer id matches the question's expected answer. */
export function isCorrect(question, answerId) {
  return Boolean(question) && question.expectedAnswer === answerId;
}

export function evaluateAnswer(question, answerId) {
  const correct = isCorrect(question, answerId);
  return {
    correct,
    answerId,
    expectedAnswer: question.expectedAnswer,
    expectedLabel: question.expectedLabel,
    explanation: question.explanation
  };
}

/* -------------------------------------------------------------------------- */
/* Session reducer                                                             */
/* -------------------------------------------------------------------------- */

export const SESSION_LENGTH = 10;

export function createSession({ source, lessonId, title, total = SESSION_LENGTH, question = null }) {
  return {
    source,
    lessonId,
    title,
    total,
    index: 0,
    question,
    selectedAnswer: null,
    pendingRoot: null,
    pendingQuality: null,
    result: null,
    score: 0,
    answered: 0,
    streak: 0,
    bestStreak: 0,
    xpEarned: 0,
    history: []
  };
}

/** Root selection for the two-step chord answer. Does not evaluate anything. */
export function selectRoot(session, rootId) {
  if (session.result) {
    return session;
  }
  return { ...session, pendingRoot: rootId };
}

export const XP = {
  perAttempt: 4,
  perCorrect: 8
};

/**
 * Evaluate the current question exactly once. Re-submitting after a result
 * exists is a no-op, which is what prevents double scoring.
 */
export function applyAnswer(session, answerId) {
  if (!session.question || session.result) {
    return session;
  }
  const result = evaluateAnswer(session.question, answerId);
  const streak = result.correct ? session.streak + 1 : 0;
  return {
    ...session,
    selectedAnswer: answerId,
    pendingRoot: session.pendingRoot,
    pendingQuality: session.pendingQuality,
    result,
    score: session.score + (result.correct ? 1 : 0),
    answered: session.answered + 1,
    streak,
    bestStreak: Math.max(session.bestStreak, streak),
    xpEarned: session.xpEarned + XP.perAttempt + (result.correct ? XP.perCorrect : 0),
    history: session.history.concat([
      {
        questionId: session.question.id,
        lessonId: session.question.lessonId,
        itemId: session.question.itemId,
        correct: result.correct
      }
    ])
  };
}

/** Advance to the next question. The caller supplies the freshly built question. */
export function advance(session, question) {
  return {
    ...session,
    index: session.index + 1,
    question,
    selectedAnswer: null,
    pendingRoot: null,
    pendingQuality: null,
    result: null
  };
}

export function isSessionComplete(session) {
  return session.answered >= session.total;
}
