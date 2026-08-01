/**
 * Composition root: state, events and rendering.
 *
 * The app is created with its dependencies injected (audio, storage, rng, now)
 * so the browser test harness can drive a complete round without real sound,
 * real storage or real randomness.
 */

import { createAudio, instrumentList } from './audio.js';
import { getContour, getInterval, getScaleDegree, pitchClassName } from './pitch.js';
import { createStorage } from './storage.js';
import {
  DIFFICULTIES,
  SESSION_LENGTH,
  advance,
  applyAnswer,
  createRng,
  createSession,
  generateQuestion,
  isSessionComplete,
  repeatKeyOf,
  selectRoot
} from './game.js';
import {
  MASTERY_CONFIG,
  getChapters,
  getLesson,
  getLessons,
  lessonsInChapter,
  questionConfigFor
} from './curriculum.js';
import {
  DEFAULT_SETTINGS,
  buildDailyMix,
  currentGuidedLesson,
  dailyQuest,
  dueReviews,
  getItemMastery,
  getLessonMastery,
  isLessonComplete,
  isLessonUnlocked,
  lessonStars,
  normalizeProgress,
  pickItem,
  createProgress,
  recordAttempt,
  recordPracticeDay,
  starsForItem
} from './progress.js';

/* -------------------------------------------------------------------------- */
/* Tiny DOM helper                                                             */
/* -------------------------------------------------------------------------- */

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) {
      continue;
    }
    if (key === 'class') {
      node.className = value;
    } else if (key === 'text') {
      node.textContent = value;
    } else if (key === 'dataset') {
      Object.assign(node.dataset, value);
    } else if (key.startsWith('on') && typeof value === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else {
      node.setAttribute(key, value === true ? '' : String(value));
    }
  }
  for (const child of [].concat(children)) {
    if (child === null || child === undefined || child === false) {
      continue;
    }
    node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

/**
 * A sublabel that carries meaning (a flat alias, an interval shorthand) stays in
 * the accessible name. A purely decorative symbol (=, ↑, ↗↘) is hidden from
 * assistive technology so the button still reads as "Same" rather than "Same =".
 */
function renderSublabel(sublabel) {
  if (!sublabel) {
    return null;
  }
  const meaningful = /[a-z0-9]/i.test(sublabel);
  return el('span', {
    class: 'choice__sub',
    text: sublabel,
    'aria-hidden': meaningful ? null : 'true'
  });
}

function starRow(count, max = 3) {
  return el(
    'span',
    { class: 'stars', 'aria-label': `${count} of ${max} stars` },
    Array.from({ length: max }, (unused, index) =>
      el('span', { class: index < count ? 'star star--on' : 'star', 'aria-hidden': 'true', text: '★' })
    )
  );
}

/* -------------------------------------------------------------------------- */
/* App                                                                         */
/* -------------------------------------------------------------------------- */

export function createApp({
  root,
  audio = createAudio(),
  storage = createStorage(),
  rng = createRng(Math.floor(Math.random() * 1e9) + 1),
  now = () => Date.now()
} = {}) {
  const state = {
    view: 'home',
    homeTab: 'journey',
    progress: normalizeProgress(storage.load()),
    session: null,
    plan: null,
    planIndex: 0,
    audioMessage: null,
    celebration: null,
    hasPlayed: false,
    lastSource: null,
    lastLessonId: null
  };

  const live = el('p', { class: 'sr-only', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' });
  const main = el('div', { class: 'app__main' });
  root.textContent = '';
  root.appendChild(live);
  root.appendChild(main);

  function announce(text) {
    live.textContent = text;
  }

  function settings() {
    return { ...DEFAULT_SETTINGS, ...state.progress.settings };
  }

  /** Kids mode: big targets, pictures instead of prose, one action at a time. */
  function kids() {
    return Boolean(settings().earlyReaderMode);
  }

  function persist() {
    storage.save(state.progress);
  }

  function updateSettings(patch) {
    state.progress = { ...state.progress, settings: { ...settings(), ...patch } };
    persist();
  }

  /* ---------------------------------------------------------------------- */
  /* Question flow                                                           */
  /* ---------------------------------------------------------------------- */

  let lastItemId = null;

  function buildQuestion(lessonId, itemId, previousAnswer) {
    const lesson = getLesson(lessonId);
    const difficulty = settings().difficulty;
    const mastery = getLessonMastery(state.progress, lesson.id, difficulty);
    const config = questionConfigFor(lesson, { difficulty, activeItems: mastery.activeItems });
    const chosenItem =
      itemId || pickItem(state.progress, lesson, { difficulty, rng, now: now(), exclude: lastItemId });
    lastItemId = chosenItem;
    return generateQuestion(config, rng, { itemId: chosenItem, previousAnswer });
  }

  function nextPlanEntry() {
    if (!state.plan) {
      return { lessonId: state.session.lessonId, itemId: null };
    }
    const entry = state.plan[Math.min(state.planIndex, state.plan.length - 1)];
    state.planIndex += 1;
    return entry;
  }

  function startSession({ source, lessonId, plan = null, total = SESSION_LENGTH }) {
    lastItemId = null;
    state.plan = plan;
    state.planIndex = 0;
    state.celebration = null;
    state.hasPlayed = false;
    state.lastSource = source;
    state.lastLessonId = lessonId;

    const first = plan ? plan[0] : { lessonId, itemId: null };
    if (plan) {
      state.planIndex = 1;
    }
    const lesson = getLesson(first.lessonId);
    const title =
      source === 'daily' ? 'Daily Mix' : source === 'focus' ? `Focus · ${lesson.title}` : lesson.title;

    state.session = createSession({
      source,
      lessonId: first.lessonId,
      title,
      total
    });
    state.session.question = buildQuestion(first.lessonId, first.itemId, null);
    state.view = 'session';
    announce(`${title}. Question 1 of ${total}. ${state.session.question.promptText}`);
    render();
  }

  function restartSessionForSettingsChange() {
    if (!state.session) {
      return;
    }
    const source = state.session.source;
    if (source === 'daily') {
      startDaily();
    } else {
      startSession({ source, lessonId: state.session.lessonId });
    }
    announce('Difficulty changed. New practice session started, score reset.');
  }

  function startDaily() {
    const plan = buildDailyMix(state.progress, {
      length: SESSION_LENGTH,
      rng,
      now: now(),
      difficulty: settings().difficulty
    });
    if (!plan.length) {
      const lesson = currentGuidedLesson(state.progress);
      startSession({ source: 'journey', lessonId: lesson.id });
      return;
    }
    startSession({ source: 'daily', lessonId: plan[0].lessonId, plan });
  }

  function submitAnswer(answerId) {
    const session = state.session;
    if (!session || session.result) {
      return;
    }
    const question = session.question;
    const updated = applyAnswer(session, answerId);
    state.session = updated;

    const outcome = recordAttempt(state.progress, {
      lessonId: question.lessonId,
      itemId: question.itemId,
      correct: updated.result.correct,
      difficulty: settings().difficulty,
      now: now()
    });
    state.progress = outcome.progress;
    state.celebration = describeCelebration(outcome.events);
    persist();

    const verdict = updated.result.correct ? 'Correct.' : 'Not this time.';
    announce(
      `${verdict} The answer was ${question.expectedLabel}. ${question.explanation} Score ${updated.score} of ${updated.answered}.`
    );
    render();
  }

  function goNext() {
    const session = state.session;
    if (!session || !session.result) {
      return;
    }
    if (isSessionComplete(session)) {
      state.progress = recordPracticeDay(state.progress, now());
      persist();
      state.view = 'summary';
      announce(`Practice complete. ${session.score} correct out of ${session.answered}.`);
      render();
      return;
    }
    const entry = nextPlanEntry();
    const question = buildQuestion(entry.lessonId, entry.itemId, repeatKeyOf(session.question));
    state.session = { ...advance(session, question), lessonId: entry.lessonId };
    state.celebration = null;
    state.hasPlayed = false;
    announce(`Question ${state.session.answered + 1} of ${state.session.total}. ${question.promptText}`);
    render();
  }

  async function playSpec(spec) {
    state.audioMessage = null;
    const ok = await audio.play(spec, { instrument: settings().instrument });
    if (audio.status === 'unavailable') {
      state.audioMessage = 'Audio unavailable. Check that this browser allows sound, then try Play again.';
      announce(state.audioMessage);
      render();
      return;
    }
    if (!state.hasPlayed) {
      state.hasPlayed = true;
      render();
    }
    return ok;
  }

  function describeCelebration(events) {
    if (events.lessonCompleted) {
      const lesson = getLesson(events.lessonCompleted);
      return { tone: 'milestone', text: `You finished “${lesson.title}”. Nicely heard.` };
    }
    if (events.unlockedLessons.length) {
      const lesson = getLesson(events.unlockedLessons[0]);
      return { tone: 'milestone', text: `New lesson open: “${lesson.title}”.` };
    }
    if (events.newItems.length) {
      return { tone: 'grow', text: 'A new sound has joined this lesson.' };
    }
    if (events.starsGained > 0) {
      return { tone: 'star', text: `Star earned — ${events.starsGained > 1 ? 'two at once!' : 'that one is sticking.'}` };
    }
    return null;
  }

  /* ---------------------------------------------------------------------- */
  /* Rendering                                                               */
  /* ---------------------------------------------------------------------- */

  function render() {
    const focusKey = document.activeElement && document.activeElement.dataset
      ? document.activeElement.dataset.focusKey
      : null;

    main.textContent = '';
    main.appendChild(renderHeader());
    if (state.view === 'session') {
      main.appendChild(renderSession());
    } else if (state.view === 'summary') {
      main.appendChild(renderSummary());
    } else {
      main.appendChild(renderHome());
    }
    if (!kids()) {
      main.appendChild(renderFooter());
    }
    document.body.classList.toggle('kids', kids());

    if (focusKey) {
      const target = main.querySelector(`[data-focus-key="${CSS.escape(focusKey)}"]`);
      if (target) {
        target.focus({ preventScroll: true });
      }
    }
  }

  function renderHeader() {
    const streak = state.progress.gentleStreak;
    return el('header', { class: 'topbar' }, [
      el('div', { class: 'topbar__brand' }, [
        el('span', { class: 'topbar__mark', 'aria-hidden': 'true', text: '♪' }),
        el('div', {}, [
          el('h1', { class: 'topbar__title', text: 'Ear Trainer' }),
          el('p', { class: 'topbar__tagline', text: 'Playful ear training. About ten minutes a day.' })
        ])
      ]),
      el('div', { class: 'topbar__stats' }, [
        el('span', { class: 'chip', title: 'Experience earned from practice' }, [
          el('span', { 'aria-hidden': 'true', text: '✦ ' }),
          el('span', { text: `${state.progress.xp} XP` })
        ]),
        streak.days > 0
          ? el('span', { class: 'chip', title: 'Days practised in a row. Breaks are fine.' }, [
              el('span', { 'aria-hidden': 'true', text: '◔ ' }),
              el('span', { text: `${streak.days} day${streak.days === 1 ? '' : 's'} in a row` })
            ])
          : null
      ])
    ]);
  }

  function renderFooter() {
    return el('footer', { class: 'footer' }, [
      el('p', {
        text:
          'Everything runs in this browser. No account, no microphone, no tracking, no audio files — every sound is synthesized as you play.'
      }),
      el(
        'button',
        {
          class: 'link-button',
          type: 'button',
          'data-focus-key': 'reset',
          onclick: () => {
            const confirmed = window.confirm(
              'Reset local progress? Your lessons, stars and XP on this device will be cleared.'
            );
            if (!confirmed) {
              return;
            }
            storage.clear();
            state.progress = createProgress();
            state.view = 'home';
            announce('Progress reset. Everything is open again from the start.');
            render();
          }
        },
        'Reset local progress'
      ),
      storage.isPersistent
        ? null
        : el('p', {
            class: 'footer__note',
            text: 'Storage is blocked in this browser, so progress lasts only until you close the tab. Practice still works.'
          })
    ]);
  }

  /* ------------------------------ home ---------------------------------- */

  /**
   * Kids home: one obvious action, then a picture menu. No tabs, no settings
   * wall, no prose. Everything still has a real text label underneath the
   * picture, so a screen reader and an adult reader both get the same meaning.
   */
  function renderKidsHome() {
    const current = currentGuidedLesson(state.progress);
    const unlocked = getLessons().filter((lesson) => isLessonUnlocked(state.progress, lesson.id));

    return el('div', { class: 'kidshome' }, [
      current
        ? el(
            'button',
            {
              class: 'bigplay',
              type: 'button',
              'data-focus-key': 'kids-play',
              onclick: () => startSession({ source: 'journey', lessonId: current.id })
            },
            [
              el('span', { class: 'bigplay__icon', 'aria-hidden': 'true', text: '▶️' }),
              el('span', { class: 'bigplay__text', text: 'Play' })
            ]
          )
        : null,
      el('h2', { class: 'kidshome__title', text: 'Games' }),
      el(
        'ul',
        { class: 'tilegrid' },
        unlocked.map((lesson) =>
          el('li', {}, [
            el(
              'button',
              {
                class: 'tile',
                type: 'button',
                'data-focus-key': `kids-${lesson.id}`,
                onclick: () => startSession({ source: 'focus', lessonId: lesson.id })
              },
              [
                el('span', { class: 'tile__emoji', 'aria-hidden': 'true', text: lesson.emoji || '🎵' }),
                el('span', { class: 'tile__label', text: lesson.title }),
                starRow(lessonStars(state.progress, lesson.id, settings().difficulty))
              ]
            )
          ])
        )
      ),
      el(
        'button',
        {
          class: 'link-button',
          type: 'button',
          'data-focus-key': 'leave-kids',
          onclick: () => {
            updateSettings({ earlyReaderMode: false });
            announce('Kids mode off.');
            render();
          }
        },
        'Grown-up view'
      )
    ]);
  }

  function renderHome() {
    if (kids()) {
      return renderKidsHome();
    }
    const tabs = [
      { id: 'journey', label: 'Journey', name: 'Journey' },
      { id: 'practice', label: 'Focus', name: 'Focus practice' },
      { id: 'daily', label: 'Daily', name: 'Daily mix' }
    ];

    const tablist = el(
      'div',
      { class: 'tabs', role: 'tablist', 'aria-label': 'Practice areas' },
      tabs.map((tab) =>
        el('button', {
          class: state.homeTab === tab.id ? 'tab tab--active' : 'tab',
          type: 'button',
          role: 'tab',
          id: `tab-${tab.id}`,
          'aria-selected': state.homeTab === tab.id ? 'true' : 'false',
          'aria-controls': 'home-panel',
          'aria-label': tab.name,
          'data-focus-key': `tab-${tab.id}`,
          text: tab.label,
          onclick: () => {
            state.homeTab = tab.id;
            render();
          }
        })
      )
    );

    const panel = el('div', {
      class: 'panel',
      id: 'home-panel',
      role: 'tabpanel',
      'aria-labelledby': `tab-${state.homeTab}`,
      tabindex: '-1'
    });

    if (state.homeTab === 'journey') {
      panel.appendChild(renderJourney());
    } else if (state.homeTab === 'practice') {
      panel.appendChild(renderFocusPractice());
    } else {
      panel.appendChild(renderDaily());
    }

    return el('div', { class: 'home' }, [tablist, panel, renderSettings()]);
  }

  function renderJourney() {
    const difficulty = settings().difficulty;
    const current = currentGuidedLesson(state.progress);
    const wrapper = el('section', { class: 'section' }, [
      el('h2', { class: 'section__title', text: 'Your path' }),
      el('p', {
        class: 'section__intro',
        text:
          'The path builds relative pitch: hearing how notes relate to each other. Lessons open when you show you can hear the sounds, never by waiting or paying.'
      }),
      current
        ? el('div', { class: 'callout' }, [
            el('p', { class: 'callout__label', text: 'Next up' }),
            el('p', { class: 'callout__title', text: current.title }),
            el('p', { class: 'callout__body', text: current.skill }),
            el(
              'button',
              {
                class: 'button button--primary',
                type: 'button',
                'data-focus-key': 'start-current',
                onclick: () => startSession({ source: 'journey', lessonId: current.id })
              },
              `Practice ${current.title}`
            )
          ])
        : null
    ]);

    for (const chapter of getChapters()) {
      const lessons = lessonsInChapter(chapter.id);
      wrapper.appendChild(
        el('div', { class: 'chapter' }, [
          el('h3', { class: 'chapter__title', text: chapter.title }),
          el('p', { class: 'chapter__blurb', text: chapter.blurb }),
          el(
            'ol',
            { class: 'path' },
            lessons.map((lesson) => renderPathNode(lesson, difficulty))
          )
        ])
      );
    }

    return wrapper;
  }

  function renderPathNode(lesson, difficulty) {
    const unlocked = isLessonUnlocked(state.progress, lesson.id);
    const complete = isLessonComplete(state.progress, lesson.id);
    const stars = lessonStars(state.progress, lesson.id, difficulty);
    const stateClass = complete ? 'path__node--done' : unlocked ? 'path__node--open' : 'path__node--locked';

    const statusText = complete ? 'Completed' : unlocked ? 'Open' : 'Opens later';
    const prerequisite = lesson.prerequisites.map((id) => getLesson(id)).filter(Boolean)[0];

    return el('li', { class: `path__node ${stateClass}` }, [
      el('div', { class: 'path__marker', 'aria-hidden': 'true', text: complete ? '✓' : unlocked ? '♪' : '🔒' }),
      el('div', { class: 'path__body' }, [
        el('p', { class: 'path__title' }, [
          lesson.title,
          el('span', { class: 'path__status', text: ` · ${statusText}` })
        ]),
        el('p', { class: 'path__skill', text: lesson.skill }),
        starRow(stars),
        unlocked
          ? el(
              'button',
              {
                class: 'button button--small',
                type: 'button',
                'data-focus-key': `start-${lesson.id}`,
                onclick: () => startSession({ source: 'journey', lessonId: lesson.id })
              },
              complete ? 'Practice again' : 'Start'
            )
          : el('p', {
              class: 'path__hint',
              text: prerequisite
                ? `Opens once “${prerequisite.title}” is comfortable. No rush.`
                : 'Opens as you progress.'
            })
      ])
    ]);
  }

  function renderFocusPractice() {
    const difficulty = settings().difficulty;
    const unlocked = getLessons().filter((lesson) => isLessonUnlocked(state.progress, lesson.id));

    return el('section', { class: 'section' }, [
      el('h2', { class: 'section__title', text: 'Focus practice' }),
      el('p', {
        class: 'section__intro',
        text:
          'Pick one small set of sounds and repeat it as much as you like. There is no limit and no cost — practice here also counts toward mastery.'
      }),
      el(
        'ul',
        { class: 'card-grid' },
        unlocked.map((lesson) => {
          const mastery = getLessonMastery(state.progress, lesson.id, difficulty);
          const items = mastery.activeItems;
          return el('li', { class: 'card' }, [
            el('h3', { class: 'card__title', text: lesson.title }),
            el('p', { class: 'card__body', text: lesson.skill }),
            el('p', { class: 'card__meta', text: `${items.length} sound${items.length === 1 ? '' : 's'} in this set` }),
            el(
              'ul',
              { class: 'item-mastery' },
              items.map((itemId) => {
                const item = getItemMastery(state.progress, lesson.id, itemId);
                return el('li', {}, [
                  el('span', { class: 'item-mastery__label', text: itemLabel(lesson, itemId) }),
                  starRow(starsForItem(item))
                ]);
              })
            ),
            el(
              'button',
              {
                class: 'button button--small',
                type: 'button',
                'data-focus-key': `focus-${lesson.id}`,
                onclick: () => startSession({ source: 'focus', lessonId: lesson.id })
              },
              'Practice this set'
            )
          ]);
        })
      )
    ]);
  }

  function renderDaily() {
    const quest = dailyQuest(state.progress, { now: now() });
    const due = dueReviews(state.progress, { now: now() }).length;
    return el('section', { class: 'section' }, [
      el('h2', { class: 'section__title', text: 'Daily mix' }),
      el('p', {
        class: 'section__intro',
        text: `A short, varied round: sounds due for a refresh, whatever you are learning now, and a few you already know. About ${SESSION_LENGTH} questions.`
      }),
      el('div', { class: 'callout' }, [
        el('p', { class: 'callout__label', text: "Today's small goal" }),
        el('p', { class: 'callout__title', text: quest.text }),
        el('p', {
          class: 'callout__body',
          text: due
            ? `${due} sound${due === 1 ? '' : 's'} ready for a refresh. Missing a day costs you nothing.`
            : 'Nothing is waiting for review. Practice whenever it suits you.'
        }),
        el(
          'button',
          {
            class: 'button button--primary',
            type: 'button',
            'data-focus-key': 'start-daily',
            onclick: () => startDaily()
          },
          'Start daily mix'
        )
      ])
    ]);
  }

  function renderSettings() {
    const current = settings();
    return el('section', { class: 'section section--settings' }, [
      el('h2', { class: 'section__title', text: 'Sound and reading' }),
      el('div', { class: 'settings' }, [
        renderDifficultyControl(current.difficulty, () => render()),
        el('fieldset', { class: 'field' }, [
          el('legend', { class: 'field__legend', text: 'Instrument' }),
          el('p', { class: 'field__hint', text: 'Timbre only. The same question keeps the same answer.' }),
          el(
            'div',
            { class: 'field__options' },
            instrumentList().map((instrument) =>
              el('label', { class: 'option' }, [
                el('input', {
                  type: 'radio',
                  name: 'instrument',
                  value: instrument.id,
                  checked: current.instrument === instrument.id,
                  'data-focus-key': `instrument-${instrument.id}`,
                  onchange: () => {
                    updateSettings({ instrument: instrument.id });
                    render();
                  }
                }),
                el('span', { class: 'option__label', text: instrument.label }),
                el('span', { class: 'option__hint', text: instrument.description })
              ])
            )
          )
        ]),
        el('label', { class: 'toggle' }, [
          el('input', {
            type: 'checkbox',
            checked: current.earlyReaderMode,
            'data-focus-key': 'early-reader',
            onchange: (event) => {
              updateSettings({ earlyReaderMode: event.target.checked });
              render();
            }
          }),
          el('span', {}, [
            el('span', { class: 'option__label', text: 'Kids mode 🧸' }),
            el('span', {
              class: 'option__hint',
              text: 'Very big buttons, pictures instead of reading, one thing to do at a time.'
            })
          ])
        ])
      ])
    ]);
  }

  function renderDifficultyControl(difficulty, after) {
    return el('fieldset', { class: 'field' }, [
      el('legend', { class: 'field__legend', text: 'Note and chord difficulty' }),
      el('p', {
        class: 'field__hint',
        text: 'Applies to the note-name and chord-naming lessons.'
      }),
      el(
        'div',
        { class: 'field__options' },
        DIFFICULTIES.map((entry) =>
          el('label', { class: 'option' }, [
            el('input', {
              type: 'radio',
              name: 'difficulty',
              value: entry.id,
              checked: difficulty === entry.id,
              'data-focus-key': `difficulty-${entry.id}`,
              onchange: () => {
                updateSettings({ difficulty: entry.id });
                after();
              }
            }),
            el('span', { class: 'option__label', text: entry.label }),
            el('span', { class: 'option__hint', text: entry.scope })
          ])
        )
      )
    ]);
  }

  /* ----------------------------- session -------------------------------- */

  function renderSession() {
    const session = state.session;
    const question = session.question;
    const lesson = getLesson(question.lessonId);
    const answered = Boolean(session.result);
    const questionNumber = Math.min(session.answered + (answered ? 0 : 1), session.total);

    const card = el('section', { class: 'quiz', 'aria-labelledby': 'quiz-title' }, [
      el('div', { class: 'quiz__head' }, [
        el('div', {}, [
          el('h2', { class: 'quiz__title', id: 'quiz-title', text: session.title }),
          el('p', { class: 'quiz__sub', text: `${lesson.title} · Question ${questionNumber} of ${session.total}` })
        ]),
        el(
          'button',
          {
            class: 'link-button',
            type: 'button',
            'data-focus-key': 'end-session',
            onclick: () => {
              audio.stop();
              state.view = 'home';
              state.session = null;
              announce('Practice ended. Progress so far is saved.');
              render();
            }
          },
          kids() ? 'Stop' : 'End practice'
        )
      ]),
      kids() ? null : renderScoreRow(session),
      /* Width comes from a data attribute rather than an inline style, because
         the page ships a strict Content-Security-Policy with no unsafe-inline. */
      el('div', { class: 'progressbar', role: 'presentation' }, [
        el('div', {
          class: 'progressbar__fill',
          'data-progress': String(Math.round((session.answered / session.total) * 10))
        })
      ]),
      el('p', { class: 'quiz__prompt', text: kids() ? question.shortPrompt || question.promptText : question.promptText }),
      renderPlayControls(question),
      renderAnswerArea(session, question),
      renderFeedback(session),
      renderNextControl(session),
      lesson.supportsDifficulty && !kids()
        ? el('div', { class: 'quiz__difficulty' }, [
            renderDifficultyControl(settings().difficulty, () => restartSessionForSettingsChange()),
            el('p', {
              class: 'field__hint',
              text: 'Changing difficulty starts a fresh session, so the score resets.'
            })
          ])
        : null
    ]);

    return card;
  }

  function renderScoreRow(session) {
    return el('div', { class: 'scorerow' }, [
      el('p', { class: 'scorerow__item' }, [
        el('span', { class: 'scorerow__value', text: String(session.score) }),
        el('span', { class: 'scorerow__label', text: 'correct' })
      ]),
      el('p', { class: 'scorerow__item' }, [
        el('span', { class: 'scorerow__value', text: String(session.answered) }),
        el('span', { class: 'scorerow__label', text: 'answered' })
      ]),
      el('p', { class: 'scorerow__item' }, [
        el('span', { class: 'scorerow__value', text: String(session.streak) }),
        el('span', { class: 'scorerow__label', text: 'in a row' })
      ])
    ]);
  }

  function renderPlayControls(question) {
    return el('div', { class: 'playrow' }, [
      el(
        'button',
        {
          class: 'button button--primary button--play',
          type: 'button',
          'data-focus-key': 'play',
          onclick: () => playSpec(question.audioSpec)
        },
        [
          el('span', { class: 'button__icon', 'aria-hidden': 'true', text: '▶' }),
          el('span', { text: state.hasPlayed ? replayLabel(question) : playLabel(question) })
        ]
      ),
      state.audioMessage ? el('p', { class: 'audio-warning', role: 'alert', text: state.audioMessage }) : null
    ]);
  }

  function playLabel(question) {
    if (kids()) {
      return 'Listen';
    }
    if (question.kind === 'chordId' || question.kind === 'chordQuality') {
      return 'Play chord';
    }
    if (question.kind === 'contour') {
      return 'Play melody';
    }
    if (question.kind === 'match') {
      return 'Play reference note';
    }
    return question.kind === 'noteName' ? 'Play note' : 'Play sounds';
  }

  function replayLabel(question) {
    return kids() ? 'Listen again' : playLabel(question).replace('Play', 'Replay');
  }

  /** The picture on a choice button. Decorative: the text label carries the meaning. */
  function renderEmoji(emoji) {
    if (!emoji || !kids()) {
      return null;
    }
    return el('span', { class: 'choice__emoji', 'aria-hidden': 'true', text: emoji });
  }

  function renderAnswerArea(session, question) {
    const answered = Boolean(session.result);
    if (question.answerUi === 'rootQuality') {
      return renderRootQualityAnswers(session, question, answered);
    }
    if (question.answerUi === 'audioChoice') {
      return renderAudioChoices(session, question, answered);
    }
    return renderChoices(session, question, answered);
  }

  function choiceStateClass(session, question, choiceId) {
    if (!session.result) {
      return session.selectedAnswer === choiceId ? 'choice choice--selected' : 'choice';
    }
    if (choiceId === question.expectedAnswer) {
      return 'choice choice--correct';
    }
    if (choiceId === session.selectedAnswer) {
      return 'choice choice--wrong';
    }
    return 'choice choice--muted';
  }

  function choiceMarker(session, question, choiceId) {
    if (!session.result) {
      return null;
    }
    if (choiceId === question.expectedAnswer) {
      return el('span', { class: 'choice__marker', 'aria-hidden': 'true', text: '✓' });
    }
    if (choiceId === session.selectedAnswer) {
      return el('span', { class: 'choice__marker', 'aria-hidden': 'true', text: '✕' });
    }
    return null;
  }

  function renderChoices(session, question, answered) {
    const columns = question.choices.length > 8 ? 'answers--grid' : 'answers--row';
    return el('fieldset', { class: 'answers' }, [
      el('legend', { class: 'sr-only', text: 'Answer choices' }),
      el(
        'div',
        { class: `answers__list ${columns}` },
        question.choices.map((choice) =>
          el(
            'button',
            {
              class: choiceStateClass(session, question, choice.id),
              type: 'button',
              disabled: answered,
              'data-focus-key': `choice-${choice.id}`,
              'data-answer': choice.id,
              onclick: () => submitAnswer(choice.id)
            },
            [
              renderEmoji(choice.emoji),
              el('span', { class: 'choice__label', text: choice.label }),
              renderSublabel(choice.sublabel),
              choiceMarker(session, question, choice.id)
            ]
          )
        )
      )
    ]);
  }

  function renderAudioChoices(session, question, answered) {
    return el('fieldset', { class: 'answers' }, [
      el('legend', { class: 'answers__legend', text: 'Play each sound, then choose the match' }),
      el(
        'div',
        { class: 'answers__list answers--row' },
        question.choices.map((choice) => {
          const spec = question.audioChoices.find((entry) => entry.id === choice.id);
          return el('div', { class: 'audio-choice' }, [
            el(
              'button',
              {
                class: 'button button--small',
                type: 'button',
                'data-focus-key': `hear-${choice.id}`,
                onclick: () => playSpec(spec.audioSpec)
              },
              [el('span', { 'aria-hidden': 'true', text: '▶ ' }), el('span', { text: `Hear ${choice.label}` })]
            ),
            el(
              'button',
              {
                class: choiceStateClass(session, question, choice.id),
                type: 'button',
                disabled: answered,
                'data-focus-key': `choice-${choice.id}`,
                'data-answer': choice.id,
                onclick: () => submitAnswer(choice.id)
              },
              [
                renderEmoji(choice.emoji),
                el('span', { class: 'choice__label', text: kids() ? choice.label : `Choose ${choice.label}` }),
                choiceMarker(session, question, choice.id)
              ]
            )
          ]);
        })
      )
    ]);
  }

  function renderRootQualityAnswers(session, question, answered) {
    const expected = question.expectedAnswer.split(':');
    const expectedRoot = expected[0];
    const expectedQuality = expected[1];
    const selected = session.selectedAnswer ? session.selectedAnswer.split(':') : [null, null];

    function rootClass(id) {
      if (!answered) {
        return session.pendingRoot === id ? 'choice choice--selected' : 'choice';
      }
      if (id === expectedRoot) {
        return 'choice choice--correct';
      }
      return id === selected[0] ? 'choice choice--wrong' : 'choice choice--muted';
    }

    function qualityClass(id) {
      if (!answered) {
        return session.pendingQuality === id ? 'choice choice--selected' : 'choice';
      }
      if (id === expectedQuality) {
        return 'choice choice--correct';
      }
      return id === selected[1] ? 'choice choice--wrong' : 'choice choice--muted';
    }

    const ready = Boolean(session.pendingRoot && session.pendingQuality);

    /* Mutually exclusive choices, so these are native radio groups rather than
       toggle buttons: arrow keys move between options and the group announces
       its position. */
    function radioOption({ groupName, choice, selected, className, focusKey, onselect }) {
      return el('label', { class: `${className} choice--radio` }, [
        renderEmoji(choice.emoji),
        el('input', {
          class: 'sr-only',
          type: 'radio',
          name: groupName,
          value: choice.id,
          checked: selected,
          disabled: answered,
          'data-focus-key': focusKey,
          'data-answer': choice.id,
          onchange: onselect,
          onclick: onselect
        }),
        el('span', { class: 'choice__label', text: choice.label }),
        renderSublabel(choice.sublabel)
      ]);
    }

    return el('div', { class: 'answers' }, [
      el('fieldset', { class: 'answers__group' }, [
        el('legend', { class: 'answers__legend', text: 'Step 1 — the root note' }),
        el(
          'div',
          { class: 'answers__list answers--grid' },
          question.choices.map((choice) =>
            radioOption({
              groupName: 'chord-root',
              choice,
              selected: answered ? selected[0] === choice.id : session.pendingRoot === choice.id,
              className: rootClass(choice.id),
              focusKey: `root-${choice.id}`,
              onselect: () => {
                if (state.session.pendingRoot === choice.id) {
                  return;
                }
                state.session = selectRoot(state.session, choice.id);
                render();
              }
            })
          )
        )
      ]),
      el('fieldset', { class: 'answers__group' }, [
        el('legend', { class: 'answers__legend', text: 'Step 2 — major or minor' }),
        el(
          'div',
          { class: 'answers__list answers--row' },
          question.qualityChoices.map((choice) =>
            radioOption({
              groupName: 'chord-quality',
              choice,
              selected: answered ? selected[1] === choice.id : session.pendingQuality === choice.id,
              className: qualityClass(choice.id),
              focusKey: `quality-${choice.id}`,
              onselect: () => {
                if (state.session.pendingQuality === choice.id || state.session.result) {
                  return;
                }
                state.session = { ...state.session, pendingQuality: choice.id };
                render();
              }
            })
          )
        )
      ]),
      answered
        ? null
        : el(
            'button',
            {
              class: 'button button--primary',
              type: 'button',
              disabled: !ready,
              'data-focus-key': 'check',
              onclick: () => submitAnswer(`${state.session.pendingRoot}:${state.session.pendingQuality}`)
            },
            ready ? 'Check answer' : 'Choose a root and a quality'
          )
    ]);
  }

  function renderFeedback(session) {
    if (!session.result) {
      return kids()
        ? null
        : el('p', { class: 'feedback feedback--waiting', text: 'Listen as often as you like, then choose.' });
    }
    const correct = session.result.correct;
    if (kids()) {
      return el('div', { class: `feedback ${correct ? 'feedback--correct' : 'feedback--wrong'}` }, [
        el('p', { class: 'feedback__head feedback__head--big' }, [
          el('span', { class: 'feedback__big', 'aria-hidden': 'true', text: correct ? '🎉' : '👂' }),
          el('span', { text: correct ? 'Yes!' : 'Nearly!' })
        ]),
        el('p', { class: 'feedback__answer', text: session.result.expectedLabel })
      ]);
    }
    return el('div', { class: `feedback ${correct ? 'feedback--correct' : 'feedback--wrong'}` }, [
      el('p', { class: 'feedback__head' }, [
        el('span', { class: 'feedback__icon', 'aria-hidden': 'true', text: correct ? '✓' : '✕' }),
        el('span', { text: correct ? 'Correct' : 'Not this time' })
      ]),
      el('p', { class: 'feedback__answer', text: `Answer: ${session.result.expectedLabel}` }),
      el('p', { class: 'feedback__body', text: session.result.explanation }),
      state.celebration ? el('p', { class: 'feedback__celebrate', text: state.celebration.text }) : null
    ]);
  }

  function renderNextControl(session) {
    const answered = Boolean(session.result);
    const last = session.answered >= session.total;
    return el('div', { class: 'nextrow' }, [
      el(
        'button',
        {
          class: answered ? 'button button--primary button--wide' : 'button button--wide',
          type: 'button',
          disabled: !answered,
          'data-focus-key': 'next',
          onclick: () => goNext()
        },
        kids()
          ? [
              el('span', { 'aria-hidden': 'true', text: last ? '⭐ ' : '➡️ ' }),
              el('span', { text: answered ? (last ? 'Done' : 'Next') : 'Choose an answer' })
            ]
          : [el('span', { text: answered ? (last ? 'See how it went' : 'Next question') : 'Answer to continue' })]
      )
    ]);
  }

  /* ----------------------------- summary -------------------------------- */

  function renderSummary() {
    const session = state.session;
    const accuracy = session.answered ? Math.round((session.score / session.answered) * 100) : 0;
    if (kids()) {
      return renderKidsSummary(session);
    }
    const headline =
      accuracy >= 80
        ? 'Your ear is tracking these sounds well.'
        : accuracy >= 50
        ? 'Solid listening — the tricky ones will come with time.'
        : 'Good attention. These sounds take a while to settle, and that is normal.';

    return el('section', { class: 'summary' }, [
      el('h2', { class: 'summary__title', text: 'Practice complete' }),
      el('p', { class: 'summary__headline', text: headline }),
      el('div', { class: 'summary__stats' }, [
        summaryStat(`${session.score}/${session.answered}`, 'correct'),
        summaryStat(`${session.bestStreak}`, 'best run'),
        summaryStat(`+${session.xpEarned}`, 'XP')
      ]),
      el('p', {
        class: 'summary__note',
        text: 'Come back whenever it suits you. Nothing expires and nothing is lost if you take a break.'
      }),
      el('div', { class: 'summary__actions' }, [
        el(
          'button',
          {
            class: 'button button--primary',
            type: 'button',
            'data-focus-key': 'again',
            onclick: () => {
              if (state.lastSource === 'daily') {
                startDaily();
              } else {
                startSession({ source: state.lastSource, lessonId: state.lastLessonId });
              }
            }
          },
          'Practice again'
        ),
        el(
          'button',
          {
            class: 'button',
            type: 'button',
            'data-focus-key': 'home',
            onclick: () => {
              state.view = 'home';
              state.session = null;
              render();
            }
          },
          'Back to the path'
        )
      ])
    ]);
  }

  /** Kids summary: a row of stars, two big buttons, nothing to read. */
  function renderKidsSummary(session) {
    return el('section', { class: 'summary summary--kids' }, [
      el('p', { class: 'summary__party', 'aria-hidden': 'true', text: '🎉' }),
      el('h2', { class: 'summary__title', text: 'Nice listening!' }),
      el(
        'p',
        { class: 'summary__dots', 'aria-label': `${session.score} of ${session.answered} correct` },
        Array.from({ length: session.answered }, (unused, index) =>
          el('span', {
            class: index < session.score ? 'dot dot--on' : 'dot',
            'aria-hidden': 'true',
            text: index < session.score ? '⭐' : '·'
          })
        )
      ),
      el('div', { class: 'summary__actions' }, [
        el(
          'button',
          {
            class: 'bigplay',
            type: 'button',
            'data-focus-key': 'again',
            onclick: () => {
              if (state.lastSource === 'daily') {
                startDaily();
              } else {
                startSession({ source: state.lastSource, lessonId: state.lastLessonId });
              }
            }
          },
          [
            el('span', { class: 'bigplay__icon', 'aria-hidden': 'true', text: '▶️' }),
            el('span', { class: 'bigplay__text', text: 'Again' })
          ]
        ),
        el(
          'button',
          {
            class: 'button button--wide',
            type: 'button',
            'data-focus-key': 'home',
            onclick: () => {
              state.view = 'home';
              state.session = null;
              render();
            }
          },
          [el('span', { 'aria-hidden': 'true', text: '🏠 ' }), el('span', { text: 'Home' })]
        )
      ])
    ]);
  }

  function summaryStat(value, label) {
    return el('p', { class: 'summary__stat' }, [
      el('span', { class: 'summary__value', text: value }),
      el('span', { class: 'summary__label', text: label })
    ]);
  }

  /* ---------------------------------------------------------------------- */
  /* Helpers                                                                 */
  /* ---------------------------------------------------------------------- */

  function itemLabel(lesson, itemId) {
    if (lesson.itemLabels && lesson.itemLabels[itemId]) {
      return lesson.itemLabels[itemId];
    }
    switch (lesson.itemLabelsFrom) {
      case 'interval': {
        const interval = getInterval(itemId);
        return interval ? interval.label : itemId;
      }
      case 'degree': {
        const degree = getScaleDegree(itemId);
        return degree ? `${degree.label} (${degree.solfege})` : itemId;
      }
      case 'contour': {
        const contour = getContour(itemId);
        return contour ? contour.label : itemId;
      }
      case 'pitchClass':
        return pitchClassName(Number(String(itemId).replace('pc', '')));
      default:
        return String(itemId);
    }
  }

  /* Space plays or replays the prompt unless the user is on another control. */
  function onKeydown(event) {
    if (event.key !== ' ' && event.code !== 'Space') {
      return;
    }
    const target = event.target;
    const isControl =
      target && (target.tagName === 'BUTTON' || target.tagName === 'INPUT' || target.tagName === 'SELECT');
    if (isControl || state.view !== 'session' || !state.session) {
      return;
    }
    event.preventDefault();
    playSpec(state.session.question.audioSpec);
  }

  document.addEventListener('keydown', onKeydown);

  render();

  return {
    getState: () => state,
    render,
    startSession,
    startDaily,
    submitAnswer,
    goNext,
    destroy() {
      document.removeEventListener('keydown', onKeydown);
      audio.stop();
      root.textContent = '';
    }
  };
}

/** Exported for the checklist in docs: the mastery numbers are configuration. */
export const CONFIG = { MASTERY_CONFIG, SESSION_LENGTH };
