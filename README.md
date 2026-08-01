# Ear Trainer

**Live: <https://simonsmadsen.github.io/ear-trainer/>** · [tests](https://simonsmadsen.github.io/ear-trainer/tests/)

A playful **ear training / aural skills** app for short daily practice — about ten minutes a day.
Every note and chord is synthesized in the browser with the Web Audio API. There is no account, no
backend, no microphone, no tracking and no audio files.

Central product principle: **“Fun, playful ear training people can use to improve without feeling like homework.”**

The learning path trains **relative pitch** — the relationships between notes that transfer to
understanding songs. Isolated note naming is included as an optional, clearly-labelled game, because
naming a note with no reference trains note recall rather than relative pitch.

## Run it locally

There is no build step, no bundler and no dependencies. The files in this repository *are* the app.

Because ES modules are blocked on `file://` in most browsers, serve the folder with any static server:

```bash
python3 -m http.server 8123
```

Then open <http://localhost:8123/>. Any other static server works equally well; none of them is a
project dependency.

## Run the tests

The test suite is browser-native: no runner, no npm, no compilation.

```bash
python3 -m http.server 8123
```

Open <http://localhost:8123/tests/> and read the summary at the top of the page. The page title
becomes `PASS` or `FAIL`, and `window.__testResults` holds the machine-readable result.

Coverage: frequency conversion and pitch labels, question pools per difficulty, register variety,
deterministic generation, repeat prevention, answer evaluation, session score/streak transitions,
mastery, unlocks, spaced review, the gentle streak, storage fallback and migration, the Web Audio
engine against a mock `AudioContext`, and full correct/incorrect interaction rounds in note mode,
chord mode, the note-check game and kids mode.

## Deploy

Publish the repository root to GitHub Pages (Settings → Pages → deploy from branch, root folder).
All module, stylesheet and icon URLs are relative, so the app works unchanged under a project
subpath such as `https://<user>.github.io/ear-trainer/`.

## What is in here

```text
index.html                    # semantic single-page shell
styles.css                    # mobile-first visual system
js/main.js                    # browser entry point
js/app.js                     # composition, events, rendering
js/audio.js                   # AudioContext lifecycle and synthesis
js/game.js                    # pure question generation, evaluation, session reducer
js/curriculum.js              # chapters, lessons, expanding sets, mastery configuration
js/progress.js                # mastery, unlocks, spaced review, XP, gentle streak
js/storage.js                 # versioned localStorage boundary with in-memory fallback
js/pitch.js                   # pitch, interval, chord and scale-degree utilities
tests/                        # browser-native test harness and suites
docs/                         # product plan, decisions, checklist, release notes
design/                       # visual direction
```

## Three ways to practise

- **Journey** — a chapter path that starts with the smallest useful contrast and opens the next
  lesson when you show you can hear the sounds. Never gated by time or payment.
- **Focus practice** — pick one small set of sounds and repeat it as much as you like.
- **Daily mix** — a short, varied round of due reviews, current learning and confident material.

Missing a day costs nothing: streaks celebrate, they never punish.

## Privacy

Progress, mastery and settings are stored only in this browser via `localStorage`, under a versioned
key with a reset control in the footer. If storage is blocked the app says so and keeps working for
the session. No personal data is collected, no network request is made after the page loads, and the
page ships a restrictive Content-Security-Policy.

## Documents

- [`docs/product-plan.md`](docs/product-plan.md) — product intent, experience and milestones
- [`docs/decisions.md`](docs/decisions.md) — how the open decisions were resolved for this release
- [`docs/implementation-checklist.md`](docs/implementation-checklist.md) — phased delivery checklist
- [`docs/release-notes.md`](docs/release-notes.md) — what shipped, and what is deliberately not here
- [`design/visual-direction.md`](design/visual-direction.md) — visual and interaction direction
- [`IMPLEMENTATION_BRIEF.md`](IMPLEMENTATION_BRIEF.md) — the original implementation specification
