import { describe, it, assert } from './harness.js';
import { createApp } from '../js/app.js';
import { createRng } from '../js/game.js';

const NOW = new Date('2026-03-01T09:00:00Z').getTime();

function fakeAudio() {
  const played = [];
  return {
    played,
    status: 'ready',
    async play(spec) {
      played.push(spec);
      return true;
    },
    async unlock() {
      return true;
    },
    stop() {}
  };
}

function fakeStorage() {
  let saved = null;
  return {
    isPersistent: true,
    saves: 0,
    load: () => saved,
    save(data) {
      saved = JSON.parse(JSON.stringify(data));
      this.saves += 1;
      return true;
    },
    clear() {
      saved = null;
      return true;
    }
  };
}

function mountApp(seed = 5) {
  const root = document.createElement('div');
  document.body.appendChild(root);
  const audio = fakeAudio();
  const storage = fakeStorage();
  const app = createApp({ root, audio, storage, rng: createRng(seed), now: () => NOW });
  return {
    root,
    app,
    audio,
    storage,
    teardown() {
      app.destroy();
      root.remove();
    }
  };
}

function query(root, selector) {
  const node = root.querySelector(selector);
  if (!node) {
    throw new Error(`Expected to find ${selector}`);
  }
  return node;
}

describe('interaction — startup', () => {
  it('opens on the journey without playing any sound', () => {
    const harness = mountApp();
    try {
      assert.equal(harness.audio.played.length, 0, 'audio must wait for a user gesture');
      assert.ok(harness.root.textContent.includes('Your path'));
    } finally {
      harness.teardown();
    }
  });

  it('offers the always-available note and chord lessons', () => {
    const harness = mountApp();
    try {
      query(harness.root, '[data-focus-key="tab-practice"]').click();
      assert.ok(harness.root.textContent.includes('Note names'));
      assert.ok(harness.root.textContent.includes('Name the chord'));
    } finally {
      harness.teardown();
    }
  });
});

describe('interaction — note mode round', () => {
  it('plays, answers correctly, scores once and advances', () => {
    const harness = mountApp(11);
    try {
      harness.app.startSession({ source: 'focus', lessonId: 'note-names' });
      const question = harness.app.getState().session.question;

      query(harness.root, '[data-focus-key="play"]').click();
      assert.equal(harness.audio.played.length, 1);

      assert.ok(query(harness.root, '[data-focus-key="next"]').disabled, 'Next waits for an answer');
      assert.equal(
        query(harness.root, '.progressbar__fill').dataset.progress,
        '0',
        'progress starts empty and never relies on a CSP-blocked inline style'
      );

      const correct = query(harness.root, `[data-answer="${question.expectedAnswer}"]`);
      correct.click();

      const session = harness.app.getState().session;
      assert.equal(session.score, 1);
      assert.equal(session.answered, 1);
      assert.equal(session.streak, 1);
      assert.ok(harness.root.querySelector('.feedback--correct'), 'correct feedback should be shown');
      assert.ok(harness.root.textContent.includes(question.expectedLabel));

      /* The answered choice is locked, so a second click cannot score again. */
      query(harness.root, `[data-answer="${question.expectedAnswer}"]`).click();
      assert.equal(harness.app.getState().session.score, 1);

      query(harness.root, '[data-focus-key="next"]').click();
      const next = harness.app.getState().session;
      assert.equal(next.result, null);
      assert.notEqual(next.question.id, question.id);
      assert.notOk(harness.root.querySelector('.feedback--correct'));
    } finally {
      harness.teardown();
    }
  });

  it('answers incorrectly, reveals the answer and resets the streak', () => {
    const harness = mountApp(12);
    try {
      harness.app.startSession({ source: 'focus', lessonId: 'note-names' });
      const question = harness.app.getState().session.question;
      const wrong = question.choices.find((choice) => choice.id !== question.expectedAnswer);

      query(harness.root, `[data-answer="${wrong.id}"]`).click();

      const session = harness.app.getState().session;
      assert.equal(session.score, 0);
      assert.equal(session.answered, 1);
      assert.equal(session.streak, 0);
      assert.ok(harness.root.querySelector('.feedback--wrong'), 'incorrect feedback should be shown');
      assert.ok(
        harness.root.textContent.includes(`Answer: ${question.expectedLabel}`),
        'the expected answer must be revealed'
      );
      assert.ok(harness.root.querySelector('.choice--correct'), 'the correct choice is highlighted');
    } finally {
      harness.teardown();
    }
  });

  it('changing difficulty starts a fresh session with a compatible question', () => {
    const harness = mountApp(13);
    try {
      harness.app.startSession({ source: 'focus', lessonId: 'note-names' });
      const first = harness.app.getState().session.question;
      query(harness.root, `[data-answer="${first.expectedAnswer}"]`).click();
      assert.equal(harness.app.getState().session.score, 1);

      query(harness.root, '[data-focus-key="difficulty-full"]').click();

      const session = harness.app.getState().session;
      assert.equal(session.score, 0, 'the score resets with the new session');
      assert.equal(session.answered, 0);
      assert.equal(session.question.difficulty, 'full');
      assert.equal(session.question.choices.length, 12);
    } finally {
      harness.teardown();
    }
  });
});

