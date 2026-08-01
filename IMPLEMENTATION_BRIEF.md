# Ear Trainer Implementation Brief

## 1. Objective

Build a polished, accessible, responsive single-page **ear training / aural skills** app designed to become a playful daily habit of about 10 minutes. The browser synthesizes every prompt with the Web Audio API. A player listens, chooses an answer, receives immediate feedback, and advances while score and streak provide lightweight motivation without guilt.

> **Central product principle:** “Fun, playful ear training people can use to improve without feeling like homework.”

Use this as the decision filter for session length, progression, feedback, and gamification. When a feature adds pressure, complexity, or classroom-like friction without improving learning or delight, leave it out.

The educational promise is stronger relative pitch: recognizing relationships and musical function that transfer to understanding songs. The intended progression expands from major/minor chord quality into interval recognition, scale-degree/function, and short melodic patterns. Isolated note-name guessing remains an optional playful mode because naming a pitch without a reference primarily trains absolute pitch; it must not be presented as the core path to understanding music.

The MVP must open directly as static files in a modern browser and deploy without a build step, accounts, sign-in, backend, API keys, analytics, or licensed/downloaded audio.

The product is a responsive, mobile-first website only. It must work especially well in phone browsers and remain excellent on desktop. Native iOS/Android apps, app-store workflows, and PWA installation are not MVP requirements.

### Audience

Design for all ages, potentially including children around age five, while remaining appealing to adults. Use a family-friendly, musically expressive visual language rather than childish characters or babyish copy. Favor large targets, minimal text, clear note letters, simple onboarding, and recognizable icons; color and icons are secondary cues, never the only cues. Provide an early-reader/simplified first chapter and consider optional spoken instructions that are off by default and generated locally with browser speech capabilities only after accessibility and privacy review.

## 2. Product requirements

### Shared quiz behavior

- Modes: **Notes** and **Chords**.
- Primary actions: play/replay prompt, select answer, submit/select answer, and next question.
- Show current score, total answered, and current streak.
- Prevent scoring the same question twice.
- Give clear correct/incorrect feedback and reveal the expected answer.
- Preserve enough prompt state that replay produces the same musical answer.
- Generate a new prompt only on Next or intentional mode/difficulty reset.
- Do not autoplay on first load; audio starts only after a user gesture.
- Make all essential interactions usable by keyboard, touch, and pointer.
- Support a satisfying short session: recommend 10 questions or roughly 10 minutes, show progress, and end with an encouraging summary plus an easy “practice again” action.
- Treat streaks as celebration, never obligation: no punitive messaging, no lost-day warnings, and no pressure-heavy calendar mechanics.
- Core loop: **hear → answer → immediate feedback → mastery progress → unlock next lesson**.
- Provide a light learning-path map with chapters and short levels, inspired by approachable puzzle/language-learning maps but without manipulative retention mechanics.
- A daily challenge/quest may suggest one small, achievable practice goal. Missing it has no penalty.
- Award XP or stars for practice/mastery, celebrate meaningful milestones briefly, and allow optional cosmetic rewards that never affect learning access.

### Note mode

- Present this as an optional “Note Names” game, not the primary learning path. Explain briefly that isolated notes train note naming/absolute-pitch recall, whereas the main path focuses on relative pitch.
- Full difficulty covers 12 chromatic pitch classes: C, C♯/D♭, D, D♯/E♭, E, F, F♯/G♭, G, G♯/A♭, A, A♯/B♭, B.
- Beginner difficulty uses natural notes only: C, D, E, F, G, A, B.
- Use one stable octave initially (recommended C4–B4) so the task targets pitch class rather than register.
- Display enharmonic labels consistently. Recommended MVP notation uses sharps as canonical answers with flat equivalents in smaller text.

### Chord mode

- Quiz root plus quality: the 12 chromatic roots × major or minor.
- Play triads in root position for MVP: intervals [0, 4, 7] for major and [0, 3, 7] for minor.
- Recommended difficulty split: beginner roots use naturals; full uses all 12 roots. Both include major and minor unless user research suggests a quality-only first step.
- Answer UI should avoid 24 tiny buttons. Recommended two-step answer: choose root from a compact grid, then Major or Minor.
- Consider separating transferable quality recognition from root naming in the learning path: first compare major versus minor against a supplied/reference root, then add root identification as an advanced or playful challenge.

### Difficulty

- Always visible and understandable; labels should explain scope (for example, “Beginner · natural notes” and “Full · all 12 notes”).
- Changing mode or difficulty starts a fresh session after a lightweight confirmation only if progress would be lost. For MVP, resetting immediately with a clearly stated effect is acceptable.

