# Release notes

## 0.2.0 — register variety, a richer room, and a new game

- **Questions move around the keyboard.** Relative-pitch lessons now draw their starting note from a
  register range instead of a fixed C4–B4 octave, so the same interval turns up high and low. A fixed
  register lets a learner answer from remembered absolute pitch instead of the relationship, which is
  the opposite of the skill being taught. Pitch matching keeps all its candidates inside one octave,
  and the note-name and chord-naming lessons keep their stable octave on purpose — those are about
  labels.
- **Better sound.** A synthesized reverb (decaying noise through a `ConvolverNode`, no downloaded
  impulse response) gives notes a small room; partials are detuned a few cents; chord voices start
  7 ms apart so the attack is not one hard slab. Browsers without `ConvolverNode` play dry.
- **New game: “Was it that note?”** The home note C sounds, then one more note, and the answer is
  only *Yes*, *Too high* or *Too low*. Much easier than naming a note from twelve options, and
  because the home note is given it trains relative pitch rather than absolute recall. Misses are one
  or two semitones, so the judgement stays fine-grained. Available from the start alongside the other
  playful modes, with the same beginner/full difficulty split.
- Repeat prevention now keys on note *and* verdict for that game, so “yes” never becomes guessable by
  elimination.
- 102 tests (was 86).

## 0.1.0 — first implementation

The planning scaffold is now a working app. Zero build step: the files in the repository are the
deployed site.

### What shipped

- **Guided Journey** — seven chapters, ten lessons: same/different, direction, pitch matching, wide
  intervals, thirds, major/minor against a root, chord naming, scale degrees, melody shapes, and the
  optional note-name game. Lessons open when mastery is shown, never on a timer or a payment.
- **Focus practice** — repeat any unlocked lesson's small active set as much as you like, with
  per-item stars.
- **Daily mix** — due reviews, current learning and a little confident material in one short round.
- **Kids mode** — one big Play action, picture tiles, emoji answers, very short prompts, no settings
  or reset within reach. Emoji are decorative; every control keeps its text label.
- **Expanding-set mastery** — per-item accuracy over a recent window, stars from repeated evidence,
  one new sound introduced at a time, Leitner-style spaced review, XP for mastery events.
- **Gentle streak** — counts days practised, restarts quietly after a break, never warns or scolds.
- **Web Audio engine** — neutral, piano-like and guitar-like synthesized timbres; one AudioContext
  created on the first gesture; replay stops the previous prompt; no audio files anywhere.
- **Accessibility** — semantic buttons, fieldsets and legends; a polite live region for results;
  visible focus rings; 44 px minimum targets (64 px in kids mode); text and icons alongside every
  colour; reduced-motion honoured.
- **Local-first storage** — versioned `localStorage` with migration, a reset control, and an
  in-memory fallback with an on-screen note when storage is blocked.
- **86 browser-native tests** covering pitch maths, question pools per difficulty, deterministic
  generation, repeat prevention, evaluation, session transitions, mastery, unlocks, spaced review,
  the gentle streak, storage resilience, the audio engine against a mock `AudioContext`, and
  correct/incorrect interaction rounds in note mode, chord mode and kids mode.

### Verified in this pass

- All 86 tests pass in the browser test page.
- No console errors on load or during a full round.
- No horizontal overflow at 320 px, 390 px or desktop widths, on every view.
- No interactive target below 44 × 44 CSS px.
- First audio only after a user gesture; the Play label becomes Replay once a prompt has sounded.
- Chord answers evaluate root and quality together; changing difficulty starts a fresh session with
  a compatible question and a reset score.

### Still to do before calling it done

- Manual audio QA on real devices in Chrome, Safari and Firefox: level, clipping on three-voice
  chords, and whether the piano-like and guitar-like presets are pleasant on phone speakers.
- An automated accessibility scan (axe or similar) and a screen-reader pass.
- Publish to GitHub Pages and verify the app under the project subpath over HTTPS.
- Watch real learners — especially children — against the mastery numbers in `MASTERY_CONFIG`, which
  are hypotheses, not findings.

### Deliberately not in this release

User accounts, cloud sync, leaderboards, backends, analytics, ads, payments, microphone input, MIDI,
downloaded or licensed audio samples, localisation, native apps, offline/PWA packaging, and any
build tooling. No lives, energy, guilt notifications, harsh streak loss or pay-to-continue mechanics
exist anywhere in the code.