describe('interaction — chord mode round', () => {
  function answerChord(harness, { correct }) {
    const question = harness.app.getState().session.question;
    const [expectedRoot, expectedQuality] = question.expectedAnswer.split(':');
    const root = correct
      ? expectedRoot
      : question.choices.find((choice) => choice.id !== expectedRoot).id;
    const quality = correct ? expectedQuality : expectedQuality === 'major' ? 'minor' : 'major';

    query(harness.root, `[data-focus-key="root-${root}"]`).click();
    query(harness.root, `[data-focus-key="quality-${quality}"]`).click();
    query(harness.root, '[data-focus-key="check"]').click();
    return question;
  }

  it('needs both a root and a quality before it can be checked', () => {
    const harness = mountApp(21);
    try {
      harness.app.startSession({ source: 'focus', lessonId: 'chord-naming' });
      assert.ok(query(harness.root, '[data-focus-key="check"]').disabled);

      const question = harness.app.getState().session.question;
      const [expectedRoot] = question.expectedAnswer.split(':');
      query(harness.root, `[data-focus-key="root-${expectedRoot}"]`).click();
      assert.ok(query(harness.root, '[data-focus-key="check"]').disabled, 'quality is still missing');
      assert.equal(harness.app.getState().session.answered, 0, 'selecting a root must not score');

      query(harness.root, '[data-focus-key="quality-major"]').click();
      assert.notOk(query(harness.root, '[data-focus-key="check"]').disabled);
    } finally {
      harness.teardown();
    }
  });

  it('scores a correct root and quality', () => {
    const harness = mountApp(22);
    try {
      harness.app.startSession({ source: 'focus', lessonId: 'chord-naming' });
      query(harness.root, '[data-focus-key="play"]').click();
      const question = answerChord(harness, { correct: true });

      const session = harness.app.getState().session;
      assert.equal(session.score, 1);
      assert.equal(session.answered, 1);
      assert.ok(harness.root.querySelector('.feedback--correct'));
      assert.ok(harness.root.textContent.includes(question.expectedLabel));
    } finally {
      harness.teardown();
    }
  });

  it('rejects the wrong root and quality and reveals the chord', () => {
    const harness = mountApp(23);
    try {
      harness.app.startSession({ source: 'focus', lessonId: 'chord-naming' });
      const question = answerChord(harness, { correct: false });

      const session = harness.app.getState().session;
      assert.equal(session.score, 0);
      assert.equal(session.answered, 1);
      assert.ok(harness.root.querySelector('.feedback--wrong'));
      assert.ok(harness.root.textContent.includes(`Answer: ${question.expectedLabel}`));
    } finally {
      harness.teardown();
    }
  });
});

describe('interaction — note check round', () => {
  it('asks about one named note and scores yes / too high / too low', () => {
    const harness = mountApp(61);
    try {
      harness.app.startSession({ source: 'focus', lessonId: 'note-check' });
      const question = harness.app.getState().session.question;

      assert.ok(harness.root.textContent.includes(`Was that second note ${question.targetLabel}?`));
      query(harness.root, '[data-focus-key="play"]').click();
      assert.equal(harness.audio.played.length, 1);

      query(harness.root, `[data-answer="${question.expectedAnswer}"]`).click();
      assert.equal(harness.app.getState().session.score, 1);
      assert.ok(harness.root.querySelector('.feedback--correct'));

      query(harness.root, '[data-focus-key="next"]').click();
      const next = harness.app.getState().session.question;
      const wrong = next.choices.find((choice) => choice.id !== next.expectedAnswer);
      query(harness.root, `[data-answer="${wrong.id}"]`).click();
      assert.equal(harness.app.getState().session.score, 1);
      assert.ok(harness.root.textContent.includes(`Answer: ${next.expectedLabel}`));
    } finally {
      harness.teardown();
    }
  });
});

