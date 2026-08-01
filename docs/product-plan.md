# Product Plan

## Product idea

Ear Trainer is a playful **ear training / aural skills** practice tool built for a sustainable daily habit of about 10 minutes over months. Its core learning goal is relative pitch: hearing relationships that transfer to understanding songs, including intervals, major/minor chord quality, scale degree and harmonic function, and short melodic patterns.

The central product principle is: **“Fun, playful ear training people can use to improve without feeling like homework.”** It is the decision filter for session length, progression, feedback, and gamification.

An isolated note-name game can be included as optional variety, but it is not the core promise. Naming a note with no reference primarily trains absolute pitch recall; the product must explain this accurately and never imply that isolated note guessing is the main route to understanding music.

## Intended experience

The landing state opens directly into a short recommended practice session, with no onboarding gate. A prominent Play button establishes that sound requires a user action. Answer choices are visible before playing so the task is understandable. Feedback is concise, specific, and encouraging: “You heard the brighter major quality” or “Close — listen for how minor changes the middle note.” Next Question becomes the clear action after an answer.

The session should take roughly 10 minutes or a compact question count, with visible progress and an upbeat summary. The score counts correct answers; total answered gives context; in-session streaks celebrate focus without penalizing experimentation. Longer-term streaks, if added, must be guilt-free: no shame, lost-day alerts, or broken-chain framing. Difficulty and progression wording describes what changes rather than judging ability. Returning after a gap should be welcomed normally.

The core loop is **hear → answer → immediate feedback → mastery progress → unlock next lesson**. A map of chapters and bite-size levels makes growth tangible. Optional daily quests, XP/stars, gentle streaks, milestone celebrations, and cosmetic rewards make practice inviting while remaining subordinate to learning.

This is an ethical habit loop: unlocks follow demonstrated mastery and spaced repetition. There are no punitive lives/energy, guilt-driven notifications, pay-to-continue pressure, harsh streak loss, artificial scarcity, or child-directed monetization.

## Practice experiences

- **Guided Journey:** starts with a tiny concept set and expands by one sound when configurable mastery evidence is reached. Older material remains active through spaced repetition.
- **Focus Practice:** the learner chooses a small set—such as six sounds—and repeats it freely for targeted improvement.
- **Daily Mix:** a brief blend of due review, current learning, and confident material, with no penalty for skipping a day.

Scoring, mastery windows, unlock thresholds, review spacing, XP, and session mix are hypotheses to validate, not fixed truths. Keep them configurable. Mastery should reflect repeated evidence across time, unlocks should introduce curiosity without overwhelming, and previously unlocked content should never be taken away.

## Audience and onboarding

Design for all ages, potentially including children around five, without looking childish to adults. Begin with a simple, visual pitch-direction chapter; use large touch targets, minimal text, clear note letters, and a one-action-at-a-time onboarding flow. Icons and color reinforce textual/shape cues but never replace them. Optional spoken instructions can support early readers but must remain nonessential and privacy-preserving.

## Modes

### Single notes

- Optional playful “Note Names” mode, explicitly labeled as isolated/absolute-pitch practice rather than the main relative-pitch curriculum.
- Beginner: seven natural pitch classes.
- Full: all 12 chromatic pitch classes.
- Stable octave to keep early learning focused.

### Major/minor chords

- Prioritize hearing major/minor quality relative to a root or musical context; root naming can add challenge.
- Root-position triads, synthesized simultaneously.
- Beginner roots can be limited to naturals; full includes all chromatic roots.

## Long-term learning path

1. Same/different and pitch direction (higher/lower/same), serving as a simplified early-reader chapter.
2. Pitch matching from a small audible choice set, without microphone input.
3. Relative intervals introduced gradually through an expanding set.
4. Major/minor chord quality with a clear tonal reference; additional qualities later.
5. Scale-degree and chord-function hearing in a key center.
6. Short melodic-pattern recognition and recall.
7. Optional playful modes such as isolated note naming.
8. Rhythm as a future expansion beyond the pitch-focused first product.

Each step should build on previous listening skills, mix review with novelty, and fit inside short sessions.

## Instruments

The MVP offers a neutral sine tone plus simple piano-like and guitar-like Web Audio synthesis. Musical content is independent of instrument choice so the same question can be replayed with any timbre without changing its answer. Realistic samples are a later content pack and cannot be added without explicit license, attribution, redistribution, size, and source review.

Preferred future sources are [VCSL](https://versilian-studios.com/vcsl/) for broad CC0/public-domain-style coverage and [Salamander Grand Piano v3](https://github.com/sfzinstruments/SalamanderGrandPiano) for CC BY 3.0 piano samples requiring attribution. Full libraries are too large for this mobile-first product; any later pack must use a small pitch/velocity subset, web-friendly transcodes, preserved license/attribution, and synthesized fallback. No samples are downloaded for the MVP.

## Platform and hosting

Production is a zero-build static HTML/CSS/vanilla-JavaScript site deployed directly to GitHub Pages. There is no Go, Node, framework, bundler, backend, database, or required development server. Web Audio synthesis and local progress both run on-device.

## Accessibility

Keyboard and touch operation are first-class. Controls use semantic HTML, strong focus states, large targets, and meaningful accessible names. Feedback is textual, not color-only, and announced politely. Motion is subtle and disabled when reduced motion is preferred. Contrast targets WCAG 2.2 AA.

## Data and privacy

The MVP is local-first. It stores progress/settings only in the current browser via `localStorage`, collects no personal data, and uses no account, microphone, telemetry, third-party media, API, or application backend. All sound is synthesized in the browser. Provide a clear local reset and graceful behavior if storage is unavailable. This minimal-data posture is particularly important for child users.

## Milestones

1. Planning approval and resolution of high-impact open decisions.
2. Technical scaffold and pure game engine.
3. Local audio engine and cross-browser sound validation.
4. Complete note-mode interaction.
5. Complete chord-mode interaction.
6. Add a short-session loop, encouraging summary, and guilt-free progression language.
7. Accessibility, responsive polish, tests, and documentation.
8. Release-candidate build and manual acceptance pass.

## Open decisions

- Chord beginner progression: natural roots plus both qualities, or fixed-root quality training first.
- Immediate-submit versus explicit Check interaction.
- Accidental spelling convention.
- Score reset confirmation behavior.
- Final palette/timbre after visual and listening prototypes.
- Whether the first release adds a reference-tone quality exercise so the core path begins with relative pitch rather than isolated labels.
- Exact mastery threshold and spaced-review schedule; start simple and tune from observation rather than engagement pressure.
- Whether Focus Practice contributes fully, partially, or separately to Guided Journey unlocks.
- Which synthesized timbres are clear and comfortable across target devices.

Recommended defaults are recorded in `IMPLEMENTATION_BRIEF.md` so implementation can proceed if no further input is available. **These decisions have now been made for the first implementation — see [`decisions.md`](decisions.md).**