### Three main experiences

1. **Guided Journey:** a chapter map that begins with a tiny sound/concept set. When mastery is demonstrated, introduce one new sound or distinction while spaced review keeps earlier material active.
2. **Focus Practice:** the learner chooses a deliberately small set (for example, six intervals, notes, or chord examples) and can repeat it as much as desired. This “grind” mode has no energy limit and clearly reports mastery by item.
3. **Daily Mix:** a short, varied session drawn from due spaced reviews, the current lesson, and occasional confident material. It is always optional and adapts to available skills without penalizing missed days.

All three use the same core question, audio, evaluation, and mastery systems. Focus Practice choices should be constrained enough to remain usable on a phone and understandable to early readers.

## 3. Recommended technology

- **Plain semantic HTML, CSS, and vanilla JavaScript ES modules**: a zero-build static site with no framework, bundler, compiler, or runtime dependency.
- **GitHub Pages**: primary production deployment; publish the static files directly over HTTPS.
- **Browser-native/manual testing first**: keep game logic in pure ES modules and use a small in-browser test harness if automated unit coverage is needed without adding a toolchain.
- **Web Audio API**: local synthesis with no media assets.
- **`localStorage`**: local-by-default progress, mastery, settings, and gentle streak history; version stored data and provide a reset control.

There is no Go, Node, TypeScript, Next.js, frontend framework, bundler, backend, database, or required development server. Add tooling later only if a concrete requirement clearly outweighs the simplicity cost.

## 4. Proposed architecture and file map

The following paths are recommendations, not files that exist yet:

```text
ear-trainer/
├── index.html                   # semantic single-page shell
├── styles.css                   # mobile-first visual system
├── js/
│   ├── app.js                   # composition, events, rendering
│   ├── audio.js                 # AudioContext lifecycle/synthesis
│   ├── game.js                  # pure question/evaluation logic
│   ├── curriculum.js            # lessons and expanding sets
│   ├── progress.js              # mastery, unlocks, spaced review
│   └── storage.js               # versioned localStorage boundary
├── assets/                      # optional local icons only
├── tests/                       # optional browser-native test harness
├── docs/
├── design/
└── README.md
```

Keep question generation, mastery, and state transitions pure. Isolate browser audio and local storage behind narrow module interfaces. Use relative URLs so the same files work locally and under a GitHub Pages project subpath.

### Run/build/deploy approach

- Development: open `index.html` directly in a modern browser. If a browser restricts ES modules from `file://`, any optional generic static-file server may be used, but none is a project dependency or required architecture component.
- Verification: use the in-browser test page if implemented, then perform the documented browser, accessibility, and audio checks. There is no build step.
- Deploy: publish the repository root static assets to GitHub Pages. Verify relative module/asset URLs under the project subpath and test the HTTPS deployment.

## 5. Data models

Suggested JavaScript records and constants (shown as notation, not a TypeScript requirement):

```js
Question = { id, lessonId, kind, prompt, expectedAnswer, audioSpec }
Session = { lessonId, question, selectedAnswer, result, score, answered, streak, audioStatus }
Lesson = { id, chapterId, title, skill, prerequisites, masteryThreshold, questionConfig }
Mastery = { lessonId, attempts, correct, recentAccuracy, reviewDueAt, stars }
Progress = { schemaVersion, unlockedLessonIds, masteryByLesson, xp, cosmetics, gentleStreak }
Settings = { difficulty, reducedSoundComplexity, spokenInstructions, earlyReaderMode }
```

Question selection should avoid immediate repeats when the pool contains more than one candidate. Randomness may be injected into the generator for deterministic tests.

Separate pitch/content data from presentation timbre. An exercise describes notes, timing, key context, and expected relationship; the audio engine receives that neutral musical specification plus the chosen instrument. This lets every supported exercise replay on different instruments without changing its answer or mastery identity.

## 6. Web Audio design

Create or resume a single `AudioContext` only in response to Play/Replay. Never create a new context per note.

Recommended sound:

