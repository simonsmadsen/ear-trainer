/**
 * Mastery, unlocks, spaced review, XP and the gentle streak.
 *
 * Pure functions over a plain progress record. `now` is always injected so the
 * scheduling logic is testable and never reads the clock implicitly.
 *
 * Two rules hold everywhere in this file:
 *   1. Content that has been unlocked is never relocked.
 *   2. Nothing is ever gated on time waited, money, or missed days.
 */

import {
  MASTERY_CONFIG,
  XP_PER_STAR,
  ALWAYS_AVAILABLE,
  fullSetFor,
  getLesson,
  getLessons,
  startingSetFor
} from './curriculum.js';
import { SCHEMA_VERSION } from './storage.js';

export const DEFAULT_SETTINGS = {
  difficulty: 'beginner',
  instrument: 'piano',
  earlyReaderMode: false,
  reducedSoundComplexity: false
};

export function createProgress() {
  return {
    schemaVersion: SCHEMA_VERSION,
    unlockedLessonIds: initialUnlocks(),
    masteryByLesson: {},
    xp: 0,
    cosmetics: { theme: 'studio' },
    gentleStreak: { days: 0, lastPracticeDate: null, history: [] },
    settings: { ...DEFAULT_SETTINGS }
  };
}

function initialUnlocks() {
  const firstGuided = getLessons().find((lesson) => !lesson.optional && lesson.prerequisites.length === 0);
  const ids = new Set(ALWAYS_AVAILABLE);
  if (firstGuided) {
    ids.add(firstGuided.id);
  }
  return Array.from(ids);
}

/** Fill in anything a stored payload is missing, without discarding progress. */
export function normalizeProgress(stored) {
  const base = createProgress();
  if (!stored) {
    return base;
  }
  return {
    ...base,
    ...stored,
    unlockedLessonIds: Array.from(new Set([...base.unlockedLessonIds, ...(stored.unlockedLessonIds || [])])),
    masteryByLesson: stored.masteryByLesson || {},
    gentleStreak: { ...base.gentleStreak, ...(stored.gentleStreak || {}) },
    cosmetics: { ...base.cosmetics, ...(stored.cosmetics || {}) },
    settings: { ...base.settings, ...(stored.settings || {}) }
  };
}

/* -------------------------------------------------------------------------- */
/* Mastery records                                                             */
/* -------------------------------------------------------------------------- */

function emptyItem() {
  return { attempts: 0, correct: 0, recent: [], box: 0, dueAt: 0, stars: 0 };
}

export function getLessonMastery(progress, lessonId, difficulty = 'beginner') {
  const lesson = getLesson(lessonId);
  const stored = progress.masteryByLesson[lessonId];
  if (stored && stored.activeItems && stored.activeItems.length) {
    return stored;
  }
  return {
    activeItems: lesson ? startingSetFor(lesson, difficulty) : [],
    items: stored ? stored.items || {} : {},
    completedAt: stored ? stored.completedAt || null : null
  };
}

export function getItemMastery(progress, lessonId, itemId) {
  const lessonMastery = progress.masteryByLesson[lessonId];
  const item = lessonMastery && lessonMastery.items ? lessonMastery.items[itemId] : null;
  return item ? { ...item } : emptyItem();
}

export function recentAccuracy(item) {
  if (!item.recent.length) {
    return 0;
  }
  const hits = item.recent.reduce((sum, value) => sum + (value ? 1 : 0), 0);
  return hits / item.recent.length;
}

/** Stars are earned from repeated evidence over time, never from a single lucky run. */
export function starsForItem(item) {
  const accuracy = recentAccuracy(item);
  const [one, two, three] = MASTERY_CONFIG.starAccuracy;
  if (item.attempts >= MASTERY_CONFIG.minAttemptsForTopStar && accuracy >= three) {
    return 3;
  }
  if (item.attempts >= MASTERY_CONFIG.minAttemptsForStar && accuracy >= two) {
    return 2;
  }
  if (item.attempts >= MASTERY_CONFIG.minAttemptsForStar && accuracy >= one) {
    return 1;
  }
  return 0;
}

function nextDueAt(item, correct, now) {
  const spacing = MASTERY_CONFIG.reviewSpacingMinutes;
  const box = correct
    ? Math.min(spacing.length - 1, item.box + 1)
    : Math.max(0, item.box - MASTERY_CONFIG.boxDropOnError);
  return { box, dueAt: now + spacing[box] * 60 * 1000 };
}

/* -------------------------------------------------------------------------- */
/* Recording attempts                                                          */
/* -------------------------------------------------------------------------- */

/**
 * Record one answered question.
 *
 * @returns {{progress: object, events: object}} events describe celebrations:
 *          {starsGained, newItems, unlockedLessons, lessonCompleted}
 */
