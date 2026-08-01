/**
 * Curriculum: chapters, lessons and the expanding active-set rules.
 *
 * Every number here is a hypothesis to validate with learners, not pedagogical
 * truth, so thresholds live in named configuration rather than inline literals.
 */

import { NATURAL_PITCH_CLASSES, ALL_PITCH_CLASSES } from './pitch.js';

/** Mastery / unlock parameters. Tune these from observation. */
export const MASTERY_CONFIG = {
  /** How many recent attempts count toward accuracy. */
  recentWindow: 8,
  /** Attempts required before an item can earn its first star. */
  minAttemptsForStar: 4,
  /** Recent accuracy needed for 1, 2 and 3 stars. */
  starAccuracy: [0.6, 0.8, 0.92],
  /** Attempts required for the top star, so luck alone cannot reach it. */
  minAttemptsForTopStar: 8,
  /** Stars an item needs before the lesson may introduce a new item. */
  starsToExpand: 1,
  /** Stars every item in the full set needs before the lesson counts as complete. */
  starsToComplete: 2,
  /** Spaced review spacing in minutes, indexed by confidence box. */
  reviewSpacingMinutes: [0, 10, 60, 60 * 8, 60 * 24, 60 * 72],
  /** A wrong answer drops the item this many boxes (never below zero). */
  boxDropOnError: 2,
  /** Share of a Daily Mix drawn from due reviews, current edge, and confident material. */
  dailyMix: { review: 0.5, current: 0.35, confident: 0.15 }
};

export const XP_PER_STAR = 25;

/** Lessons that are always available: playful extras outside the guided gate. */
export const ALWAYS_AVAILABLE = ['note-names', 'note-check', 'chord-naming'];

const CHAPTERS = [
  {
    id: 'listening',
    emoji: '👂',
    title: 'Chapter 1 · First listening',
    blurb: 'Big, obvious differences. Very little reading required.',
    earlyReaderFriendly: true
  },
  {
    id: 'matching',
    emoji: '🎯',
    title: 'Chapter 2 · Matching pitch',
    blurb: 'Hold a sound in your head and find it again.'
  },
  {
    id: 'intervals',
    emoji: '📏',
    title: 'Chapter 3 · Distances',
    blurb: 'The space between two notes — the heart of relative pitch.'
  },
  {
    id: 'colour',
    emoji: '🎨',
    title: 'Chapter 4 · Chord colour',
    blurb: 'Major and minor, first by feel, then by name.'
  },
  {
    id: 'key',
    emoji: '🏠',
    title: 'Chapter 5 · Key centre',
    blurb: 'Hear where home is, and how each note leans toward it.'
  },
  {
    id: 'melody',
    emoji: '🎶',
    title: 'Chapter 6 · Little melodies',
    blurb: 'Follow the shape of a short phrase.'
  },
  {
    id: 'play',
    emoji: '🎲',
    title: 'Chapter 7 · Just for fun',
    blurb: 'Optional note-name games. Playful, not the main path.'
  }
];

/**
 * Lessons.
 *
 * `fullSet` is everything the lesson eventually teaches; `startingSet` is the
 * smallest useful contrast. The active set grows by one item as mastery allows.
 */