- MVP instrument choices: a neutral sine tone, a simple synthesized piano-like timbre, and a simple synthesized guitar-like timbre. All use oscillators, filters, envelopes, and gains in Web Audio; no samples are required.
- Neutral: sine plus an optional quiet triangle partial for a clear but less sterile tone.
- Piano-like: additive partials with a fast attack and layered exponential decay; keep the model simple and consistent across browsers.
- Guitar-like: a brighter harmonic mix, quick pluck-like attack, low-pass/filter decay, and moderate release. An oscillator-based approximation is acceptable; physical-model realism is not required.
- Note duration: about 0.9 seconds; chord duration: about 1.2 seconds.
- Envelope per voice: very short attack (~10 ms), gentle decay/sustain, and release (~180 ms) through a `GainNode` to prevent clicks.
- Master gain: conservative level; three chord voices must not clip. Set each chord voice lower than a solo note.
- Chords: start voices together, optionally add 5–12 ms micro-spread only if simultaneous onset sounds harsh. Root-position triads are sufficient.
- Frequency conversion: `440 * 2 ** ((midi - 69) / 12)`.
- Stop/disconnect scheduled nodes after release. A replay should stop or fade the prior prompt before starting again.
- Respect browser audio suspension and surface a friendly “Audio unavailable” message if context creation/resume fails.
- Do not implement volume as a required MVP control, but respect the device volume and avoid loud defaults.
- Timbre is a presentation preference, not part of correctness. Switching it must replay the same underlying prompt.
- Realistic sampled instruments are a later optional content pack and require explicit review of source, license, attribution, redistribution terms, file size, and child/privacy implications before any asset enters the repository.
- Preferred broad future source: [Versilian Community Sample Library (VCSL)](https://versilian-studios.com/vcsl/), whose official page describes CC0/public-domain-style use including commercial software. Re-verify each asset’s provenance/license at implementation time.
- Possible realistic piano source: [Salamander Grand Piano v3](https://github.com/sfzinstruments/SalamanderGrandPiano), licensed CC BY 3.0 and therefore requiring attribution. Re-verify repository terms before use.
- Full libraries are too large for the mobile-first MVP. A later pack should select a small pitch range and velocity layer, transcode copies to web-friendly formats, preserve licenses/attribution, measure load cost, and keep synthesized fallback. Do not download samples during planning or the initial MVP.

## 7. State and interaction flows

### Startup

`load → default mode/difficulty → generate question → wait for user Play`

### Question loop

`unanswered → Play/Replay (same prompt) → choose answer → evaluate once → announce feedback → Next → generate new prompt`

While unanswered, Next should either be disabled or clearly treated as Skip; recommended MVP behavior is disabled. After evaluation, answer controls remain visible but locked, the correct answer is highlighted, and Next receives visual prominence.

### Mode/difficulty change

`change control → reset score/streak/session → generate compatible question → wait for Play`

### Keyboard recommendations

- Space: Play/Replay when focus is not inside another button/control.
- Enter: activate focused answer/action naturally.
- Avoid custom single-key answer shortcuts in MVP unless they are discoverable and do not interfere with assistive technology.

## 8. Learning progression

The implementation should leave game logic extensible even though the initial coded scope may start with notes and major/minor chords.

Present progression as a friendly path/map divided into chapters and bite-size levels:

1. **Sound relationships:** same/different, then higher/lower/same; an early-reader-friendly start using large icons, minimal copy, and obvious contrasts.
2. **Pitch matching:** hear a reference and select the matching pitch from a small set. MVP matching uses listening/selection, not microphone input.
3. **Relative intervals:** introduce contrasting intervals gradually, beginning with easily distinguished relationships and expanding the set one item at a time.
4. **Chord quality:** major/minor first; diminished, augmented, suspended, and sevenths may arrive in later curriculum versions only after validation.
5. **Scale degrees and key context:** establish a tonic, then hear tones and eventually harmonic function relative to it.
6. **Short melodic patterns:** identify, compare, order, or recall small relative-pitch sequences.
7. **Optional Note Names:** isolated-note recognition, accurately framed as absolute-pitch/note-label play.
8. **Future rhythm expansion:** pulse, same/different rhythms, subdivisions, and short pattern recall; outside the initial pitch-focused implementation.

Progression should unlock variety gently rather than imply failure. Sessions are intentionally short, feedback praises attention and improvement, and returning after a break should feel completely normal.

### Expanding-set mastery model

- Each lesson has a small active set of sounds/concepts and per-item mastery estimates.
- The guided path starts with the smallest useful contrast, then unlocks one new sound/concept when the current set reaches a configurable mastery threshold.
- New items appear more frequently at first. Older items remain in rotation through spaced repetition, with interval and probability based on confidence and recency.
- Incorrect or hesitant items return sooner, but never as a punitive barrage. Include enough variation to avoid memorizing a fixed sequence.
- Focus Practice lets the user choose a small set—six is a useful example, not a fixed rule—and repeat it freely. It updates mastery while clearly distinguishing focused practice from guided lesson completion.
- Daily Mix combines due reviews, current-edge practice, and a small portion of well-known material for confidence.
- Already opened content is never relocked when review becomes due or performance dips.

### Scoring, mastery, and unlock parameters to validate

Do not treat initial numbers as pedagogical truths. Represent these as named configuration values and validate them with learner observation and accessibility testing:

- attempts/window size used for recent accuracy;
- accuracy/confidence required for mastery stars;
- how many distinct items must meet threshold before adding one item;
- spacing intervals and how errors shorten them;
- XP per attempt, correct answer, or mastery event, and whether speed has a role (recommended: no speed bonus for beginners);
- session length and Daily Mix proportions;
- handling of lucky guesses and repeated mistakes;
- whether Focus Practice contributes equally to guided unlocks;
- celebration frequency and when feedback becomes distracting.

Recommended starting philosophy: credit effort lightly, calculate mastery primarily from repeated evidence across time, unlock generously enough to maintain curiosity, and never remove access because performance dips.

### Ethical habit and retention loop

Unlocks reflect pedagogical mastery, not time gates or spending. Each level estimates mastery from recent accuracy and includes spaced review of previously learned material; it unlocks the next lesson when the learner demonstrates readiness while continuing to offer practice without blocking or shaming. XP/stars visualize effort and growth but do not substitute for mastery. Daily quests are optional, small, and adaptable. Milestone celebrations are brief, dismissible, and accessible. Cosmetic rewards may personalize the experience but confer no advantage.

Never add punitive lives/energy, guilt-driven notifications, harsh streak loss, pay-to-continue pressure, artificial scarcity, or confusing currencies. No child should be pushed toward purchases or data sharing. This ethical loop aims to make useful practice easy to return to, not to maximize compulsive engagement.

## 9. Visual and responsive direction

Aim for “modern music studio, calm practice session”: a deep ink background, warm off-white cards, electric violet/blue for actions, mint for correct feedback, and coral for incorrect feedback. Use generous whitespace, rounded but not toy-like surfaces, and restrained sound-wave/piano-key motifs.

The learning map can use a gently winding path, clear chapter landmarks, stars, and small celebratory motion. Keep it family-friendly rather than childish, legible to early readers, and visually credible for adults.

The main quiz card is centered with a compact top bar for brand, mode, and difficulty. Score/streak sit near the prompt. On mobile, controls stack, answer targets remain at least 44×44 CSS px, and the primary actions stay reachable without horizontal scrolling. Full guidance is in `design/visual-direction.md`.

## 10. Accessibility requirements

- Semantic headings, buttons, fieldsets, legends, and status regions.
- Visible focus indicators with sufficient contrast.
- Minimum 44×44 CSS px touch targets where practical.
- Prefer even larger primary targets and minimal reading load in the first chapter for young children and users with motor or cognitive accessibility needs.
- Feedback must use text/icon/shape as well as color.
- Announce result and correct answer through an `aria-live="polite"` region without moving focus unexpectedly.
- Do not rely on hearing alone for navigation or application status; audio is the quiz content, but all controls and outcomes are textual.
- Honor `prefers-reduced-motion`; animation is optional and never required to understand state.
- Target WCAG 2.2 AA contrast and keyboard operation.
- Use `aria-pressed` only for true toggle buttons; use native radio groups for mutually exclusive choices where appropriate.
- Offer visual instructions and replay controls for users who process sound differently. Acknowledge that ear-training outcomes vary for people with hearing loss, auditory-processing differences, tinnitus, or device limitations; provide comfortable volume guidance and never frame difficulty as personal failure.
- If spoken instructions are offered, make them optional, replayable, and redundant with on-screen text/icons. Do not make synthesized speech essential to completing a lesson.

## 11. Privacy and data

- No account, cookies, telemetry, analytics, backend, API calls, or third-party fonts/assets.
- Store progress locally by default with versioned `localStorage`, a clear reset/export explanation, and graceful fallback when storage is unavailable.
- Do not collect names, ages, email addresses, identifiers, or behavioral telemetry. This is especially important because young children may use the app.
- No microphone access. The app only outputs synthesized audio.
- A restrictive Content Security Policy is desirable for a production build but not required for initial local development.

## 12. Acceptance criteria

- The unbuilt static files run as documented and deploy to GitHub Pages without compilation.
- Both modes generate valid questions from the selected difficulty pool.
- Beginner note mode never selects accidentals; full note mode can select all 12 pitch classes.
- Chord answers are evaluated by both root and quality.
- Play and Replay synthesize the current prompt locally and do not change its answer.
- An answer changes score/streak exactly once, shows textual feedback, and reveals the correct answer.
- Next creates a new question and clears answer/feedback state.
- Mode/difficulty changes produce compatible questions and predictable session reset behavior.
- The UI works at 320 px width and desktop widths without overflow.
- All controls are keyboard reachable, focus is visible, and result feedback is announced.
- No network request is required after local assets load; no audio samples exist in the repository.
- Product copy uses “ear training” or “aural skills,” accurately distinguishes relative from absolute pitch, and does not promise that isolated note naming teaches song understanding.
- Session/streak language is encouraging and contains no guilt or penalty for breaks.
- The learning map follows the defined chapter order, explains locked lessons simply, and unlocks based on mastery rather than payment or arbitrary wait time.
- Daily quests, XP/stars, milestone celebrations, and cosmetics remain optional/lightweight and never restrict practice.
- Early-reader mode/first chapter uses minimal text, large controls, and redundant visual cues without relying on color alone.
- Progress survives reload locally, can be reset, and is usable when storage is blocked.
- Unit tests cover frequency conversion, question pools, answer evaluation, streak/score transitions, and repeat prevention.
- Interaction tests cover one correct and one incorrect round in each mode.

## 13. Testing plan

1. **Pure unit tests:** MIDI-to-frequency math, pitch labels, allowed pools, deterministic generation, chord interval construction, answer comparison, reducer transitions.
2. **Component tests:** mode/difficulty controls, disabled/locked states, feedback content, score/streak rendering, accessible names and live region.
3. **Audio engine tests:** mock `AudioContext`; assert scheduled oscillator/gain behavior and cleanup. Do not assert subjective timbre in unit tests.
4. **Browser smoke tests:** complete rounds with keyboard only at desktop and 320–390 px viewport sizes.
5. **Manual audio QA:** Chrome, Safari, and Firefox; verify first-gesture resume, replay overlap prevention, clipping, pleasant level, and mobile device behavior.
6. **Quality gates:** browser-native logic tests, HTML/CSS validation, an accessibility scan such as axe, and manual keyboard/audio verification across target browsers. No compilation/build gate exists.

## 14. Implementation order

1. Scaffold semantic HTML, mobile-first CSS, and vanilla JavaScript ES modules with relative paths suitable for GitHub Pages.
2. Add pure vanilla-JavaScript game/progress modules, pitch utilities, generators, and tests appropriate to the chosen zero-build setup.
3. Build the Web Audio engine and mock-based tests.
4. Assemble semantic UI components and responsive styling.
5. Connect state to audio and complete both quiz loops.
6. Add accessibility announcements, focus behavior, reduced-motion handling, and responsive polish.
7. Run browser/manual audio QA, fix defects, document exact local commands, and create the implementation commit.

Do not begin step 1 until the planning phase is approved.

## 15. Explicit non-goals for MVP

- User accounts, cloud sync, multiplayer, leaderboards, or social sharing
- Backend services, databases, remote APIs, analytics, ads, or payments
- Microphone-based singing/instrument detection
- MIDI input/output
- Downloaded or licensed audio samples
- Implementing the full relative-pitch curriculum (intervals, scale-degree/function, short melodies) in the first MVP; architecture and copy should anticipate it
- Claiming that isolated note-name guessing is a core relative-pitch exercise or a shortcut to understanding songs
- Localization, native mobile apps, offline service-worker packaging, or installable PWA behavior
- Node build tooling, TypeScript, Next.js, or a frontend framework without a newly demonstrated need
- Go, a required development server, backend, database, bundler, or compilation step
- Punitive lives/energy, guilt notifications, harsh streak loss, pay-to-continue, child-targeted monetization, or manipulative engagement dark patterns
- User-selectable instruments, advanced synthesis controls, or detailed statistics/history

## 16. Open decisions

- Whether chord beginner mode should use natural roots with both qualities (recommended) or begin with quality-only comparisons on a fixed root.
- Whether answer selection submits immediately (recommended for notes) or requires a separate Check button; chords likely need a two-step selection plus Check.
- Canonical accidental spelling: sharps with flat aliases (recommended) versus context-dependent enharmonics.
- Whether changing mode/difficulty resets score silently or requests confirmation.
- Exact timbre and duration after cross-browser listening tests.
- Whether the first implementation remains strictly the originally scoped note/chord quiz or includes a reference-tone chord-quality exercise to better align the first release with the learning promise.