export function recordAttempt(progress, { lessonId, itemId, correct, difficulty = 'beginner', now = Date.now() }) {
  const lesson = getLesson(lessonId);
  if (!lesson) {
    return { progress, events: emptyEvents() };
  }

  const lessonMastery = getLessonMastery(progress, lessonId, difficulty);
  const previous = getItemMastery(progress, lessonId, itemId);
  const previousStars = starsForItem(previous);

  const recent = previous.recent.concat([correct ? 1 : 0]).slice(-MASTERY_CONFIG.recentWindow);
  const scheduled = nextDueAt(previous, correct, now);
  const updatedItem = {
    attempts: previous.attempts + 1,
    correct: previous.correct + (correct ? 1 : 0),
    recent,
    box: scheduled.box,
    dueAt: scheduled.dueAt,
    stars: 0
  };
  updatedItem.stars = starsForItem(updatedItem);

  const items = { ...(lessonMastery.items || {}), [itemId]: updatedItem };
  const fullSet = fullSetFor(lesson, difficulty);
  const activeItems = expandActiveSet(lessonMastery.activeItems, items, fullSet);
  const newItems = activeItems.filter((id) => !lessonMastery.activeItems.includes(id));

  const complete = fullSet.every((id) => starsForItem(items[id] || emptyItem()) >= MASTERY_CONFIG.starsToComplete);
  const wasComplete = Boolean(lessonMastery.completedAt);

  const nextMastery = {
    ...progress.masteryByLesson,
    [lessonId]: {
      activeItems,
      items,
      completedAt: lessonMastery.completedAt || (complete ? now : null)
    }
  };

  const starsGained = Math.max(0, updatedItem.stars - previousStars);
  const xp = progress.xp + starsGained * XP_PER_STAR;

  let next = { ...progress, masteryByLesson: nextMastery, xp };
  const unlockedBefore = new Set(next.unlockedLessonIds);
  next = applyUnlocks(next);
  const unlockedLessons = next.unlockedLessonIds.filter((id) => !unlockedBefore.has(id));

  return {
    progress: next,
    events: {
      starsGained,
      newItems,
      unlockedLessons,
      lessonCompleted: complete && !wasComplete ? lessonId : null
    }
  };
}

function emptyEvents() {
  return { starsGained: 0, newItems: [], unlockedLessons: [], lessonCompleted: null };
}

/**
 * Introduce one new item once every active item has enough evidence. New items
 * arrive one at a time so a lesson never jumps from easy to overwhelming.
 */
export function expandActiveSet(activeItems, items, fullSet) {
  const active = activeItems.filter((id) => fullSet.includes(id));
  if (active.length >= fullSet.length) {
    return active;
  }
  const ready = active.every((id) => starsForItem(items[id] || emptyItem()) >= MASTERY_CONFIG.starsToExpand);
  if (!ready) {
    return active;
  }
  const nextItem = fullSet.find((id) => !active.includes(id));
  return nextItem ? active.concat([nextItem]) : active;
}

/** Add any lesson whose prerequisites are complete. Never removes an unlock. */
export function applyUnlocks(progress) {
  const unlocked = new Set(progress.unlockedLessonIds);
  for (const lesson of getLessons()) {
    if (unlocked.has(lesson.id)) {
      continue;
    }
    const ready = lesson.prerequisites.every((id) => isLessonComplete(progress, id));
    if (ready) {
      unlocked.add(lesson.id);
    }
  }
  return { ...progress, unlockedLessonIds: Array.from(unlocked) };
}

export function isLessonUnlocked(progress, lessonId) {
  return progress.unlockedLessonIds.includes(lessonId);
}

export function isLessonComplete(progress, lessonId) {
  const stored = progress.masteryByLesson[lessonId];
  return Boolean(stored && stored.completedAt);
}

/** 0-3 stars for a lesson: the average of its full-set item stars, rounded down. */
export function lessonStars(progress, lessonId, difficulty = 'beginner') {
  const lesson = getLesson(lessonId);
  if (!lesson) {
    return 0;
  }
  const fullSet = fullSetFor(lesson, difficulty);
  const total = fullSet.reduce((sum, id) => sum + starsForItem(getItemMastery(progress, lessonId, id)), 0);
  return Math.floor(total / fullSet.length);
}

/** The next guided lesson worth practising. */
export function currentGuidedLesson(progress) {
  const guided = getLessons().filter((lesson) => !lesson.optional);
  const next = guided.find((lesson) => isLessonUnlocked(progress, lesson.id) && !isLessonComplete(progress, lesson.id));
  return next || guided[guided.length - 1] || null;
}

/* -------------------------------------------------------------------------- */
/* Item selection and spaced review                                            */
/* -------------------------------------------------------------------------- */

/**
 * Choose the next item to ask.
 *
 * Priority: items that are due for review, then the least-confident items, with
 * enough randomness that the sequence is never memorisable. Newly introduced
 * items are weighted up so they appear often at first.
 */