const LESSONS = [
  {
    id: 'same-different',
    emoji: '👯',
    chapterId: 'listening',
    title: 'Same or different',
    skill: 'Notice whether two sounds are identical.',
    prerequisites: [],
    earlyReader: true,
    questionConfig: {
      kind: 'sameDifferent',
      roots: NATURAL_PITCH_CLASSES,
      register: [55, 76]
    },
    fullSet: ['same', 'different'],
    startingSet: ['same', 'different'],
    itemLabels: { same: 'Same', different: 'Different' }
  },
  {
    id: 'up-down',
    emoji: '↕️',
    chapterId: 'listening',
    title: 'Up, down, or same',
    skill: 'Hear the direction a melody moves.',
    prerequisites: ['same-different'],
    earlyReader: true,
    questionConfig: {
      kind: 'direction',
      roots: NATURAL_PITCH_CLASSES,
      distances: [4, 5, 7, 12],
      register: [55, 74]
    },
    fullSet: ['up', 'down', 'same'],
    startingSet: ['up', 'down'],
    itemLabels: { up: 'Up', down: 'Down', same: 'Same' }
  },
  {
    id: 'pitch-match',
    emoji: '🎯',
    chapterId: 'matching',
    title: 'Find the matching note',
    skill: 'Compare a remembered pitch against choices you can replay.',
    prerequisites: ['up-down'],
    questionConfig: {
      kind: 'match',
      roots: NATURAL_PITCH_CLASSES,
      register: [55, 74]
    },
    fullSet: ['match'],
    startingSet: ['match'],
    itemLabels: { match: 'Matching pitch' }
  },
  {
    id: 'wide-intervals',
    emoji: '📏',
    chapterId: 'intervals',
    title: 'Near and far',
    skill: 'Separate a tiny step from wide, open leaps.',
    prerequisites: ['pitch-match'],
    questionConfig: {
      kind: 'interval',
      roots: NATURAL_PITCH_CLASSES,
      register: [52, 69]
    },
    fullSet: ['m2', 'P5', 'P8', 'P4'],
    startingSet: ['m2', 'P5'],
    itemLabelsFrom: 'interval'
  },
  {
    id: 'thirds',
    emoji: '🎨',
    chapterId: 'intervals',
    title: 'Thirds and friends',
    skill: 'Tell the bright third from the darker one.',
    prerequisites: ['wide-intervals'],
    questionConfig: {
      kind: 'interval',
      roots: NATURAL_PITCH_CLASSES,
      register: [52, 71]
    },
    fullSet: ['M3', 'm3', 'P4', 'P5', 'M6'],
    startingSet: ['M3', 'm3'],
    itemLabelsFrom: 'interval'
  },
  {
    id: 'chord-colour',
    emoji: '☀️',
    chapterId: 'colour',
    title: 'Major or minor',
    skill: 'Hear chord quality against a supplied root.',
    prerequisites: ['thirds'],
    questionConfig: {
      kind: 'chordQuality',
      roots: NATURAL_PITCH_CLASSES,
      register: [48, 65]
    },
    fullSet: ['major', 'minor'],
    startingSet: ['major', 'minor'],
    itemLabels: { major: 'Major', minor: 'Minor' }
  },
  {
    id: 'chord-naming',
    emoji: '🎹',
    chapterId: 'colour',
    title: 'Name the chord',
    skill: 'Identify root and quality together. Root naming is the harder, playful half.',
    prerequisites: ['chord-colour'],
    supportsDifficulty: true,
    difficultyRoots: { beginner: NATURAL_PITCH_CLASSES, full: ALL_PITCH_CLASSES },
    questionConfig: {
      kind: 'chordId',
      octave: 4
    },
    fullSet: ['major', 'minor'],
    startingSet: ['major', 'minor'],
    itemLabels: { major: 'Major', minor: 'Minor' }
  },
  {
    id: 'scale-degrees',
    emoji: '🏠',
    chapterId: 'key',
    title: 'Where is home?',
    skill: 'Place a note against an established key centre.',
    prerequisites: ['chord-colour'],
    questionConfig: {
      kind: 'scaleDegree',
      roots: NATURAL_PITCH_CLASSES,
      register: [48, 62]
    },
    fullSet: ['d1', 'd5', 'd3', 'd7', 'd2', 'd4', 'd6'],
    startingSet: ['d1', 'd5'],
    itemLabelsFrom: 'degree'
  },
  {
    id: 'melody-shapes',
    emoji: '🎶',
    chapterId: 'melody',
    title: 'Melody shapes',
    skill: 'Follow the contour of a three-note phrase.',
    prerequisites: ['scale-degrees'],
    questionConfig: {
      kind: 'contour',
      roots: NATURAL_PITCH_CLASSES,
      register: [55, 69]
    },
    fullSet: ['up-up', 'up-down', 'down-down', 'down-up'],
    startingSet: ['up-up', 'down-down'],
    itemLabelsFrom: 'contour'
  },
  {
    id: 'note-check',
    emoji: '✅',
    chapterId: 'play',
    title: 'Was it that note?',
    skill: 'Judge whether a sound matches the note you were shown. Easier than naming it, because the home note is given first.',
    prerequisites: [],
    optional: true,
    supportsDifficulty: true,
    difficultyRoots: { beginner: NATURAL_PITCH_CLASSES, full: ALL_PITCH_CLASSES },
    questionConfig: {
      kind: 'noteCheck',
      octave: 4,
      anchorPc: 0,
      missDistances: [1, 2]
    },
    fullSetByDifficulty: {
      beginner: NATURAL_PITCH_CLASSES.map((pc) => `pc${pc}`),
      full: ALL_PITCH_CLASSES.map((pc) => `pc${pc}`)
    },
    startingSetSize: 3,
    itemLabelsFrom: 'pitchClass'
  },
  {
    id: 'note-names',
    emoji: '🔤',
    chapterId: 'play',
    title: 'Note names',
    skill: 'Name a single note with no reference. This trains note recall, not relative pitch.',
    prerequisites: [],
    optional: true,
    supportsDifficulty: true,
    difficultyRoots: { beginner: NATURAL_PITCH_CLASSES, full: ALL_PITCH_CLASSES },
    questionConfig: {
      kind: 'noteName',
      octave: 4
    },
    fullSetByDifficulty: {
      beginner: NATURAL_PITCH_CLASSES.map((pc) => `pc${pc}`),
      full: ALL_PITCH_CLASSES.map((pc) => `pc${pc}`)
    },
    startingSetSize: 3,
    itemLabelsFrom: 'pitchClass'
  }
];

