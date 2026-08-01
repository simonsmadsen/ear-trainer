import { describe, it, assert } from './harness.js';
import {
  buildDailyMix,
  createProgress,
  currentGuidedLesson,
  dueReviews,
  getItemMastery,
  getLessonMastery,
  isLessonComplete,
  isLessonUnlocked,
  lessonStars,
  pickItem,
  recordAttempt,
  recordPracticeDay,
  starsForItem,
  toDateKey
} from '../js/progress.js';
import { MASTERY_CONFIG, getLesson } from '../js/curriculum.js';

const T0 = new Date('2026-03-01T09:00:00Z').getTime();
const DAY = 24 * 60 * 60 * 1000;

function answerRepeatedly(progress, { lessonId, itemId, correct, times, now = T0 }) {
  let current = progress;
  for (let i = 0; i < times; i += 1) {
    current = recordAttempt(current, { lessonId, itemId, correct, now: now + i * 1000 }).progress;
  }
  return current;
}

describe('progress — mastery and stars', () => {
  it('starts with no stars and no attempts', () => {
    const progress = createProgress();
    const item = getItemMastery(progress, 'same-different', 'same');
    assert.equal(item.attempts, 0);
    assert.equal(starsForItem(item), 0);
  });

  it('needs repeated evidence before awarding a star', () => {
    let progress = createProgress();
    progress = answerRepeatedly(progress, { lessonId: 'same-different', itemId: 'same', correct: true, times: 2 });
    assert.equal(starsForItem(getItemMastery(progress, 'same-different', 'same')), 0, 'a lucky pair should not earn a star');
    progress = answerRepeatedly(progress, { lessonId: 'same-different', itemId: 'same', correct: true, times: 2 });
    assert.ok(starsForItem(getItemMastery(progress, 'same-different', 'same')) >= 1);
  });

  it('reaches the top star only with sustained accuracy', () => {
    let progress = createProgress();
    progress = answerRepeatedly(progress, {
      lessonId: 'same-different',
      itemId: 'same',
      correct: true,
      times: MASTERY_CONFIG.minAttemptsForTopStar
    });
    assert.equal(starsForItem(getItemMastery(progress, 'same-different', 'same')), 3);
  });

  it('records wrong answers without losing earlier attempts', () => {
    let progress = createProgress();
    progress = answerRepeatedly(progress, { lessonId: 'same-different', itemId: 'same', correct: true, times: 4 });
    progress = recordAttempt(progress, { lessonId: 'same-different', itemId: 'same', correct: false, now: T0 }).progress;
    const item = getItemMastery(progress, 'same-different', 'same');
    assert.equal(item.attempts, 5);
    assert.equal(item.correct, 4);
  });
});

describe('progress — expanding sets and unlocks', () => {
  it('adds one new sound once the active set has evidence', () => {
    let progress = createProgress();
    const lesson = getLesson('up-down');
    const before = getLessonMastery(progress, lesson.id).activeItems;
    assert.equal(before.length, 2);

    for (const itemId of before) {
      progress = answerRepeatedly(progress, { lessonId: lesson.id, itemId, correct: true, times: 4 });
    }
    const after = getLessonMastery(progress, lesson.id).activeItems;
    assert.equal(after.length, 3, 'one new item should have joined the set');
  });

  it('unlocks the next lesson only when the current one is complete', () => {
    let progress = createProgress();
    assert.ok(isLessonUnlocked(progress, 'same-different'));
    assert.notOk(isLessonUnlocked(progress, 'up-down'));

    for (const itemId of ['same', 'different']) {
      progress = answerRepeatedly(progress, { lessonId: 'same-different', itemId, correct: true, times: 6 });
    }
    assert.ok(isLessonComplete(progress, 'same-different'));
    assert.ok(isLessonUnlocked(progress, 'up-down'));
  });

  it('never relocks a lesson after a dip in performance', () => {
    let progress = createProgress();
    for (const itemId of ['same', 'different']) {
      progress = answerRepeatedly(progress, { lessonId: 'same-different', itemId, correct: true, times: 6 });
    }
    progress = answerRepeatedly(progress, { lessonId: 'same-different', itemId: 'same', correct: false, times: 10 });
    assert.ok(isLessonUnlocked(progress, 'up-down'), 'unlocked content must stay unlocked');
    assert.ok(isLessonComplete(progress, 'same-different'), 'completion is not revoked');
  });

  it('keeps the playful note-name lesson available from the start', () => {
    const progress = createProgress();
    assert.ok(isLessonUnlocked(progress, 'note-names'));
    assert.ok(isLessonUnlocked(progress, 'chord-naming'));
  });

  it('reports the current guided lesson', () => {
    const progress = createProgress();
    assert.equal(currentGuidedLesson(progress).id, 'same-different');
  });

  it('summarises a lesson with 0-3 stars', () => {
    let progress = createProgress();
    for (const itemId of ['same', 'different']) {
      progress = answerRepeatedly(progress, { lessonId: 'same-different', itemId, correct: true, times: 8 });
    }
    assert.equal(lessonStars(progress, 'same-different'), 3);
  });
});