export function pickItem(progress, lesson, { difficulty = 'beginner', rng = Math.random, now = Date.now(), exclude = null } = {}) {
  const mastery = getLessonMastery(progress, lesson.id, difficulty);
  const active = mastery.activeItems.length ? mastery.activeItems : startingSetFor(lesson, difficulty);
  const candidates = active.length > 1 && exclude ? active.filter((id) => id !== exclude) : active;
  const pool = candidates.length ? candidates : active;

  const weighted = pool.map((id) => {
    const item = getItemMastery(progress, lesson.id, id);
    let weight = 1;
    if (item.attempts === 0) {
      weight += 3;
    } else if (item.dueAt <= now) {
      weight += 2;
    }
    weight += Math.max(0, 3 - starsForItem(item)) * 0.75;
    return { id, weight };
  });

  const total = weighted.reduce((sum, entry) => sum + entry.weight, 0);
  let roll = rng() * total;
  for (const entry of weighted) {
    roll -= entry.weight;
    if (roll <= 0) {
      return entry.id;
    }
  }
  return weighted[weighted.length - 1].id;
}

/** Every unlocked lesson/item pair whose review is due. */
export function dueReviews(progress, { now = Date.now(), difficulty = 'beginner' } = {}) {
  const due = [];
  for (const lessonId of progress.unlockedLessonIds) {
    const lesson = getLesson(lessonId);
    if (!lesson) {
      continue;
    }
    const mastery = progress.masteryByLesson[lessonId];
    if (!mastery || !mastery.items) {
      continue;
    }
    for (const [itemId, item] of Object.entries(mastery.items)) {
      if (item.attempts > 0 && item.dueAt <= now) {
        due.push({ lessonId, itemId, stars: starsForItem(item), dueAt: item.dueAt });
      }
    }
  }
  return due.sort((a, b) => a.dueAt - b.dueAt);
}

/**
 * A Daily Mix: due reviews, the current lesson's edge, and a little confident
 * material for comfort. Never penalises a missed day; it simply adapts.
 */
export function buildDailyMix(progress, { length = 10, rng = Math.random, now = Date.now(), difficulty = 'beginner' } = {}) {
  const mix = MASTERY_CONFIG.dailyMix;
  const plan = [];
  const reviews = dueReviews(progress, { now, difficulty });
  const reviewTarget = Math.round(length * mix.review);

  for (const review of reviews.slice(0, reviewTarget)) {
    plan.push({ lessonId: review.lessonId, itemId: review.itemId });
  }

  const current = currentGuidedLesson(progress);
  const currentTarget = Math.max(0, Math.round(length * mix.current));
  if (current) {
    for (let i = 0; i < currentTarget; i += 1) {
      plan.push({ lessonId: current.id, itemId: null });
    }
  }

  const confident = progress.unlockedLessonIds
    .map((id) => getLesson(id))
    .filter((lesson) => lesson && lessonStars(progress, lesson.id, difficulty) >= 1);
  while (plan.length < length) {
    const lesson = confident.length
      ? confident[Math.floor(rng() * confident.length) % confident.length]
      : current;
    if (!lesson) {
      break;
    }
    plan.push({ lessonId: lesson.id, itemId: null });
  }

  return plan.slice(0, length);
}

/* -------------------------------------------------------------------------- */
/* XP and the gentle streak                                                    */
/* -------------------------------------------------------------------------- */

export function addXp(progress, amount) {
  return { ...progress, xp: progress.xp + Math.max(0, Math.round(amount)) };
}

export function toDateKey(timestamp) {
  const date = new Date(timestamp);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function dayDifference(aKey, bKey) {
  const a = new Date(`${aKey}T00:00:00`);
  const b = new Date(`${bKey}T00:00:00`);
  return Math.round((a - b) / (24 * 60 * 60 * 1000));
}

/**
 * Record a day of practice. A gap simply starts a new run of days: there is no
 * penalty, no warning, and nothing is lost.
 */
export function recordPracticeDay(progress, now = Date.now()) {
  const today = toDateKey(now);
  const streak = progress.gentleStreak;
  if (streak.lastPracticeDate === today) {
    return progress;
  }
  const gap = streak.lastPracticeDate ? dayDifference(today, streak.lastPracticeDate) : null;
  const days = gap === 1 ? streak.days + 1 : 1;
  const history = Array.from(new Set([...(streak.history || []), today])).slice(-90);
  return { ...progress, gentleStreak: { days, lastPracticeDate: today, history } };
}

/** A small, achievable suggestion. Missing it costs nothing. */
export function dailyQuest(progress, { now = Date.now() } = {}) {
  const due = dueReviews(progress, { now }).length;
  if (due >= 3) {
    return { id: 'review', text: `Refresh ${Math.min(due, 6)} sounds you have met before.` };
  }
  const lesson = currentGuidedLesson(progress);
  if (lesson) {
    return { id: 'lesson', text: `Play one short round of “${lesson.title}”.` };
  }
  return { id: 'free', text: 'Pick any lesson you enjoy and play one short round.' };
}