describe('interaction — kids mode', () => {
  function enableKids(harness) {
    query(harness.root, '[data-focus-key="early-reader"]').click();
  }

  it('replaces the home screen with one big Play button and picture tiles', () => {
    const harness = mountApp(41);
    try {
      enableKids(harness);
      assert.ok(harness.root.querySelector('[data-focus-key="kids-play"]'), 'a single big Play action');
      assert.notOk(harness.root.querySelector('[data-focus-key="tab-practice"]'), 'no tab bar in kids mode');
      assert.notOk(harness.root.querySelector('[data-focus-key="reset"]'), 'no reset button within reach');
      assert.ok(harness.root.querySelectorAll('.tile').length > 0, 'lessons appear as picture tiles');
      assert.ok(document.body.classList.contains('kids'));
    } finally {
      harness.teardown();
    }
  });

  it('shows a short prompt and picture answers, and pictures stay hidden from screen readers', () => {
    const harness = mountApp(42);
    try {
      enableKids(harness);
      query(harness.root, '[data-focus-key="kids-play"]').click();

      const question = harness.app.getState().session.question;
      assert.equal(query(harness.root, '.quiz__prompt').textContent, question.shortPrompt);
      assert.ok(question.shortPrompt.length < 25, 'the kids prompt stays very short');

      const emoji = harness.root.querySelectorAll('.choice__emoji');
      assert.ok(emoji.length > 0, 'answers carry a picture');
      for (const node of emoji) {
        assert.equal(node.getAttribute('aria-hidden'), 'true', 'pictures are decorative only');
      }
      for (const choice of harness.root.querySelectorAll('.choice')) {
        assert.ok(choice.querySelector('.choice__label').textContent.length > 0, 'every answer keeps a text label');
      }
    } finally {
      harness.teardown();
    }
  });

  it('still scores, gives feedback and finishes with a star row', () => {
    const harness = mountApp(43);
    try {
      enableKids(harness);
      query(harness.root, '[data-focus-key="kids-play"]').click();

      const question = harness.app.getState().session.question;
      query(harness.root, `[data-answer="${question.expectedAnswer}"]`).click();
      assert.equal(harness.app.getState().session.score, 1);
      assert.ok(harness.root.querySelector('.feedback--correct'));
      assert.ok(harness.root.textContent.includes('Yes!'));

      query(harness.root, '[data-focus-key="next"]').click();
      for (let i = 0; i < 9; i += 1) {
        const current = harness.app.getState().session.question;
        query(harness.root, `[data-answer="${current.expectedAnswer}"]`).click();
        query(harness.root, '[data-focus-key="next"]').click();
      }
      assert.equal(harness.app.getState().view, 'summary');
      assert.ok(harness.root.querySelector('.summary--kids'), 'kids get the picture summary');
      assert.ok(harness.root.querySelector('.summary__dots[aria-label]'), 'the star row has a text alternative');
    } finally {
      harness.teardown();
    }
  });

  it('can be turned off again from the kids home', () => {
    const harness = mountApp(44);
    try {
      enableKids(harness);
      query(harness.root, '[data-focus-key="leave-kids"]').click();
      assert.notOk(document.body.classList.contains('kids'));
      assert.ok(harness.root.querySelector('[data-focus-key="tab-practice"]'));
    } finally {
      harness.teardown();
    }
  });
});

describe('interaction — session flow', () => {
  it('ends with an encouraging summary and saves progress', () => {
    const harness = mountApp(31);
    try {
      harness.app.startSession({ source: 'focus', lessonId: 'note-names' });
      for (let i = 0; i < 10; i += 1) {
        const question = harness.app.getState().session.question;
        query(harness.root, `[data-answer="${question.expectedAnswer}"]`).click();
        query(harness.root, '[data-focus-key="next"]').click();
      }

      assert.equal(harness.app.getState().view, 'summary');
      assert.ok(harness.root.textContent.includes('Practice complete'));
      assert.ok(
        harness.root.textContent.includes('Nothing expires'),
        'the summary must stay guilt-free about breaks'
      );
      assert.ok(harness.storage.saves > 0, 'progress is stored locally');
      assert.ok(harness.app.getState().progress.xp > 0);
    } finally {
      harness.teardown();
    }
  });

  it('runs a daily mix without requiring any prior progress', () => {
    const harness = mountApp(32);
    try {
      harness.app.startDaily();
      const session = harness.app.getState().session;
      assert.equal(session.total, 10);
      assert.ok(session.question, 'the daily mix starts with a question');
    } finally {
      harness.teardown();
    }
  });

  it('keeps every control reachable as a real button or input', () => {
    const harness = mountApp(33);
    try {
      harness.app.startSession({ source: 'journey', lessonId: 'same-different' });
      const focusable = harness.root.querySelectorAll('button, input, [href], select');
      assert.ok(focusable.length > 3);
      for (const node of focusable) {
        assert.notOk(node.hasAttribute('tabindex') && node.getAttribute('tabindex') === '-1');
      }
      assert.ok(harness.root.querySelector('[role="status"][aria-live="polite"]'), 'a live region must exist');
    } finally {
      harness.teardown();
    }
  });
});