describe('progress — spaced review', () => {
  it('schedules a correct item further into the future than a wrong one', () => {
    const correct = recordAttempt(createProgress(), {
      lessonId: 'same-different',
      itemId: 'same',
      correct: true,
      now: T0
    }).progress;
    const wrong = recordAttempt(createProgress(), {
      lessonId: 'same-different',
      itemId: 'same',
      correct: false,
      now: T0
    }).progress;
    assert.ok(
      getItemMastery(correct, 'same-different', 'same').dueAt > getItemMastery(wrong, 'same-different', 'same').dueAt
    );
  });

  it('brings an item back sooner after a mistake', () => {
    let progress = answerRepeatedly(createProgress(), {
      lessonId: 'same-different',
      itemId: 'same',
      correct: true,
      times: 4
    });
    const confident = getItemMastery(progress, 'same-different', 'same').dueAt;
    progress = recordAttempt(progress, { lessonId: 'same-different', itemId: 'same', correct: false, now: T0 }).progress;
    assert.ok(getItemMastery(progress, 'same-different', 'same').dueAt < confident);
  });

  it('lists items whose review time has arrived', () => {
    const progress = recordAttempt(createProgress(), {
      lessonId: 'same-different',
      itemId: 'same',
      correct: true,
      now: T0
    }).progress;
    assert.equal(dueReviews(progress, { now: T0 }).length, 0);
    assert.equal(dueReviews(progress, { now: T0 + DAY }).length, 1);
  });

  it('builds a daily mix of the requested length', () => {
    let progress = createProgress();
    for (const itemId of ['same', 'different']) {
      progress = answerRepeatedly(progress, { lessonId: 'same-different', itemId, correct: true, times: 5 });
    }
    const plan = buildDailyMix(progress, { length: 10, rng: () => 0.5, now: T0 + DAY });
    assert.equal(plan.length, 10);
    assert.ok(plan.every((entry) => typeof entry.lessonId === 'string'));
  });
});

describe('progress — item selection', () => {
  it('avoids asking the same item twice in a row when alternatives exist', () => {
    const progress = createProgress();
    const lesson = getLesson('up-down');
    for (let i = 0; i < 25; i += 1) {
      const picked = pickItem(progress, lesson, { rng: () => i / 25, now: T0, exclude: 'up' });
      assert.notEqual(picked, 'up');
    }
  });

  it('still returns an item when the set has only one option', () => {
    const progress = createProgress();
    const lesson = getLesson('pitch-match');
    assert.equal(pickItem(progress, lesson, { rng: () => 0.5, now: T0, exclude: 'match' }), 'match');
  });
});

describe('progress — gentle streak', () => {
  it('counts consecutive days', () => {
    let progress = recordPracticeDay(createProgress(), T0);
    assert.equal(progress.gentleStreak.days, 1);
    progress = recordPracticeDay(progress, T0 + DAY);
    assert.equal(progress.gentleStreak.days, 2);
  });

  it('does not double-count a second session on the same day', () => {
    let progress = recordPracticeDay(createProgress(), T0);
    progress = recordPracticeDay(progress, T0 + 60 * 60 * 1000);
    assert.equal(progress.gentleStreak.days, 1);
  });

  it('restarts quietly after a break, with nothing taken away', () => {
    let progress = recordPracticeDay(createProgress(), T0);
    progress = recordPracticeDay(progress, T0 + DAY);
    const xpBefore = progress.xp;
    progress = recordPracticeDay(progress, T0 + 5 * DAY);
    assert.equal(progress.gentleStreak.days, 1);
    assert.equal(progress.xp, xpBefore, 'a break must not cost anything');
    assert.equal(progress.gentleStreak.history.length, 3, 'past practice days are kept');
  });

  it('formats a local date key', () => {
    assert.equal(toDateKey(new Date(2026, 2, 9, 12, 0, 0).getTime()), '2026-03-09');
  });
});

describe('progress — xp', () => {
  it('awards xp for mastery events, not for time spent', () => {
    const before = createProgress();
    const after = answerRepeatedly(before, {
      lessonId: 'same-different',
      itemId: 'same',
      correct: true,
      times: 4
    });
    assert.ok(after.xp > before.xp);
  });
});