export function getChapters() {
  return CHAPTERS.slice();
}

export function getLessons() {
  return LESSONS.slice();
}

export function getLesson(lessonId) {
  return LESSONS.find((lesson) => lesson.id === lessonId) || null;
}

export function getChapter(chapterId) {
  return CHAPTERS.find((chapter) => chapter.id === chapterId) || null;
}

export function lessonsInChapter(chapterId) {
  return LESSONS.filter((lesson) => lesson.chapterId === chapterId);
}

/** Lessons in guided-path order. */
export function guidedOrder() {
  return LESSONS.filter((lesson) => !lesson.optional).map((lesson) => lesson.id);
}

/** The lesson's full item set for the given difficulty. */
export function fullSetFor(lesson, difficulty = 'beginner') {
  if (lesson.fullSetByDifficulty) {
    return (lesson.fullSetByDifficulty[difficulty] || lesson.fullSetByDifficulty.beginner).slice();
  }
  return lesson.fullSet.slice();
}

/** The smallest starting set for the given difficulty. */
export function startingSetFor(lesson, difficulty = 'beginner') {
  if (lesson.startingSet) {
    return lesson.startingSet.slice();
  }
  return fullSetFor(lesson, difficulty).slice(0, lesson.startingSetSize ?? 2);
}

/** Question config for a lesson at a difficulty, with the active item set applied. */
export function questionConfigFor(lesson, { difficulty = 'beginner', activeItems } = {}) {
  const config = {
    ...lesson.questionConfig,
    lessonId: lesson.id,
    difficulty,
    items: activeItems && activeItems.length ? activeItems.slice() : startingSetFor(lesson, difficulty)
  };
  if (lesson.supportsDifficulty && lesson.difficultyRoots) {
    config.roots = (lesson.difficultyRoots[difficulty] || lesson.difficultyRoots.beginner).slice();
  }
  return config;
}
